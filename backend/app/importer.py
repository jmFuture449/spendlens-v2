"""CSV import: turns an uploaded file into expenses, row by row.

Golden rule: a bad row never stops the import. Every problem becomes a
message like "Row 7: invalid date '32.13.2026'" and the good rows still
get imported. The agreed rules for each edge case are in PROGRESS.md and
tests/fixtures/README.md.

The file format is:  date,amount,description,category
"""

import csv
import io
import re
import sqlite3
from datetime import date

from pydantic import ValidationError

from app import db
from app.models import ExpenseIn

REQUIRED_COLUMNS = ["date", "amount", "description"]  # "category" is optional
HEADER_HINT = "date,amount,description,category"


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


def parse_csv(data: bytes, categories: dict[str, int]) -> tuple[list[tuple[int, ExpenseIn]], list[str]]:
    """Read a whole CSV file.

    categories: {"Groceries": 1, ...}
    Returns (valid_rows, errors): valid_rows is a list of (row_number, ExpenseIn),
    errors a list of messages. Row 1 is the header.
    """
    text = _decode(data)
    if not text.strip():
        return [], ["The file is empty, nothing to import."]

    try:
        reader = csv.reader(io.StringIO(text, newline=""), delimiter=_pick_delimiter(text))
        records = list(reader)
    except csv.Error as error:
        return [], [f"Row 1: the file could not be read as CSV ({error})"]

    header = [name.strip().lower() for name in records[0]]
    if not all(column in header for column in REQUIRED_COLUMNS):
        return [], [f"Row 1: header missing or incomplete, the first line must be: {HEADER_HINT}"]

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


def import_csv(conn: sqlite3.Connection, data: bytes) -> dict:
    """Parse the file, skip expenses that already exist, store the rest.

    Returns {"imported": <number>, "errors": [<messages, sorted by row>]}.
    """
    categories = {c.name: c.id for c in db.list_categories(conn)}
    valid_rows, errors = parse_csv(data, categories)

    # Check for duplicates BEFORE storing anything, so two identical rows in the
    # same file (two real coffees) are both imported, but importing a file again
    # skips everything that is already there.
    already_there = [db.expense_exists(conn, expense) for _, expense in valid_rows]

    imported = 0
    for (row_number, expense), exists in zip(valid_rows, already_there):
        if exists:
            amount = f"{expense.amount_cents // 100}.{expense.amount_cents % 100:02d}"
            errors.append(
                f"Row {row_number}: skipped, already imported "
                f"({expense.date}, {amount}, {expense.description})"
            )
        else:
            db.create_expense(conn, expense, source="csv")
            imported += 1

    return {"imported": imported, "errors": sorted(errors, key=_row_number)}
