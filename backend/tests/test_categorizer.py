"""Tests for the AI categorization on import (phase 7, feature 2).

The real Gemini API is never called: every test replaces categorizer._ask_gemini with a
fake that records what it was asked and returns a prepared answer. The key is a made-up
test value (conftest.py removes any real GEMINI_API_KEY before each test).
The agreed rules are in PLAN.md (phase 7, feature 2).
"""

import json

import pytest

from app import categorizer
from test_import_api import stored, upload

TEST_KEY = "test-key-not-real"

# Payees in ing_with_balance.csv (6 expenses, all different payees, all without category).
PAYEES = [
    "Bäckerei Müller",
    "Stadtwerke Musterstadt",
    "Möbelhaus Beispiel",
    "Entgelt",
    "Verkehrsbetriebe Musterstadt",
    "Hausverwaltung Beispiel",
]


class FakeGemini:
    """Stands in for the API: answers with a fixed category per payee."""

    def __init__(self, answers: dict[str, str] | None = None, raw: str | None = None, error: Exception | None = None):
        self.answers = answers or {}
        self.raw = raw            # a fixed answer text, to test broken answers
        self.error = error        # raised instead of answering
        self.prompts: list[str] = []
        self.schemas: list[dict] = []

    def __call__(self, prompt: str, schema: dict, api_key: str) -> str:
        assert api_key == TEST_KEY
        self.prompts.append(prompt)
        self.schemas.append(schema)
        if self.error:
            raise self.error
        if self.raw is not None:
            return self.raw
        results = []
        for number, payee in payee_lines(prompt):
            if payee in self.answers:
                results.append({"i": number, "category": self.answers[payee]})
        return json.dumps({"results": results})


def payee_lines(prompt: str) -> list[tuple[int, str]]:
    """The numbered payment lines of a prompt, e.g. '3. REWE | 12.50 EUR' -> (3, 'REWE')."""
    lines = []
    for line in prompt.splitlines():
        number, dot, rest = line.partition(". ")
        if dot and number.isdigit() and " | " in rest:
            lines.append((int(number), rest.split(" | ")[0]))
    return lines


@pytest.fixture
def fake(monkeypatch):
    """Turn the AI on with a test key and a fake API; returns the fake to configure."""
    gemini = FakeGemini()
    monkeypatch.setenv("GEMINI_API_KEY", TEST_KEY)
    monkeypatch.setattr(categorizer, "_ask_gemini", gemini)
    return gemini


def category_names(client) -> dict[str, str | None]:
    """Description -> category name of every stored expense (None = Uncategorized)."""
    names = {c["id"]: c["name"] for c in client.get("/categories").json()}
    return {e["description"]: names.get(e["category_id"]) for e in stored(client)}


# --- The AI's answers are saved ------------------------------------------------

def test_categories_from_the_ai_are_saved(client, fake):
    fake.answers = {
        "Bäckerei Müller": "Groceries",
        "Verkehrsbetriebe Musterstadt": "Transport",
        "Hausverwaltung Beispiel": "Rent",
    }
    result = upload(client, "ing_with_balance.csv")

    assert result["imported"] == 6
    assert result["categorized"] == 3
    assert result["uncategorized"] == 3
    assert result["ai_status"] == "ok"
    names = category_names(client)
    assert names["Bäckerei Müller"] == "Groceries"
    assert names["Verkehrsbetriebe Musterstadt"] == "Transport"
    assert names["Hausverwaltung Beispiel"] == "Rent"
    assert names["Entgelt"] is None  # no answer -> stays Uncategorized


def test_one_request_for_the_whole_file(client, fake):
    upload(client, "ing_with_balance.csv")

    assert len(fake.prompts) == 1
    assert sorted(p for _, p in payee_lines(fake.prompts[0])) == sorted(PAYEES)


def test_answers_are_limited_to_the_category_list(client, fake):
    upload(client, "ing_with_balance.csv")

    schema = fake.schemas[0]
    allowed = schema["properties"]["results"]["items"]["properties"]["category"]["enum"]
    assert sorted(allowed) == sorted([
        "Groceries", "Rent", "Transport", "Eating out", "Leisure", "Health", "Other",
        "Clothing", "Drugstore", "Insurance", "Phone & internet", "Savings & investments", "Utilities", "unsure",
    ])


