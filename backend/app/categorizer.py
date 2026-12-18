"""AI categorization of newly imported expenses (phase 7, feature 2).

For every new expense that arrives without a category:
1. Memory: if an earlier expense with the same payee (description) has a category, reuse
   the most recent one. No AI needed, and your own corrections win over time.
2. AI: the rest goes to Google's Gemini API (free tier) in ONE request: payee and amount
   only, nothing else from the bank file. The answer must use a fixed list (the categories
   plus "unsure"); anything else is ignored, so the AI can never invent a category.

Without a key (environment variable GEMINI_API_KEY), or when the API fails, the expenses
simply stay Uncategorized: the import itself never fails because of the AI.

The HTTP call uses Python's built-in urllib, so no extra library is needed.
"""

import json
import logging
import os
import re
import sqlite3
import urllib.error
import urllib.request
from dataclasses import dataclass

from app import db
from app.models import Expense

log = logging.getLogger(__name__)

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
# Free tier, "Stable", Google's fastest model. gemini-3.8-flash was tried first but was
# overloaded for free users (HTTP 503 / 60 s timeouts); this one answers in about 1 s (2026-12-16).
GEMINI_MODEL = "gemini-3.5-flash-lite"
TIMEOUT_SECONDS = 20
UNSURE = "unsure"

# Short hints so the AI knows what each starter category means.
HINTS = {
    "Groceries": "supermarkets, bakeries, food shops",
    "Drugstore": "drugstores (dm, Rossmann), cosmetics, perfume, skin care, toiletries",
    "Rent": "rent for the flat or house, paid to a landlord or property management",
    "Utilities": "electricity, gas, water, heating, waste, broadcasting fee (Rundfunkbeitrag), e.g. Vattenfall, Stadtwerke",
    "Transport": "public transport, train, taxi, fuel, car sharing",
    "Eating out": "restaurants, cafés, takeaway, food delivery",
    "Leisure": "cinema, streaming, sports, gym, hobbies, games, travel",
    "Health": "pharmacy, doctor, physiotherapy",
    "Clothing": "clothes, shoes and accessories, e.g. fashion shops and online fashion stores",
    "Insurance": "insurance contributions of any kind (life, liability, household...)",
    "Phone & internet": "mobile phone, landline and internet providers",
    "Savings & investments": "securities purchases, fund and ETF savings plans, transfers to savings",
    "Other": "anything that clearly fits none of the other categories, e.g. cash withdrawals",
}

# Payment services: the payee is only the service, not the shop, so it says nothing about
# the purchase (a PayPal payment can be food, clothes or a game). Expenses with such a
# payee are never reused from earlier choices and never sent to the AI: they stay
# Uncategorized for you to decide (Jacqueline decided, 2026-12-16).
# Whole words only, so "Amazonas Grill" or "Payback" are not caught.
PAYMENT_SERVICES = re.compile(r"\b(paypal|amazon|klarna)\b", re.IGNORECASE)


# A fixed category for some payment services, because the bank file never says what was
# bought: in Jacqueline's household Amazon is mostly leisure or hobby shopping (Jacqueline
# decided, 2026-12-16). Easy to correct by hand; a correction is never copied to other
# Amazon payments. PayPal and Klarna have no default: they are used for everything.
PAYMENT_DEFAULTS = {"amazon": "Leisure"}


def payment_default(description: str) -> str | None:
    """The default category name for a payment service, or None."""
    match = PAYMENT_SERVICES.search(description)
    return PAYMENT_DEFAULTS.get(match.group(1).lower()) if match else None


def is_payment_service(description: str) -> bool:
    """True for a payee that is only a payment service. "PayPal: Zalando SE" names the
    shop (read from ING's purpose text by the importer), so it is a normal payee."""
    if description.startswith("PayPal: "):
        return False
    return PAYMENT_SERVICES.search(description) is not None


@dataclass
class CategorizeResult:
    categorized: int    # new expenses that got a category (memory + AI)
    uncategorized: int  # new expenses that are still without a category
    ai_status: str      # "ok", "no_key", "failed" or "not_needed" (nothing left to ask)


