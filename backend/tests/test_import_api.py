"""Tests for POST /import with the test CSVs in tests/fixtures/ (phase 3).

The file is sent as a form upload in the field "file" (like the "Choose file" button in /docs).
The answer is always 200 with {"imported": <number>, "errors": [<messages>]}:
a bad row or a bad file is reported in "errors", never as a crash.

Expected numbers come from tests/fixtures/README.md.
"""

import re
from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


def upload(client, filename: str) -> dict:
    """Send a fixture file to /import and return the JSON answer."""
    data = (FIXTURES / filename).read_bytes()
    response = client.post("/import", files={"file": (filename, data, "text/csv")})
    assert response.status_code == 200, response.text
    return response.json()


def counts(result: dict) -> dict:
    """Only the import part of the answer (the AI categorization fields are tested in test_categorizer.py)."""
    return {"imported": result["imported"], "errors": result["errors"]}


def error_rows(result: dict) -> list[int]:
    """The row numbers from messages like 'Row 7: invalid date ...'."""
    numbers = []
    for message in result["errors"]:
        match = re.match(r"Row (\d+):", message)
        assert match, f"error without row number: {message!r}"
        numbers.append(int(match.group(1)))
    return numbers


def stored(client) -> list[dict]:
    """All expenses in the database, oldest date first."""
    return sorted(client.get("/expenses").json(), key=lambda e: (e["date"], e["id"]))


def category_ids(client) -> dict[str, int]:
    return {c["name"]: c["id"] for c in client.get("/categories").json()}


# --- Monthly statements: everything valid ---------------------------------------

@pytest.mark.parametrize(
    "filename, count",
    [
        ("statement_2026-10.csv", 13),
        ("statement_2026-11.csv", 15),
        ("statement_2026-12.csv", 8),
    ],
)
def test_monthly_statement_imports_every_row(client, filename, count):
    result = upload(client, filename)

    assert counts(result) == {"imported": count, "errors": []}
    assert len(stored(client)) == count


def test_imported_expenses_are_stored_correctly(client):
    upload(client, "statement_2026-11.csv")
    expenses = stored(client)
    ids = category_ids(client)

    rent = expenses[0]
    assert rent["date"] == "2026-11-01"
    assert rent["amount_cents"] == 85000
    assert rent["description"] == "Miete Wohnung November"
    assert rent["category_id"] == ids["Rent"]
    assert rent["source"] == "csv"  # not "manual"

    assert expenses[-1]["category_id"] is None  # last row has no category
    assert sum(e["amount_cents"] for e in expenses) == 154714  # 1,547.14 €


# --- Edge cases (one file each) -------------------------------------------------

def test_empty_fields(client):
    result = upload(client, "empty_fields.csv")
    assert result["imported"] == 2
    assert error_rows(result) == [3, 4, 5, 6]


def test_date_formats(client):
    result = upload(client, "date_formats.csv")

    assert result["imported"] == 4
    assert error_rows(result) == [4, 5, 6, 7]
    assert "11/03/2026" in result["errors"][0]
    assert {e["date"] for e in stored(client)} == {"2026-11-03"}  # all tidied to ISO


def test_amounts(client):
    result = upload(client, "amounts.csv")

    assert result["imported"] == 7
    assert error_rows(result) == [5, 7, 8, 10, 13]
    assert [e["amount_cents"] for e in stored(client)] == [1250, 1250, 123456, 1200, 700, 1200, 1200]


def test_special_characters_survive(client):
    result = upload(client, "special_characters.csv")

    assert counts(result) == {"imported": 5, "errors": []}
    assert [e["description"] for e in stored(client)] == [
        "Bäckerei Müller",
        "Pizza, Pasta & Wein",
        'Café "Zum Glück"',
        "Geburtstagskuchen 🎂",
        "Straße Grüße Öl",
    ]


def test_utf8_with_bom(client):
    result = upload(client, "utf8_bom.csv")

    assert counts(result) == {"imported": 2, "errors": []}
    assert stored(client)[0]["description"] == "Bäckerei Müller"


