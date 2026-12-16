"""Tests for importing ING bank exports through POST /import (phase 7, feature 1).

ING's CSV has lines of account information (IBAN, names, balance) above the header,
comes in two variants (with or without the balance column), uses ';', no quotes,
Windows-1252, and minus amounts for expenses. The agreed rules are in PLAN.md
(phase 7) and the test files are described in tests/fixtures/README.md.
All data in the test files is made up.
"""

import json

import pytest

from app.importer import parse_csv
from test_import_api import FIXTURES, counts, error_rows, stored, upload

CATEGORIES = {"Groceries": 1, "Other": 7}

# What both November files must turn into: (date, amount_cents, description), oldest first.
NOVEMBER_EXPENSES = [
    ("2026-11-01", 85000, "Hausverwaltung Beispiel"),
    ("2026-11-05", 4900, "Verkehrsbetriebe Musterstadt"),  # ';' inside the purpose text
    ("2026-11-10", 250, "Entgelt"),                        # no payee -> Buchungstext
    ("2026-11-20", 123456, "Möbelhaus Beispiel"),          # -1.234,56
    ("2026-11-25", 8500, "Stadtwerke Musterstadt"),        # Buchung 25.11., Wertstellung 26.11.
    ("2026-11-28", 480, "Bäckerei Müller"),                # umlauts from Windows-1252
]


def summary(client) -> list[tuple[str, int, str]]:
    return [(e["date"], e["amount_cents"], e["description"]) for e in stored(client)]


def skipped_income(result: dict) -> list[int]:
    return [
        row for row, message in zip(error_rows(result), result["errors"])
        if "skipped, income" in message
    ]


def rejected(result: dict) -> list[int]:
    return [
        row for row, message in zip(error_rows(result), result["errors"])
        if "skipped" not in message
    ]


# --- Both header variants -------------------------------------------------------

@pytest.mark.parametrize(
    "filename, income_rows",
    [
        # 13 info lines, header on line 14, first row is "Row 15".
        ("ing_with_balance.csv", [16, 19]),
        # No "Saldo" info line: header on line 13, so the header must be searched for.
        ("ing_without_balance.csv", [15, 18]),
    ],
)
def test_ing_export_imports_expenses(client, filename, income_rows):
    result = upload(client, filename)

    assert result["imported"] == 6
    assert summary(client) == NOVEMBER_EXPENSES
    # Salary and refund are not errors: they are skipped, with real file line numbers.
    assert skipped_income(result) == income_rows
    assert rejected(result) == []


def test_ing_rows_arrive_uncategorized(client):
    upload(client, "ing_with_balance.csv")
    expenses = stored(client)

    assert len(expenses) == 6
    assert all(e["category_id"] is None for e in expenses)


def test_income_message_names_date_and_amount(client):
    result = upload(client, "ing_without_balance.csv")

    salary = next(m for m in result["errors"] if m.startswith("Row 15:"))
    assert "skipped, income" in salary
    assert "2026-11-27" in salary
    assert "2500.00" in salary


# --- Personal data stays out ----------------------------------------------------

def test_account_information_is_never_stored_or_returned(client):
    result = upload(client, "ing_with_balance.csv")
    assert result["imported"] == 6  # otherwise this test would pass on an empty database
    everything = json.dumps(result, ensure_ascii=False) + json.dumps(stored(client), ensure_ascii=False)

    for private in [
        "DE00",            # IBAN
        "Mustermann",      # account holder
        "Girokonto",       # account name
        "2.345,67",        # balance on top
        "234567",          # ... or as cents
        "REF0001",         # Referenz column
        "VISA Debitkarte", # Verwendungszweck column
        "Kundennr",        # Verwendungszweck after the extra ';'
    ]:
        assert private not in everything, f"{private!r} should not be stored or returned"


# --- Bad rows -------------------------------------------------------------------

def test_bad_ing_rows_are_rejected_and_good_ones_imported(client):
    result = upload(client, "ing_bad_rows.csv")

    assert result["imported"] == 2
    assert summary(client) == [
        ("2026-11-25", 795, "Apotheke am Platz"),
        ("2026-11-30", 2340, "Supermarkt Frisch"),
    ]
    # 15 invalid date, 16 'abc', 17 zero, 18 USD, 19 too few values.
    assert rejected(result) == [15, 16, 17, 18, 19]


def test_other_currency_is_named_in_the_error(client):
    result = upload(client, "ing_bad_rows.csv")

    usd = next(m for m in result["errors"] if m.startswith("Row 18:"))
    assert "USD" in usd