def test_utilities_have_their_own_hint_not_rent():
    # Electricity, water and the broadcasting fee belong to Utilities (Jacqueline decided, 2026-12-16)
    from app.categorizer import HINTS

    assert "electricity" in HINTS["Utilities"] and "Rundfunkbeitrag" in HINTS["Utilities"]
    assert "electricity" not in HINTS["Rent"] and "utilities" not in HINTS["Rent"]


def test_every_category_has_a_hint_for_the_ai(client, fake):
    upload(client, "ing_with_balance.csv")
    prompt = fake.prompts[0]

    for category in client.get("/categories").json():
        assert f"- {category['name']}: " in prompt


# --- Answers the AI isn't sure about, or that make no sense, are not saved -------

@pytest.mark.parametrize("answer", ["unsure", "Gambling", "groceries ", ""])
def test_unsure_or_invented_category_stays_uncategorized(client, fake, answer):
    fake.answers = {"Bäckerei Müller": answer, "Hausverwaltung Beispiel": "Rent"}
    result = upload(client, "ing_with_balance.csv")

    assert result["categorized"] == 1
    assert category_names(client)["Bäckerei Müller"] is None


def test_unknown_row_numbers_are_ignored(client, fake):
    fake.raw = json.dumps({"results": [{"i": 99, "category": "Rent"}, {"i": -1, "category": "Rent"}]})
    result = upload(client, "ing_with_balance.csv")

    assert result["imported"] == 6
    assert result["categorized"] == 0
    assert result["ai_status"] == "ok"


@pytest.mark.parametrize(
    "raw",
    ["not json at all", "[]", '{"results": "Rent"}', '{"results": [{"i": "one"}]}', '{"other": []}'],
)
def test_broken_answer_keeps_the_import(client, fake, raw):
    fake.raw = raw
    result = upload(client, "ing_with_balance.csv")

    assert result["imported"] == 6
    assert result["categorized"] == 0
    assert result["ai_status"] == "failed"
    assert all(name is None for name in category_names(client).values())


# --- No key, or the API fails: the import still works ----------------------------

def test_no_key_means_no_request(client, monkeypatch):
    def must_not_be_called(*args):
        raise AssertionError("the API was called without a key")

    monkeypatch.setattr(categorizer, "_ask_gemini", must_not_be_called)
    result = upload(client, "ing_with_balance.csv")

    assert result["imported"] == 6
    assert result["categorized"] == 0
    assert result["uncategorized"] == 6
    assert result["ai_status"] == "no_key"


@pytest.mark.parametrize("error", [TimeoutError("timed out"), OSError("no internet"), ValueError("HTTP 429")])
def test_api_error_keeps_the_import(client, fake, error):
    fake.error = error
    result = upload(client, "ing_with_balance.csv")

    assert result["imported"] == 6
    assert result["categorized"] == 0
    assert result["uncategorized"] == 6
    assert result["ai_status"] == "failed"


# --- Earlier choices are reused --------------------------------------------------

def test_earlier_category_of_the_same_payee_is_reused_without_asking(client, fake, groceries_id):
    # A manual expense from before, same payee (different capitals), already categorized.
    client.post("/expenses", json={
        "date": "2026-10-03", "amount_cents": 350,
        "description": "BÄCKEREI MÜLLER", "category_id": groceries_id,
    })
    result = upload(client, "ing_with_balance.csv")

    assert category_names(client)["Bäckerei Müller"] == "Groceries"
    assert result["categorized"] == 1
    # Only the 5 other payees were sent.
    assert "Bäckerei Müller" not in [p for _, p in payee_lines(fake.prompts[0])]
    assert len(payee_lines(fake.prompts[0])) == 5


def test_reuse_works_without_a_key(client, monkeypatch, groceries_id):
    client.post("/expenses", json={
        "date": "2026-10-03", "amount_cents": 350,
        "description": "Bäckerei Müller", "category_id": groceries_id,
    })
    result = upload(client, "ing_with_balance.csv")

    assert category_names(client)["Bäckerei Müller"] == "Groceries"
    assert result["categorized"] == 1
    assert result["ai_status"] == "no_key"