def categorize(conn: sqlite3.Connection, expenses: list[Expense], use_ai: bool = True) -> CategorizeResult:
    """Give the uncategorized expenses of one import a category where possible.

    use_ai=False skips step 2, as if there were no key (used for the demo data, phase 8).
    """
    todo = [e for e in expenses if e.category_id is None]
    categories = {c.name: c.id for c in db.list_categories(conn)}
    categorized = 0

    # Step 0: payment services get their fixed default (Amazon) or stay Uncategorized.
    unknown = []
    for expense in todo:
        if not is_payment_service(expense.description):
            continue
        default = payment_default(expense.description)
        if default in categories:
            db.set_category(conn, expense.id, categories[default])
            categorized += 1
        else:
            unknown.append(expense)

    # Step 1: memory.
    ask: list[Expense] = []
    for expense in todo:
        if is_payment_service(expense.description):
            continue
        earlier = db.last_category_for(conn, expense.description)
        if earlier is None:
            ask.append(expense)
        else:
            db.set_category(conn, expense.id, earlier)
            categorized += 1

    if not ask:
        return CategorizeResult(categorized, len(unknown), "not_needed")

    api_key = os.environ.get("GEMINI_API_KEY", "").strip() if use_ai else ""
    if not api_key:
        return CategorizeResult(categorized, len(ask) + len(unknown), "no_key")

    # Step 2: one request. Same payee (any capitals) is asked once, with its first amount.
    payees: dict[str, list[Expense]] = {}
    for expense in ask:
        payees.setdefault(expense.description.casefold(), []).append(expense)
    groups = list(payees.values())

    try:
        answer = _ask_gemini(_prompt(groups, categories), _schema(categories), api_key)
        chosen = _read_answer(answer, len(groups), categories)
    except Exception as error:  # noqa: BLE001 - whatever goes wrong, the import must survive
        log.warning("AI categorization failed: %s: %s", type(error).__name__, error)
        return CategorizeResult(categorized, len(ask) + len(unknown), "failed")

    for number, category_id in chosen.items():
        for expense in groups[number - 1]:
            db.set_category(conn, expense.id, category_id)
            categorized += 1
    still_open = len(ask) - sum(len(groups[n - 1]) for n in chosen) + len(unknown)
    return CategorizeResult(categorized, still_open, "ok")


def _prompt(groups: list[list[Expense]], categories: dict[str, int]) -> str:
    """The question for the AI: the category list, then one numbered line per payee."""
    category_lines = [f"- {name}: {HINTS[name]}" if name in HINTS else f"- {name}" for name in categories]
    payment_lines = []
    for number, group in enumerate(groups, start=1):
        first = group[0]
        euros = f"{first.amount_cents // 100}.{first.amount_cents % 100:02d}"
        payment_lines.append(f"{number}. {first.description} | {euros} EUR")
    return "\n".join([
        "You sort bank card payments and direct debits of a private person in Germany into spending categories.",
        "For each numbered payment (payee | amount), choose exactly one category from this list:",
        *category_lines,
        f'If you are not sure, answer "{UNSURE}". Do not guess.',
        "Answer with one result per payment, using its number as i.",
        "",
        "Payments:",
        *payment_lines,
    ])


def _schema(categories: dict[str, int]) -> dict:
    """The answer shape the API must follow: only listed categories or 'unsure'."""
    return {
        "type": "object",
        "properties": {
            "results": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "i": {"type": "integer", "description": "the payment's number"},
                        "category": {"type": "string", "enum": [*categories, UNSURE]},
                    },
                    "required": ["i", "category"],
                },
            }
        },
        "required": ["results"],
    }


def _read_answer(answer: str, count: int, categories: dict[str, int]) -> dict[int, int]:
    """Payment number -> category id, for the answers that make sense.

    A broken answer (not JSON, wrong shape) raises ValueError; single answers with an
    unknown number or category, or "unsure", are simply left out.
    """
    data = json.loads(answer)  # json.JSONDecodeError is a ValueError
    if not isinstance(data, dict) or not isinstance(data.get("results"), list):
        raise ValueError("answer has no list of results")
    chosen = {}
    for item in data["results"]:
        if not isinstance(item, dict) or not isinstance(item.get("i"), int):
            raise ValueError("result without a payment number")
        number, name = item["i"], item.get("category")
        if 1 <= number <= count and name in categories:
            chosen[number] = categories[name]
    return chosen


def _ask_gemini(prompt: str, schema: dict, api_key: str) -> str:
    """Send one request to the Gemini Interactions API and return the answer text (JSON).

    Tests replace this function, so they never use the network.
    """
    body = {
        "model": GEMINI_MODEL,
        "input": prompt,
        "store": False,  # Google doesn't keep this request for later turns
        "response_format": {"type": "text", "mime_type": "application/json", "schema": schema},
        "generation_config": {"thinking_level": "minimal"},  # a simple task: (almost) no thinking, fast answer
    }
    request = urllib.request.Request(
        GEMINI_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return _output_text(json.loads(response.read()))
    except urllib.error.HTTPError as error:
        # Google's error message (e.g. wrong key, quota used up) helps when testing; it never contains the key.
        detail = error.read().decode("utf-8", "replace")[:300]
        raise ValueError(f"HTTP {error.code}: {detail}") from None


def _output_text(response: dict) -> str:
    """The model's answer text: the text of the 'model_output' step (thinking steps come first)."""
    for step in response.get("steps") or []:
        if step.get("type") == "model_output":
            texts = [part.get("text", "") for part in step.get("content") or [] if part.get("type") == "text"]
            if texts:
                return "".join(texts)
    raise ValueError(f"answer without text (status: {response.get('status', 'unknown')})")
