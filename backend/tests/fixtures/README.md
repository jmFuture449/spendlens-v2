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

"Decide" = open question for phase 3: we agree the expected result before writing the test.

| File | What it tests | Expected |
|---|---|---|
| `empty_fields.csv` | Missing amount (row 3), date (row 4), description (row 5), description only spaces (row 6) | 2 imported, 4 errors |
| `date_formats.csv` | `2026-11-03`, `03.11.2026`, `11/03/2026`, `not a date`, `32.13.2026`, `2026-02-30`, `2026-11-3` | ISO and German date (`03.11.2026`) ok (Jacqueline decided); impossible/text dates rejected; **decide** US date (ambiguous), missing leading zero |
| `amounts.csv` | `12.50`, `"12,50"`, `"1.234,56"`, `-45.00`, `€12`, `abc`, `0.00`, `7`, `3.999` | `12.50`, `"12,50"`, `"1.234,56"` and `7` ok (German amounts: Jacqueline decided); `abc` and `0.00` rejected; **decide** `-45.00` (open question in `PROGRESS.md`), `€12`, `3.999` |
| `special_characters.csv` | Umlauts, comma inside quotes, escaped quotes `""`, emoji, `ß` | 5 imported, text stored unchanged |
| `utf8_bom.csv` | UTF-8 with BOM (Excel export) | 2 imported; first column still recognised as `date` |
| `latin1_windows1252.csv` | Windows-1252 encoding (older German banks) | 3 imported, umlauts correct (not `Ã¼`) |
| `semicolon_german.csv` | `;` delimiter + comma decimals + `dd.mm.yyyy` | **decide**: support German format or reject the file clearly |
| `missing_header.csv` | No header line | **decide**: clear file-level error, or assume standard column order |
| `extra_columns.csv` | Additional `note` and `balance` columns | 2 imported, extra columns ignored |
| `columns_reordered.csv` | Same columns, different order | 1 imported (columns found by name) |
| `wrong_column_count.csv` | Row with too few / too many values | 1 imported, **decide** whether "too many" is an error |
| `blank_lines.csv` | Empty lines, spaces-only line, `,,,` | 2 imported, blank lines skipped silently |
| `unknown_category.csv` | `Concerts` (not existing), `groceries` (lower case) | **decide**: error, or import as uncategorized; case-insensitive match? |
| `duplicates.csv` | Same row twice in one file | **decide**: import both or skip the second |
| `header_only.csv` | Header, no data | 0 imported, 0 errors, no crash |
| `empty.csv` | 0 bytes | 0 imported, clear error, no crash |
| `mixed_demo.csv` | Realistic mix for the Import screen | 12 imported, 3 rejected (rows 6, 8, 11) |

"Same file imported twice": import `statement_2026-11.csv` two times in one test.
