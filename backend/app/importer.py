"""CSV import: turns an uploaded file into expenses, row by row.

Golden rule: a bad row never stops the import. Every problem becomes a
message like "Row 7: invalid date '32.13.2026'" and the good rows still
get imported. The agreed rules for each edge case are in PROGRESS.md and
tests/fixtures/README.md.

Two file formats work, told apart automatically:
- our own:  date,amount,description,category  (positive amounts are expenses)
- an ING bank export, uploaded as it is (see "ING bank exports" below)
"""

import csv
import io
import re
import sqlite3
from datetime import date

from pydantic import ValidationError

from app import categorizer, db
from app.models import ExpenseIn

REQUIRED_COLUMNS = ["date", "amount", "description"]  # "category" is optional
HEADER_HINT = "date,amount,description,category"
HEADER_MISSING = (
    f"Row 1: header missing or incomplete, the first line must be: {HEADER_HINT} "
    "(or upload an ING export as it is)"
)


# --- Dates ----------------------------------------------------------------------

ISO_DATE = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})$")      # 2026-11-03, 2026-11-3
GERMAN_DATE = re.compile(r"^(\d{1,2})\.(\d{1,2})\.(\d{4})$")  # 03.11.2026, 3.11.2026


def parse_date(text: str) -> str:
    """Turn an ISO or German date into 'YYYY-MM-DD'. Raises ValueError if invalid."""
    text = text.strip()
    if not text:
        raise ValueError("date is missing")

    if match := ISO_DATE.match(text):
        year, month, day = match.groups()
    elif match := GERMAN_DATE.match(text):
        day, month, year = match.groups()
    elif "/" in text:
        # 11/03/2026 could be 3 November (US) or 11 March (Europe): don't guess.
        raise ValueError(f"unclear date '{text}', please use DD.MM.YYYY or YYYY-MM-DD")
    else:
        raise ValueError(f"invalid date '{text}', please use DD.MM.YYYY or YYYY-MM-DD")

    try:
        # date() refuses impossible days such as 30 February.
        return date(int(year), int(month), int(day)).isoformat()
    except ValueError:
        raise ValueError(f"invalid date '{text}', this day does not exist")


# --- Amounts --------------------------------------------------------------------

WHOLE = re.compile(r"^\d+$")                                    # 7
DOT_DECIMAL = re.compile(r"^\d+\.\d{1,2}$")                     # 12.50, 12.5
COMMA_DECIMAL = re.compile(r"^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$")  # 12,50, 1.234,56
UNCLEAR = re.compile(r"^\d{1,3}(\.\d{3})+$")                    # 3.999, 1.234