def test_windows_1252_encoding(client):
    result = upload(client, "latin1_windows1252.csv")

    assert counts(result) == {"imported": 3, "errors": []}
    assert [e["description"] for e in stored(client)] == [
        "Bäckerei Müller",
        "Blumenladen Größe",   # not "GrÃ¶ÃŸe"
        "Überweisung Verein",
    ]


def test_semicolon_german_format(client):
    result = upload(client, "semicolon_german.csv")

    assert counts(result) == {"imported": 3, "errors": []}
    expenses = stored(client)
    assert [e["date"] for e in expenses] == ["2026-11-03", "2026-11-04", "2026-11-05"]
    assert [e["amount_cents"] for e in expenses] == [1250, 123456, 5800]


def test_missing_header_rejects_the_whole_file(client):
    result = upload(client, "missing_header.csv")

    assert result["imported"] == 0
    assert error_rows(result) == [1]
    assert "header" in result["errors"][0].lower()
    assert stored(client) == []


def test_extra_columns_are_ignored(client):
    assert counts(upload(client, "extra_columns.csv")) == {"imported": 2, "errors": []}


def test_columns_found_by_name(client):
    assert counts(upload(client, "columns_reordered.csv")) == {"imported": 1, "errors": []}
    expense = stored(client)[0]
    assert expense["date"] == "2026-11-03"
    assert expense["amount_cents"] == 1250
    assert expense["description"] == "Supermarkt Frisch"


def test_wrong_column_count(client):
    result = upload(client, "wrong_column_count.csv")

    assert result["imported"] == 1
    assert error_rows(result) == [3, 4, 5]
    # Too many values: the message hints at a comma that needs quotes.
    assert "quote" in result["errors"][1].lower()
    assert "quote" in result["errors"][2].lower()


def test_blank_lines_are_skipped_silently(client):
    assert counts(upload(client, "blank_lines.csv")) == {"imported": 2, "errors": []}


def test_unknown_category(client):
    result = upload(client, "unknown_category.csv")

    assert result["imported"] == 2
    assert error_rows(result) == [3]
    assert "Concerts" in result["errors"][0]
    ids = category_ids(client)
    assert [e["category_id"] for e in stored(client)] == [ids["Groceries"], ids["Groceries"]]


def test_header_only_file(client):
    assert counts(upload(client, "header_only.csv")) == {"imported": 0, "errors": []}


def test_empty_file(client):
    result = upload(client, "empty.csv")

    assert result["imported"] == 0
    assert len(result["errors"]) == 1
    assert "empty" in result["errors"][0].lower()


def test_mixed_demo_file(client):
    result = upload(client, "mixed_demo.csv")
    assert result["imported"] == 12
    assert error_rows(result) == [6, 8, 11]


# --- Duplicates -----------------------------------------------------------------

def test_same_row_twice_in_one_file_is_imported_twice(client):
    # Could be two real coffees on the same day.
    assert counts(upload(client, "duplicates.csv")) == {"imported": 3, "errors": []}


def test_importing_the_same_file_again_skips_every_row(client):
    upload(client, "statement_2026-11.csv")
    result = upload(client, "statement_2026-11.csv")

    assert result["imported"] == 0
    assert error_rows(result) == list(range(2, 17))
    assert all("already imported" in message for message in result["errors"])
    assert len(stored(client)) == 15  # nothing doubled


def test_importing_duplicates_file_again_skips_both_copies(client):
    upload(client, "duplicates.csv")
    result = upload(client, "duplicates.csv")

    assert result["imported"] == 0
    assert error_rows(result) == [2, 3, 4]
    assert len(stored(client)) == 3


def test_row_matching_a_manual_expense_is_skipped(client):
    client.post(
        "/expenses",
        json={"date": "2026-11-03", "amount_cents": 1250, "description": "Supermarkt Frisch"},
    )
    result = upload(client, "extra_columns.csv")  # its row 2 is the same expense

    assert result["imported"] == 1
    assert error_rows(result) == [2]
