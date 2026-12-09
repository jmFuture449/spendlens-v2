"""Unit tests for the CSV importer's building blocks (phase 3).

These test importer.py directly, without the API or a database:
- parse_date("03.11.2026")  -> "2026-11-03"     (ValueError if invalid)
- parse_amount("12,50")     -> 1250 cents       (ValueError if invalid)
- parse_csv(data, categories) -> (valid_rows, errors)
    data:       the raw file bytes
    categories: {"Groceries": 1, ...} (name -> id)
    valid_rows: list of (row_number, ExpenseIn)
    errors:     list of messages like "Row 7: invalid date '32.13.2026'"

Written BEFORE the importer, from the expected results agreed in
tests/fixtures/README.md and PROGRESS.md.
"""

import pytest

from app.importer import parse_amount, parse_csv, parse_date

CATEGORIES = {
    "Groceries": 1, "Rent": 2, "Transport": 3, "Eating out": 4,
    "Leisure": 5, "Health": 6, "Other": 7,
}


def csv_bytes(*lines: str) -> bytes:
    """Build a small CSV file in memory: header + the given lines."""
    return "\r\n".join(["date,amount,description,category", *lines]).encode("utf-8")


# --- Dates ----------------------------------------------------------------------

@pytest.mark.parametrize(
    "text, expected",
    [
        ("2026-11-03", "2026-11-03"),  # ISO stays as it is
        ("03.11.2026", "2026-11-03"),  # German date
        ("2026-11-3", "2026-11-03"),   # no leading zero -> tidied up
        ("3.11.2026", "2026-11-03"),   # German, no leading zero
        ("29.02.2028", "2028-02-29"),  # leap year
    ],
)
def test_valid_dates_become_iso(text, expected):
    assert parse_date(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "11/03/2026",  # unclear: 3 November or 11 March?
        "not a date",
        "32.13.2026",  # impossible day and month
        "2026-02-30",  # impossible day
        "31.11.2026",  # November has 30 days
        "",
    ],
)
def test_invalid_dates_are_rejected(text):
    with pytest.raises(ValueError):
        parse_date(text)


# --- Amounts --------------------------------------------------------------------

@pytest.mark.parametrize(
    "text, expected_cents",
    [
        ("12.50", 1250),
        ("12.5", 1250),
        ("12,50", 1250),        # German decimal comma
        ("1.234,56", 123456),   # German thousands dot
        ("7", 700),
        ("€12", 1200),
        ("12 €", 1200),
        ("12,00 EUR", 1200),
        ("0.01", 1),
    ],
)
def test_valid_amounts_become_cents(text, expected_cents):
    assert parse_amount(text) == expected_cents


@pytest.mark.parametrize(
    "text",
    [
        "-45.00",   # negative: refunds/income are not supported
        "abc",
        "0.00",     # must be more than 0
        "3.999",    # unclear: 3.999 € or 3,999 €?
        "1.234",    # unclear for the same reason
        "$12",      # other currency
        "12 USD",
        "",
    ],
)
def test_invalid_amounts_are_rejected(text):
    with pytest.raises(ValueError):
        parse_amount(text)


def test_amount_is_never_a_float():
    # Floats can't store 0.1 exactly; money must be whole cents.
    assert isinstance(parse_amount("0.10"), int)


# --- Whole file -----------------------------------------------------------------

def test_valid_rows_carry_their_row_number():
    rows, errors = parse_csv(csv_bytes("2026-11-03,12.50,Kiosk,Other"), CATEGORIES)

    assert errors == []
    assert len(rows) == 1
    row_number, expense = rows[0]
    assert row_number == 2  # header is row 1
    assert expense.date == "2026-11-03"
    assert expense.amount_cents == 1250
    assert expense.description == "Kiosk"
    assert expense.category_id == CATEGORIES["Other"]


def test_bad_row_does_not_stop_the_good_ones():
    data = csv_bytes(
        "2026-11-03,12.50,Kiosk,Other",
        "32.13.2026,8.00,Bad date,Other",
        "2026-11-05,9.00,Bakery,Groceries",
    )
    rows, errors = parse_csv(data, CATEGORIES)

    assert [number for number, _ in rows] == [2, 4]
    assert len(errors) == 1
    assert errors[0].startswith("Row 3:")
    assert "32.13.2026" in errors[0]  # the message shows the bad value


@pytest.mark.parametrize("name", ["groceries", "GROCERIES", " Groceries "])
def test_category_matches_ignoring_case_and_spaces(name):
    rows, errors = parse_csv(csv_bytes(f"2026-11-03,12.50,Kiosk,{name}"), CATEGORIES)
    assert errors == []
    assert rows[0][1].category_id == CATEGORIES["Groceries"]


def test_empty_category_means_uncategorized():
    rows, errors = parse_csv(csv_bytes("2026-11-03,12.50,Kiosk,"), CATEGORIES)
    assert errors == []
    assert rows[0][1].category_id is None


def test_unknown_category_lists_the_allowed_ones():
    rows, errors = parse_csv(csv_bytes("2026-11-03,40.00,Concert,Concerts"), CATEGORIES)

    assert rows == []
    assert errors[0].startswith("Row 2:")
    assert "Concerts" in errors[0]
    assert "Groceries" in errors[0]  # tells you what is allowed


def test_description_is_trimmed():
    rows, _ = parse_csv(csv_bytes("2026-11-03,12.50,  Kiosk  ,Other"), CATEGORIES)
    assert rows[0][1].description == "Kiosk"


@pytest.mark.parametrize(
    "data",
    [
        b"",                                  # empty file
        b"\x00\xff\xfe\x00garbage\x80\x81",   # random bytes, not a CSV at all
        b"date,amount\r\n",                   # header with columns missing
        "date;amount;description;category\r\n;;;\r\n".encode("utf-8"),
    ],
)
def test_never_crashes(data):
    rows, errors = parse_csv(data, CATEGORIES)  # must not raise
    assert isinstance(rows, list)
    assert isinstance(errors, list)
