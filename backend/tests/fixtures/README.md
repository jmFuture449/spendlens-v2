# Test CSV files

All data is made up: no real names, accounts or IBANs.
Standard format (final, Jacqueline decided):

```
date,amount,description,category
2026-11-03,12.50,Supermarkt Frisch,Groceries
```

- `amount` in euros, dot (`12.50`) or German comma (`12,50`, `1.234,56`) decimal; the importer converts to cents. A comma amount in a comma-separated file must be in quotes (`"12,50"`).
- `category` is optional; it must match a starter category (Groceries, Rent, Transport, Eating out, Leisure, Health, Other).
- Files use Windows line endings (`\r\n`), like real bank exports. `.gitattributes` stops git from changing them.
- Row numbers below count the header as row 1, so the first data row is row 2.

## Monthly statements (all rows valid)

| File | Rows | Notes |
|---|---|---|
| `statement_2026-10.csv` | 13 | Normal month |
| `statement_2026-11.csv` | 15 | Lots of Groceries and Eating out (good for the over-budget demo in phase 4); last row has no category |
| `statement_2026-12.csv` | 8 | Month in progress (up to 2026-12-09) |

## Edge cases

All expected results were agreed with Jacqueline on 2026-12-09 (details in `PROGRESS.md`).

| File | What it tests | Expected |
|---|---|---|
| `empty_fields.csv` | Missing amount (row 3), date (row 4), description (row 5), description only spaces (row 6) | 2 imported, 4 errors |
| `date_formats.csv` | `2026-11-03`, `03.11.2026`, `11/03/2026`, `not a date`, `32.13.2026`, `2026-02-30`, `2026-11-3`, `3.11.2026` | 4 imported (ISO, German, both without leading zero → stored as `YYYY-MM-DD`), 4 errors (`11/03/2026` unclear, text, two impossible dates) |
| `amounts.csv` | `12.50`, `"12,50"`, `"1.234,56"`, `-45.00`, `€12`, `abc`, `0.00`, `7`, `3.999`, `12 €`, `"12,00 EUR"`, `$12` | 7 imported (dot and German decimals, `€`/`EUR` removed), 5 errors (`-45.00` negative, `abc`, `0.00`, `3.999` unclear, `$12` other currency) |
| `special_characters.csv` | Umlauts, comma inside quotes, escaped quotes `""`, emoji, `ß` | 5 imported, text stored unchanged |
| `utf8_bom.csv` | UTF-8 with BOM (Excel export) | 2 imported; first column still recognised as `date` |
| `latin1_windows1252.csv` | Windows-1252 encoding (older German banks) | 3 imported, umlauts correct (not `Ã¼`) |
| `semicolon_german.csv` | `;` delimiter + comma decimals + `dd.mm.yyyy` | 3 imported (separator detected from the header line) |
| `missing_header.csv` | No header line | 0 imported, 1 file-level error ("header missing") |
| `extra_columns.csv` | Additional `note` and `balance` columns | 2 imported, extra columns ignored |
| `columns_reordered.csv` | Same columns, different order | 1 imported (columns found by name) |
| `wrong_column_count.csv` | Row with too few / too many values; unquoted `12,50` shifts the columns | 1 imported, 3 errors (row count message hints at a missing quote) |
| `blank_lines.csv` | Empty lines, spaces-only line, `,,,` | 2 imported, blank lines skipped silently |
| `unknown_category.csv` | `Concerts` (not existing), `groceries` (lower case) | 2 imported (`groceries` matches "Groceries"), 1 error listing the allowed categories |
| `duplicates.csv` | Same row twice in one file | 1st import: 3 imported (both copies, could be two real purchases). 2nd import of the same file: 0 imported, 3 "skipped, already imported" |
| `header_only.csv` | Header, no data | 0 imported, 0 errors, no crash |
| `empty.csv` | 0 bytes | 0 imported, clear error, no crash |
| `mixed_demo.csv` | Realistic mix for the Import screen | 12 imported, 3 rejected (rows 6, 8, 11) |

"Same file imported twice": import `statement_2026-11.csv` two times in one test → 2nd time 0 imported, 15 skipped.
A row counts as already imported when date, amount and description match an expense that existed before this import.

## ING bank exports (phase 7)

Second supported format: the CSV that ING online banking exports (Umsatzanzeige → "Exportieren"). Rules agreed with Jacqueline on 2026-12-15 (details in `PLAN.md`, phase 7). The files copy the structure of a real ING export (Windows-1252, `;`, no quotes, `\r\n`, account information above the header); every name, IBAN, amount and reference is made up.

- Header recognised by the columns `Buchung`, `Auftraggeber/Empfänger` and `Betrag`, wherever it is in the file.
- Date from `Buchung`, description from `Auftraggeber/Empfänger` (empty → `Buchungstext`), amount from `Betrag`, currency from the column right after `Betrag`.
- Minus amount = expense, stored as positive cents. Plus amount = income or refund: skipped as "skipped, income …", not an error.
- Row numbers count real file lines.

| File | What it tests | Expected |
|---|---|---|
| `ing_with_balance.csv` | Export with balance column (`…;Saldo;Währung;Betrag;Währung`), 13 info lines, header on line 14 | 6 imported (Uncategorized), 2 skipped as income (rows 16, 19), no errors; empty payee → "Entgelt"; extra `;` in `Verwendungszweck` (row 21) still imported; `Buchung` date used, not `Wertstellungsdatum` (row 17) |
| `ing_without_balance.csv` | Same rows, export without balance (`…;Referenz;Betrag;Währung`), no `Saldo` info line, header on line 13 | Same 6 expenses, income skipped at rows 15, 18 |
| `ing_bad_rows.csv` | Invalid date (15), `abc` (16), `0,00` (17), `USD` (18), too few values (19) | 2 imported, 5 errors |
| `ing_header_only.csv` | Info lines + header, no rows | 0 imported, 0 errors |
| `ing_paypal.csv` | PayPal rows with the shop in `Verwendungszweck` ("…, Ihr Einkauf bei Zalando SE", made-up references), one with an extra `;`, one without a shop name, one non-PayPal row with the same words | 5 imported: 3 as "PayPal: <shop>", the one without shop keeps the PayPal payee, the non-PayPal row keeps its payee |

Also tested without a file: the same ING file saved as UTF-8 with BOM (imports the same), a file in neither format (one "Row 1: header missing" error naming both formats), and importing `ing_without_balance.csv` twice (2nd time: 6 "already imported", 2 income skipped). Account information (IBAN, name, balance) and the `Verwendungszweck` / `Referenz` columns must never appear in the database or the import answer; the only exception is the shop name of a PayPal payment ("PayPal: Zalando SE", Jacqueline decided, 2026-12-16).