def test_ing_header_only_file(client):
    assert counts(upload(client, "ing_header_only.csv")) == {"imported": 0, "errors": []}


# --- Importing again, other encodings -------------------------------------------

def test_same_ing_file_twice_skips_everything(client):
    upload(client, "ing_without_balance.csv")
    second = upload(client, "ing_without_balance.csv")

    assert second["imported"] == 0
    assert rejected(second) == []
    assert sum("already imported" in m for m in second["errors"]) == 6
    assert len(stored(client)) == 6


def test_ing_file_saved_as_utf8_imports_the_same(client):
    # E.g. after opening and saving the export in Excel: UTF-8 with BOM.
    data = (FIXTURES / "ing_without_balance.csv").read_bytes().decode("cp1252").encode("utf-8-sig")
    response = client.post("/import", files={"file": ("ing.csv", data, "text/csv")})

    assert response.status_code == 200
    assert response.json()["imported"] == 6
    assert summary(client) == NOVEMBER_EXPENSES


# --- Neither format -------------------------------------------------------------

def test_unknown_format_names_both_supported_formats(client):
    data = "Kontoauszug;Musterbank\r\n\r\nDatum;Betrag;Text\r\n01.11.2026;-5,00;Kiosk\r\n".encode("utf-8")
    response = client.post("/import", files={"file": ("other.csv", data, "text/csv")})
    result = response.json()

    assert result["imported"] == 0
    assert len(result["errors"]) == 1
    message = result["errors"][0]
    # "Row 1: header missing" is what the Import screen recognises as a file problem.
    assert message.startswith("Row 1: header missing")
    assert "date,amount,description,category" in message
    assert "ING" in message


@pytest.mark.parametrize(
    "lines",
    [
        ["Umsatzanzeige;x", "Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;"
         "Verwendungszweck;Referenz;Betrag;Währung", ";;;;;;;"],
        ["Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;"
         "Verwendungszweck;Referenz;Saldo;Währung;Betrag;Währung", "01.11.2026"],
        ["Buchung;Auftraggeber/Empfänger;Betrag", "01.11.2026;Kiosk;-1,00;EUR;x;y;z"],
    ],
)
def test_odd_ing_files_never_crash(lines):
    rows, errors = parse_csv("\r\n".join(lines).encode("cp1252"), CATEGORIES)  # must not raise
    assert isinstance(rows, list)
    assert isinstance(errors, list)


# --- PayPal: the shop name from the purpose text (Jacqueline decided, 2026-12-16) -----
# ING writes PayPal payments with PayPal as the payee and the shop only in the purpose
# text: ".../PP.1234.PP/. Zalando SE, Ihr Einkauf bei Zalando SE". The description
# becomes "PayPal: Zalando SE"; nothing else from the purpose text is kept.

def test_paypal_rows_get_the_shop_name(client):
    result = upload(client, "ing_paypal.csv")

    assert result["imported"] == 5
    assert summary(client) == [
        ("2026-11-16", 3000, "Kaufhaus Beispiel"),           # not PayPal: payee as always
        ("2026-11-18", 1500, "PayPal Europe S.a.r.l. et Cie S.C.A"),  # no shop name to find
        ("2026-11-20", 2499, "PayPal: Spieleladen Beispiel"),  # ';' inside the purpose text
        ("2026-11-22", 720, "PayPal: Bäckerei Schön"),
        ("2026-11-24", 5995, "PayPal: Zalando SE"),
    ]


def test_paypal_rows_imported_before_the_shop_name_are_still_recognised(client):
    # Rows imported before 2026-12-16 have the plain PayPal payee as description.
    client.post("/expenses", json={
        "date": "2026-11-24", "amount_cents": 5995, "description": "PayPal Europe S.a.r.l. et Cie S.C.A",
    })
    result = upload(client, "ing_paypal.csv")

    assert result["imported"] == 4
    assert any("skipped, already imported (2026-11-24, 59.95, PayPal: Zalando SE)" in m for m in result["errors"])


def test_paypal_shop_rows_are_sent_to_the_ai_without_the_purpose_text(client, monkeypatch):
    from app import categorizer
    prompts = []
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-real")
    monkeypatch.setattr(categorizer, "_ask_gemini", lambda prompt, schema, key: prompts.append(prompt) or '{"results": []}')
    upload(client, "ing_paypal.csv")

    assert "PayPal: Zalando SE | 59.95 EUR" in prompts[0]
    assert "PP.1111.PP" not in prompts[0] and "1000000000001" not in prompts[0]
    assert "PayPal Europe" not in prompts[0]  # the one without a shop name stays Uncategorized