def test_latest_manual_correction_wins(client, fake, groceries_id):
    categories = {c["name"]: c["id"] for c in client.get("/categories").json()}
    for date, category in [("2026-09-01", "Other"), ("2026-10-01", "Groceries")]:
        client.post("/expenses", json={
            "date": date, "amount_cents": 350,
            "description": "Bäckerei Müller", "category_id": categories[category],
        })
    upload(client, "ing_with_balance.csv")

    assert category_names(client)["Bäckerei Müller"] == "Groceries"


def test_nothing_left_to_ask_means_no_request(client, fake):
    # The own format can bring its categories along: here nothing is uncategorized.
    csv = "date,amount,description,category\n2026-12-01,3.20,Café Beispiel,Eating out\n"
    result = client.post("/import", files={"file": ("dec.csv", csv.encode(), "text/csv")}).json()

    assert fake.prompts == []
    assert result["ai_status"] == "not_needed"
    assert result["categorized"] == 0
    assert result["uncategorized"] == 0


def test_rows_with_a_category_from_the_file_are_never_changed(client, fake):
    fake.answers = {payee: "Other" for payee in PAYEES}
    upload(client, "statement_2026-11.csv")
    before = category_names(client)

    upload(client, "ing_with_balance.csv")
    after = category_names(client)

    assert all(after[description] == name for description, name in before.items())


# --- Same payee twice: asked once, both rows saved --------------------------------

def test_same_payee_is_sent_once_and_both_rows_are_saved(client, fake):
    csv = (
        "date,amount,description,category\n"
        "2026-12-01,3.20,Café Beispiel,\n"
        "2026-12-02,4.10,café beispiel,\n"
        "2026-12-03,9.99,Kino Beispiel,\n"
    )
    fake.answers = {"Café Beispiel": "Eating out", "Kino Beispiel": "Leisure"}
    response = client.post("/import", files={"file": ("dec.csv", csv.encode(), "text/csv")})
    result = response.json()

    assert len(payee_lines(fake.prompts[0])) == 2
    assert result["categorized"] == 3
    names = category_names(client)
    assert names["Café Beispiel"] == "Eating out"
    assert names["café beispiel"] == "Eating out"
    assert names["Kino Beispiel"] == "Leisure"


# --- Only payee and amount are sent ----------------------------------------------

def test_only_payee_and_amount_are_sent(client, fake):
    upload(client, "ing_with_balance.csv")
    prompt = fake.prompts[0]

    assert "1. Bäckerei Müller | 4.80 EUR" in prompt or any(
        line.endswith("Bäckerei Müller | 4.80 EUR") for line in prompt.splitlines()
    )
    # Nothing else from the file: no dates, no purpose texts, no references, no balance.
    for not_sent in ["2026", "28.11", "VISA Debitkarte", "Miete November", "REF0001", "2.345,67", "Lastschrift"]:
        assert not_sent not in prompt


# --- Reading the answer of the real API --------------------------------------------

def test_output_text_is_read_from_the_model_output_step():
    # Shape of an Interactions API answer (from the Gemini API reference), with a thinking step first.
    response = {
        "id": "v1_example",
        "status": "completed",
        "steps": [
            {"type": "thought", "content": []},
            {"type": "model_output", "content": [{"type": "text", "text": '{"results": []}'}]},
        ],
    }
    assert categorizer._output_text(response) == '{"results": []}'


@pytest.mark.parametrize(
    "response",
    [{}, {"status": "incomplete", "steps": []}, {"steps": [{"type": "thought", "content": []}]}],
)
def test_answer_without_text_is_an_error(response):
    with pytest.raises(ValueError):
        categorizer._output_text(response)


# --- Payment services (PayPal, Amazon, Klarna): the payee says nothing about the purchase ---
# Decided 2026-12-16 (Jacqueline): never reused from earlier choices, never sent to the AI,
# so they stay Uncategorized and she decides herself.

def import_text(client, rows: list[str]) -> dict:
    csv = "date,amount,description,category\n" + "\n".join(rows) + "\n"
    return client.post("/import", files={"file": ("rows.csv", csv.encode(), "text/csv")}).json()