def parse_amount(text: str) -> int:
    """Turn an amount in euros into whole cents ('12,50' -> 1250). Raises ValueError if invalid."""
    original = text.strip()
    if not original:
        raise ValueError("amount is missing")

    # Remove the euro sign, the word EUR and any spaces: "12,00 EUR" -> "12,00".
    cleaned = original.replace("€", "")
    cleaned = re.sub(r"eur", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s", "", cleaned)

    if cleaned.startswith("-"):
        raise ValueError(f"negative amount '{original}', refunds and income are not supported")

    if WHOLE.match(cleaned) or DOT_DECIMAL.match(cleaned):
        number = cleaned
    elif COMMA_DECIMAL.match(cleaned):
        # German style: drop the thousands dots, then the comma becomes the decimal point.
        number = cleaned.replace(".", "").replace(",", ".")
    elif UNCLEAR.match(cleaned):
        raise ValueError(f"unclear amount '{original}', please write e.g. 3999,00 or 3.99")
    else:
        raise ValueError(f"invalid amount '{original}', use a euro amount like 12.50 or 12,50")

    # Count cents with whole numbers only (no floats): "12.5" -> 12 euros + "50" cents.
    euros, _, cents = number.partition(".")
    total = int(euros) * 100 + int((cents + "00")[:2])
    if total <= 0:
        raise ValueError(f"amount must be more than 0, got '{original}'")
    return total


# --- Reading the file -----------------------------------------------------------

def _decode(data: bytes) -> str:
    """Bytes -> text. UTF-8 first (with or without Excel's BOM), else Windows-1252."""
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        # Older German bank exports. "replace" means: never crash on odd bytes.
        return data.decode("cp1252", errors="replace")


def _pick_delimiter(text: str) -> str:
    """German Excel uses ';' because ',' is the decimal sign. Decide from the header line."""
    first_line = text.lstrip().split("\n", 1)[0]
    return ";" if first_line.count(";") > first_line.count(",") else ","


def _parse_row(values: dict[str, str], categories: dict[str, int]) -> tuple[ExpenseIn | None, list[str]]:
    """Check one row. Returns (expense, []) if valid, or (None, [problems])."""
    problems = []
    parsed_date = amount_cents = None

    try:
        parsed_date = parse_date(values["date"])
    except ValueError as error:
        problems.append(str(error))

    try:
        amount_cents = parse_amount(values["amount"])
    except ValueError as error:
        problems.append(str(error))

    description = values["description"].strip()
    if not description:
        problems.append("description is missing")

    category_id = None
    category_name = values.get("category", "").strip()
    if category_name:
        # Case doesn't matter: "groceries" finds "Groceries".
        by_lower_name = {name.lower(): id_ for name, id_ in categories.items()}
        category_id = by_lower_name.get(category_name.lower())
        if category_id is None:
            allowed = ", ".join(categories)
            problems.append(f"unknown category '{category_name}', allowed: {allowed}")

    if problems:
        return None, problems
    try:
        return ExpenseIn(
            date=parsed_date, amount_cents=amount_cents,
            description=description, category_id=category_id,
        ), []
    except ValidationError as error:  # safety net; the checks above should catch everything
        return None, [error.errors()[0]["msg"]]


# --- ING bank exports -------------------------------------------------------------
#
# ING's export starts with lines of account information (IBAN, names, balance), then
# the header, e.g.  Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;
# Verwendungszweck;Referenz;Betrag;Währung  (with "Saldo;Währung" before "Betrag" if the
# balance is included). Values are separated by ';' and never in quotes.
# We only read: date (Buchung), payee (Auftraggeber/Empfänger, else Buchungstext),
# amount (Betrag) and its currency (the Währung right after Betrag). The lines above
# the header and all other columns are ignored, so they never reach the database.

ING_COLUMNS = {"buchung", "auftraggeber/empfänger", "betrag"}  # these mark an ING header


def _find_ing_header(lines: list[str]) -> int | None:
    """Index of the line that is an ING header, or None if the file isn't an ING export."""
    for index, line in enumerate(lines):
        if ING_COLUMNS <= {cell.strip().lower() for cell in line.split(";")}:
            return index
    return None


def _ing_cells(cells: list[str], header: list[str]) -> dict[str, str] | str:
    """Match one row's values to the header. Returns {column: value}, or an error message.

    ING writes no quotes, so a ';' typed in the purpose text gives extra values.
    Then we read from both ends: columns before "Verwendungszweck" from the left,
    the ones after it (Betrag, Währung) from the right.
    """
    extra = len(cells) - len(header)
    if extra < 0:
        return f"only {len(cells)} values, but the header has {len(header)} columns"
    if extra > 0 and "verwendungszweck" not in header:
        return f"{len(cells)} values, but the header has {len(header)} columns"

    purpose = header.index("verwendungszweck") if extra else len(header)
    values = {}
    for position, name in enumerate(header):
        if name in values:
            continue  # "Währung" appears twice: keep the first, the one after Betrag is read below
        values[name] = cells[position if position < purpose else position + extra]
    if extra:  # put the purpose text back together (only used to find a PayPal shop name)
        values["verwendungszweck"] = ";".join(cells[purpose:purpose + extra + 1])

    amount_at = header.index("betrag")
    after_amount = amount_at + 1
    if after_amount < len(header) and header[after_amount] == "währung":
        values["currency"] = cells[after_amount if after_amount < purpose else after_amount + extra]
    return values


# ING's purpose text of a PayPal payment ends with "Ihr Einkauf bei <shop>".
PAYPAL_SHOP = re.compile(r"Ihr Einkauf bei (.+?)\s*$")


def _paypal_shop(payee: str, purpose: str) -> str | None:
    """The shop of a PayPal payment, read from the purpose text, or None.

    PayPal is only the payment service; the shop says what was bought (Jacqueline
    decided, 2026-12-16). Only the shop name is kept, never the rest of the purpose text.
    """
    if not re.search(r"\bpaypal\b", payee, re.IGNORECASE):
        return None
    match = PAYPAL_SHOP.search(purpose)
    return match.group(1) if match else None


def _parse_ing_row(values: dict[str, str]) -> tuple[ExpenseIn | None, str]:
    """One ING row -> (expense, ""), or (None, message) for skipped income or a bad row."""
    problems = []
    parsed_date = amount_cents = None

    try:
        parsed_date = parse_date(values["buchung"])
    except ValueError as error:
        problems.append(str(error))

    # Minus = money going out = an expense. Without a minus it is income or a refund.
    amount_text = values["betrag"].strip()
    is_expense = amount_text.startswith("-")
    try:
        amount_cents = parse_amount(amount_text.lstrip("-+"))
    except ValueError as error:
        problems.append(str(error))

    description = values["auftraggeber/empfänger"].strip() or values.get("buchungstext", "").strip()
    shop = _paypal_shop(description, values.get("verwendungszweck", ""))
    if shop:
        description = f"PayPal: {shop}"
    if not description:
        problems.append("description is missing")

    currency = values.get("currency", "").strip()
    if currency and currency.upper() != "EUR":
        problems.append(f"currency '{currency}' is not supported, SpendLens only works in euros")

    if problems:
        return None, "; ".join(problems)
    if not is_expense:
        amount = f"{amount_cents // 100}.{amount_cents % 100:02d}"
        return None, f"skipped, income or refund ({parsed_date}, {amount}, {description})"
    try:
        return ExpenseIn(date=parsed_date, amount_cents=amount_cents, description=description), ""
    except ValidationError as error:  # safety net; the checks above should catch everything
        return None, error.errors()[0]["msg"]


def _parse_ing(lines: list[str], header_at: int) -> tuple[list[tuple[int, ExpenseIn]], list[str]]:
    """Read the rows below the ING header. Row numbers are real file lines."""
    header = [name.strip().lower() for name in lines[header_at].split(";")]
    valid_rows, errors = [], []

    for row_number, line in enumerate(lines[header_at + 1:], start=header_at + 2):
        cells = line.split(";")
        if all(not cell.strip() for cell in cells):
            continue  # blank line: skip silently

        values = _ing_cells(cells, header)
        if isinstance(values, str):
            errors.append(f"Row {row_number}: {values}")
            continue

        expense, message = _parse_ing_row(values)
        if expense:
            valid_rows.append((row_number, expense))
        else:
            errors.append(f"Row {row_number}: {message}")

    return valid_rows, errors


# --- Any file ---------------------------------------------------------------------

def parse_csv(data: bytes, categories: dict[str, int]) -> tuple[list[tuple[int, ExpenseIn]], list[str]]:
    """Read a whole CSV file, in our own format or as an ING export.

    categories: {"Groceries": 1, ...}
    Returns (valid_rows, errors): valid_rows is a list of (row_number, ExpenseIn),
    errors a list of messages. Row 1 is the header.
    """
    text = _decode(data)
    if not text.strip():
        return [], ["The file is empty, nothing to import."]

    lines = text.replace("\r\n", "\n").split("\n")
    ing_header_at = _find_ing_header(lines)
    if ing_header_at is not None:
        return _parse_ing(lines, ing_header_at)

    try:
        reader = csv.reader(io.StringIO(text, newline=""), delimiter=_pick_delimiter(text))
        records = list(reader)
    except csv.Error as error:
        return [], [f"Row 1: the file could not be read as CSV ({error})"]

    header = [name.strip().lower() for name in records[0]]
    if not all(column in header for column in REQUIRED_COLUMNS):
        return [], [HEADER_MISSING]

    valid_rows, errors = [], []
    for row_number, record in enumerate(records[1:], start=2):
        if all(not value.strip() for value in record):
            continue  # blank line: skip silently

        if len(record) > len(header):
            errors.append(
                f"Row {row_number}: {len(record)} values, but the header has {len(header)} columns. "
                f"Is there a value with a separator in it that needs quotes, like \"12,50\"?"
            )
            continue
        if len(record) < len(header):
            errors.append(
                f"Row {row_number}: only {len(record)} values, but the header has {len(header)} columns"
            )
            continue

        expense, problems = _parse_row(dict(zip(header, record)), categories)
        if expense:
            valid_rows.append((row_number, expense))
        else:
            errors.append(f"Row {row_number}: " + "; ".join(problems))

    return valid_rows, errors


# --- Import into the database ---------------------------------------------------

def _row_number(message: str) -> int:
    match = re.match(r"Row (\d+):", message)
    return int(match.group(1)) if match else 0


def _already_there(conn: sqlite3.Connection, expense: ExpenseIn) -> bool:
    """True if this expense was imported before.

    PayPal rows imported before 2026-12-16 were saved with the plain PayPal payee instead
    of "PayPal: <shop>", so for those a PayPal expense on the same day with the same
    amount also counts.
    """
    if db.expense_exists(conn, expense):
        return True
    if expense.description.startswith("PayPal: "):
        return any(
            categorizer.is_payment_service(description)
            for description in db.descriptions_on(conn, expense.date, expense.amount_cents)
        )
    return False


def import_csv(conn: sqlite3.Connection, data: bytes, use_ai: bool = True) -> dict:
    """Parse the file, skip expenses that already exist, store the rest.

    use_ai=False skips the Gemini step (used when filling the demo data, phase 8).

    Returns {"imported": <number>, "errors": [<messages, sorted by row>],
    "categorized", "uncategorized", "ai_status"} (see categorizer.py).
    """
    categories = {c.name: c.id for c in db.list_categories(conn)}
    valid_rows, errors = parse_csv(data, categories)

    # Check for duplicates BEFORE storing anything, so two identical rows in the
    # same file (two real coffees) are both imported, but importing a file again
    # skips everything that is already there.
    already_there = [_already_there(conn, expense) for _, expense in valid_rows]

    imported = []
    for (row_number, expense), exists in zip(valid_rows, already_there):
        if exists:
            amount = f"{expense.amount_cents // 100}.{expense.amount_cents % 100:02d}"
            errors.append(
                f"Row {row_number}: skipped, already imported "
                f"({expense.date}, {amount}, {expense.description})"
            )
        else:
            imported.append(db.create_expense(conn, expense, source="csv"))

    # Give the new expenses without a category one (earlier choices, then the AI).
    ai = categorizer.categorize(conn, imported, use_ai=use_ai)

    return {
        "imported": len(imported),
        "errors": sorted(errors, key=_row_number),
        "categorized": ai.categorized,
        "uncategorized": ai.uncategorized,
        "ai_status": ai.ai_status,
    }