PAYMENT_SERVICE_PAYEES = [
    "PayPal Europe S.a.r.l. et Cie S.C.A",
    "PayPal (Europe) S.a r.l. et Cie, S.C.A.",
    "AMAZON PAYMENTS EUROPE S.C.A.",
    "AMAZON EU S.A R.L., NIEDERLASSUNG DEUTSCHLAND",
    "Klarna Bank AB",
]


@pytest.mark.parametrize("payee", PAYMENT_SERVICE_PAYEES)
def test_payment_services_are_not_sent_to_the_ai(client, fake, payee):
    fake.answers = {"Kino Beispiel": "Leisure"}
    import_text(client, [f'2026-12-01,12.00,"{payee}",', "2026-12-02,9.99,Kino Beispiel,"])  # quotes: some names have a comma

    assert [p for _, p in payee_lines(fake.prompts[0])] == ["Kino Beispiel"]


@pytest.mark.parametrize("payee", ["PayPal Europe S.a.r.l. et Cie S.C.A", "Klarna Bank AB"])
def test_paypal_and_klarna_without_shop_stay_uncategorized(client, fake, payee):
    fake.answers = {"Kino Beispiel": "Leisure"}
    result = import_text(client, [f"2026-12-01,12.00,{payee},", "2026-12-02,9.99,Kino Beispiel,"])

    assert category_names(client)[payee] is None
    assert result["uncategorized"] == 1


# Amazon: the bank file never says what was bought. In Jacqueline's household it is
# mostly leisure or hobby shopping, so Amazon gets Leisure as a fixed default
# (Jacqueline decided, 2026-12-16), without asking the AI.

@pytest.mark.parametrize("payee", ["AMAZON PAYMENTS EUROPE S.C.A.", "AMAZON EU S.A R.L., NIEDERLASSUNG DEUTSCHLAND"])
def test_amazon_defaults_to_leisure(client, fake, payee):
    result = import_text(client, [f'2026-12-01,12.00,"{payee}",'])

    assert category_names(client)[payee] == "Leisure"
    assert fake.prompts == []
    assert result["categorized"] == 1
    assert result["uncategorized"] == 0
    assert result["ai_status"] == "not_needed"


def test_amazon_default_works_without_a_key(client):
    result = import_text(client, ["2026-12-01,12.00,AMAZON PAYMENTS EUROPE S.C.A.,"])

    assert category_names(client)["AMAZON PAYMENTS EUROPE S.C.A."] == "Leisure"
    assert result["categorized"] == 1


def test_a_corrected_amazon_payment_is_not_reused(client, fake):
    categories = {c["name"]: c["id"] for c in client.get("/categories").json()}
    client.post("/expenses", json={
        "date": "2026-11-01", "amount_cents": 1200,
        "description": "AMAZON PAYMENTS EUROPE S.C.A.", "category_id": categories["Drugstore"],
    })
    import_text(client, ["2026-12-01,40.00,AMAZON PAYMENTS EUROPE S.C.A.,"])

    new = [e for e in stored(client) if e["date"] == "2026-12-01"][0]
    assert new["category_id"] == categories["Leisure"]  # the default, not the one correction


def test_only_payment_services_means_no_request(client, fake):
    result = import_text(client, ["2026-12-01,12.00,PayPal Europe S.a.r.l. et Cie S.C.A,"])

    assert fake.prompts == []
    assert result["uncategorized"] == 1
    assert result["ai_status"] == "not_needed"


def test_a_corrected_paypal_payment_is_not_reused(client, fake):
    categories = {c["name"]: c["id"] for c in client.get("/categories").json()}
    client.post("/expenses", json={
        "date": "2026-11-01", "amount_cents": 1200,
        "description": "PayPal Europe S.a.r.l. et Cie S.C.A", "category_id": categories["Eating out"],
    })
    result = import_text(client, ["2026-12-01,40.00,PayPal Europe S.a.r.l. et Cie S.C.A,"])

    assert result["categorized"] == 0
    new = [e for e in stored(client) if e["date"] == "2026-12-01"][0]
    assert new["category_id"] is None


@pytest.mark.parametrize("payee", ["Zalando SE", "Kaufland", "Payback Shop Beispiel", "Amazonas Grill"])
def test_shops_with_similar_names_are_still_categorized(client, fake, payee):
    import_text(client, [f"2026-12-01,12.00,{payee},"])

    assert [p for _, p in payee_lines(fake.prompts[0])] == [payee]

