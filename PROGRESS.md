# SpendLens v2 – Progress

Claude's running notes for picking up where the last session left off.
Phase checkboxes and the time log stay in `PLAN.md`; this file holds what the plan doesn't.
Every entry says where it comes from: a file, a test, or "Jacqueline decided".

## Where we are
- **Current phase:** phase 5 (frontend). Design part done (Jacqueline's OK on 2026-12-11): 3 screens for desktop and phone plus 8 states in the "SpendLens screens" canvas, built from the SpendLens design system (both claude.ai artifacts). Next: build the screens in React on branch `phase-5-frontend`. Phase 4 is merged into `main`. Time used so far: 9.5 of 24 h, of which 2.5 h for the design; 4.5 h of phase 5 left for React (`PLAN.md` time log).
- **Open questions:** none right now (the German label question is gone: the interface stays English, see Decisions).

## Decisions
_Choices made along the way, and why. Newest at the bottom._

| Date | Decision | Why | Source |
|---|---|---|---|
| 2026-12-09 | Keep project notes in this file instead of a separate "second brain" folder | Project is small; the code and `PLAN.md` already hold most of the knowledge | Jacqueline decided |
| 2026-12-09 | Git is set up by Jacqueline manually; GitHub repo created empty (no README/.gitignore from GitHub) | Avoids "unrelated histories" conflict on first push; README comes in phase 6 | Jacqueline decided |
| 2026-12-09 | `.gitignore` ignores the SQLite database (`*.db`) and `.env` | Keeps real expense data and API keys out of git | `.gitignore` |
| 2026-12-09 | One git branch per phase (`phase-<n>-<topic>`), merged into `main` after Jacqueline's OK; `/git-helper` skill advises on branches and commits but never runs git changes itself | Jacqueline wants to run git commands manually while learning | Jacqueline decided, `.claude/skills/git-helper/SKILL.md` |
| 2026-12-09 | Commit messages follow Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`), optional second `-m` for the why | Easy-to-scan history, common in teams | Jacqueline decided, `.claude/skills/git-helper/SKILL.md` |
| 2026-12-09 | Every Claude reply ends with a 1–2 sentence summary in a quote block after a `---` line; set as a rule in `CLAUDE.md`, not a hook | Easier to follow long conversations; a hook can't write the summary itself | Jacqueline decided, `CLAUDE.md` |
| 2026-12-09 | Added `uvicorn` (not named in `PLAN.md`) to run FastAPI; library versions pinned in `backend/requirements.txt` | FastAPI needs a server to run; pinning keeps installs reproducible | Jacqueline approved the phase 1 plan, `backend/requirements.txt` |
| 2026-12-09 | Backend runs on port 8001 instead of the usual 8000 | Port 8000 is held by a Windows system process on this machine | Port check during phase 1, `frontend/src/App.tsx`, `CLAUDE.md` |
| 2026-12-09 | Run Python via `backend\.venv\Scripts\python.exe` instead of activating the venv | PowerShell often blocks the activation script; the direct path always works | `CLAUDE.md` Commands |
| 2026-12-09 | Added `httpx2` (test-only) for FastAPI's `TestClient`; replaced the first choice `httpx` | Lets tests call the API without starting a server; Starlette deprecated `httpx` and picks `httpx2` automatically | Jacqueline decided, `backend/requirements.txt` |
| 2026-12-09 | Starter categories created automatically: Groceries, Rent, Transport, Eating out, Leisure, Health, Other | API needs categories; a "create category" feature is outside `PLAN.md` | Jacqueline decided, `backend/app/db.py` |
| 2026-12-09 | Expense rules: `amount_cents` must be a whole number > 0 (no floats, no strings); date strictly `YYYY-MM-DD` and a real calendar day; description trimmed and non-empty; unknown category → 400 | Matches the money/date rules in `CLAUDE.md`; bad input never reaches the DB | `backend/app/models.py`, `backend/tests/test_expenses.py` |
| 2026-12-09 | Each request opens its own DB connection; tests use a temporary DB file per test | Simple and keeps tests away from real data | `backend/app/main.py`, `backend/tests/conftest.py` |
| 2026-12-09 | Short npm scripts in a root `package.json`: `npm run backend`, `npm run frontend`, `npm test`; no single "start both" command for now (would need an extra library) | Long commands were hard to remember | Jacqueline decided, `package.json` |
| 2026-12-09 | Commands are given for cmd (Command Prompt), not PowerShell | Jacqueline works in cmd; PowerShell-only commands like `Copy-Item` failed there | Jacqueline decided, `CLAUDE.md`, `.claude/skills/git-helper/SKILL.md` |
| 2026-12-11 | `PUT /budgets/{month}/{category}` takes the category **id**; body `{"limit_cents": <int>}`; unknown id → 404 | Matches `category_id` in the expense API; ids have no spaces or umlauts in the URL | Jacqueline decided |
| 2026-12-11 | The summary shows expenses without a category as a separate "Uncategorized" line (no budget, never over budget), only when there are any | Otherwise the monthly total would be lower than what was really spent | Jacqueline decided |
| 2026-12-11 | Budgets carry over: if a month has no budget for a category, the most recent earlier month's budget applies; setting a new one changes it from that month on | Most budgets stay the same; avoids re-entering them every month. No schema or API change, only the summary query | Jacqueline decided |
| 2026-12-11 | A category is over budget only when spent > limit (exactly the limit is OK) | "Over budget" means more than planned; whole cents mean no rounding fuzz | Jacqueline decided |
| 2026-12-11 | The summary always lists all categories, with 0 if nothing was spent | The phase 5 summary screen needs a budget input for every category | Jacqueline decided |
| 2026-12-11 | "Close to your limit" warning (e.g. at 90 %) added to `PLAN.md` as an idea for later, not part of phase 4 | Nice extra, but outside the agreed scope | Jacqueline decided |
| 2026-12-11 | Response shapes: `PUT /budgets` → `{month, category_id, limit_cents}`; `GET /summary/{month}` → `{month, total_cents, categories: [{category_id, name, spent_cents, limit_cents, over_budget}]}`, categories A–Z then "Uncategorized"; `limit_cents` is `null` without a budget; invalid month (not `YYYY-MM`) → 422; budget limit must be whole cents > 0 | Follows `PLAN.md` ("totals per category + over-budget flags") and the money rule in `CLAUDE.md` | `backend/tests/test_summary_budgets.py` |
| 2026-12-11 | Carry-over is done in SQL: per category, the budget with the newest month `<=` the requested month (`YYYY-MM` strings sort like dates); setting a budget twice for the same month updates it (`ON CONFLICT ... DO UPDATE`) | One query, no schema change; the table already allows only one budget per category and month | `backend/app/db.py` |
| 2026-12-09 | The CSV importer accepts German dates (`dd.mm.yyyy`) as well as ISO dates | Jacqueline lives in Germany; German bank exports use this format | Jacqueline decided |
| 2026-12-09 | Test CSVs in `backend/tests/fixtures/` are excluded from git line-ending conversion (`-text` in `.gitattributes`) | Tests need the exact bytes (CRLF, BOM, Windows-1252) | Jacqueline decided, `.gitattributes` |
| 2026-12-09 | PDF statement import added to `PLAN.md` as an "idea for later", outside the 24 h scope | Jacqueline's bank only gives PDFs, but PDF parsing is too big for the buffer and needs a new library | Jacqueline decided, `PLAN.md` |
| 2026-12-09 | CSV format is final: `date,amount,description,category` (columns found by name, category optional) | Jacqueline's bank only offers PDFs, so we define our own simple format | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | The importer accepts German amounts (`12,50`, `1.234,56`) as well as `12.50` | Jacqueline lives in Germany | Jacqueline decided |
| 2026-12-09 | Unclear US dates like `11/03/2026` are rejected with a clear error | Guessing wrong would silently put the expense in the wrong month | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Dates without a leading zero (`2026-11-3`, `3.11.2026`) are accepted and stored as `YYYY-MM-DD` | Meaning is clear; Excel sometimes drops the zero | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Negative amounts are rejected; the PDF→CSV conversion turns bank minus amounts into positive expenses and leaves out plus amounts (income) | SpendLens only tracks expenses; rejecting is a visible safety net if a bank-style file is imported by mistake | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | `€` and `EUR` in amounts are removed and accepted; other currencies (`$12`) are rejected | SpendLens only works in euros | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Unclear amounts like `3.999` (dot + exactly 3 digits, no comma) are rejected | Could mean 3.999 € or 3,999 € (German thousands dot) | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | The separator (`,` or `;`) is detected automatically from the header line | German Excel saves CSVs with `;` | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | A file without a header line is rejected with one file-level error | Columns are found by name; guessing the order could shift data silently | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Rows with more values than header columns are rejected (too few were already an error) | Usually an unquoted comma, e.g. `12,50`, which would shift the data silently | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Categories match case-insensitively and ignoring spaces; unknown categories are rejected with the list of allowed names; empty category stays allowed | Same rule as the manual API; empty rows can later be filled by the AI stretch goal | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Rows matching an expense that existed before the import (same date, amount, description) are skipped and reported in `errors`; repeats inside one file are imported | Protects against importing the same statement twice without losing real repeat purchases; keeps the `{imported, errors[]}` API from `PLAN.md` | Jacqueline decided, `backend/tests/fixtures/README.md` |
| 2026-12-09 | Importer interface: `parse_date` → ISO string, `parse_amount` → int cents, `parse_csv(bytes, categories)` → `(valid_rows, errors)` with row numbers; errors are strings starting `Row <n>:` (file-level problems use `Row 1:` or a plain message for an empty file); `POST /import` takes a form upload in the field `file` and always answers 200 with `{imported, errors[]}` | Pure functions are easy to test without a database; matches `PLAN.md` (`importer.py`: CSV → (valid_rows, errors)) | `backend/tests/test_importer.py`, `backend/tests/test_import_api.py` |
| 2026-12-09 | Added `python-multipart` (pinned in `backend/requirements.txt`) for the file upload | Gives a real "Choose file" button in `/docs`, so CSVs (incl. BOM and Windows-1252) can be tested by hand; standard FastAPI way | Jacqueline decided, `backend/requirements.txt` |
| 2026-12-11 | Frontend look: light "Swiss information design" (warm paper background, dark sidebar, big grotesk title, serif figures, hairlines instead of cards), recorded in the SpendLens design system artifact on claude.ai. No photo; a dark insight panel instead. Dark dashboard style dropped | Jacqueline liked her design 1 best; design 2 looked like a generic AI/fintech template | Jacqueline decided |
| 2026-12-11 | Design system follows `PLAN.md`: only the 3 screens' building blocks, no charts (out of scope), expenses only (no income/balance figures), real category names from `db.py` | The inspiration designs showed charts and income, which SpendLens doesn't have | Jacqueline decided (design 1 + "with the changes you proposed"), `PLAN.md` |
| 2026-12-11 | Interface language is German (du-form); code, API fields and CSV column names stay English. Dark mode and an English version added to `PLAN.md` as ideas for later | Jacqueline's designs and users are German; extras would cost time in the 24 h | Jacqueline decided |
| 2026-12-11 | Proposed (not yet decided): keep category names English in the database and show German labels in the frontend; translate or keep the importer's English error messages (`Row 7: invalid date …`) | Renaming categories in `db.py` would break the CSV test fixtures and importer matching | Open question for Jacqueline (resolved by the English decision below) |
| 2026-12-11 | The newer SpendLens **design system** is the design direction for phase 5; the earlier "SpendLens mockups" (IBM Plex, dark top bar) are dropped. Kept from them: editing a row directly in the table, and "Over budget: n categories" next to the total | The design system is more distinctive and fully specified (tokens, rules, components) | Jacqueline decided |
| 2026-12-11 | Interface language is **English** for now (replaces the German decision above); a German version is an idea for later in `PLAN.md` | Code, API, category names and importer messages are all English already | Jacqueline decided |
| 2026-12-11 | Design-system parts beyond `PLAN.md` (insight panel, "last import" time, "Remaining" figure) are left out of phase 5 and listed in `PLAN.md` as ideas for later | They need new backend work or new figures outside the 3 screens' spec | Jacqueline decided |
| 2026-12-11 | Import result shows rows skipped as "already imported" as a separate, neutral count, not as rejected rows | A skipped duplicate is protection working, not a failure | Jacqueline decided (Claude's recommendation) |
| 2026-12-11 | Working screens use a smaller page title than the design system's 72 px `display` style, so the table stays high on the screen | A huge title on a daily-use tool pushes the data down | Jacqueline decided (Claude's recommendation) |
| 2026-12-11 | Small screens (below 900 px): the sidebar is replaced by a slim dark top bar with a "Menu" button that opens a full-screen menu; page titles drop to 32 px, stat figures to 40 px, stats stack, wide tables scroll sideways | The desktop layout only wrapped: big type and a sidebar stacked on top looked broken on a phone | Jacqueline decided (her menu idea), "SpendLens screens" canvas |
| 2026-12-11 | Screen order is Summary (01, opens first), Expenses (02), Import (03); `PLAN.md` screen list updated | The summary is the overview you want to see first; importing is the occasional task | Jacqueline decided |
| 2026-12-11 | On phones the expense table becomes a stacked list (description + amount, then date + category, then Edit/Delete; editing shows the fields stacked); the budget table does the same (category + status, bar, then spent + budget field, total at the end) | A 5-column table doesn't fit a phone; sideways scrolling hides the amounts | Jacqueline decided, "SpendLens screens" canvas |
| 2026-12-11 | Design system updated to match: README (nav order Summary, Expenses, Import; phone layout rule), `Sidebar` default order and its README, `index.d.ts` | The design system is the reference for the React build, so it must agree with the screens | Jacqueline decided, SpendLens design system artifact |
| 2026-12-11 | The design system's page title (`display` token, `PageHeader` style, README) is 44 px / 48 px, 32 px below 900 px, instead of 72 px | Same size as on the screens, so the design system and the React build agree | Jacqueline decided, SpendLens design system artifact |
| 2026-12-11 | States (canvas row 2, approved by Jacqueline): empty month on the summary (budgets carry over, links to add/import); loading shows grey placeholder blocks plus a status line, no spinner or shimmer; no-expenses-yet text; form errors under each field, starting with what to fix; delete asks in the row ("Delete this expense?" Delete / Keep); server not reachable: red rule + message + Try again, form disabled; a whole file rejected shows the backend's file-level message | Covers every state the API can produce; frontend shows its own friendly form messages instead of the API's technical ones | Jacqueline decided, "SpendLens screens" canvas, messages from `importer.py` |
| 2026-12-11 | States also get the phone lists where they show a list (empty month, loading, form errors + delete); in React the table/list is one component per screen, so every state gets it automatically. Two more import states: uploading (status line + grey counts, button disabled) and "file has no rows" (`imported` 0 and no errors, shown neutral, not red) | Mockups only needed for the parts that look new on a phone (delete confirmation, field error in a budget block) | Jacqueline asked for the two states; list scope proposed by Claude |
| 2026-12-11 | New `Button` variant `danger-solid` (red fill, paper text, 44 px tall) in the design system: the only red fill, used to confirm a delete next to a secondary "Keep"; `danger` stays red text that starts a delete | Confirming a delete on a phone needs a big, unmistakable target | Jacqueline decided, SpendLens design system artifact |

## Gotchas
_Things that went wrong once and shouldn't again._

- Port 8000 is taken by Windows (process "System") on this machine: use 8001 for the backend. If the port ever changes, update `API_URL` in `frontend/src/App.tsx`, the commands in `CLAUDE.md` and `.claude/launch.json` too. (Source: port check in phase 1)

- Real bank data never goes in the project: a converted statement of Jacqueline's lives in her Downloads folder, outside the project. (Source: `CLAUDE.md` project notes rules)

- For the presentation (`PLAN.md`: "document which cases the AI got wrong"): the importer passed all 65 new tests on the first run because the edge cases were agreed and tested first. The one mistake was in a test: Claude's mental sum of the November file was wrong (167,714 instead of 154,714 cents), caught by letting Python add it up. Lesson: compute expected numbers, don't guess them. (Source: `backend/tests/test_import_api.py`)
- Don't upload test files through `/docs` while `npm run backend` is running: it writes into the real `backend/spendlens.db`. (Source: `backend/app/db.py` DB_PATH)

## Session log
_One line per session: what got done._

| Date | What happened |
|---|---|
| 2026-12-09 | Added `PROGRESS.md` and three working rules to `CLAUDE.md` |
| 2026-12-09 | Added `.gitignore` (git init done, nothing committed yet) |
| 2026-12-09 | First push to GitHub (branch renamed `master` → `main`); added `/git-helper` skill |
| 2026-12-09 | Phase 1: FastAPI backend with `GET /hello` + CORS, Vite React frontend shows the message; checked in browser incl. error when backend is down |
| 2026-12-09 | Phase 2: SQLite schema, starter categories, expense CRUD + `GET /categories`, 29 pytest tests passing |
| 2026-12-09 | Phase 3 prep: 20 made-up test CSVs in `backend/tests/fixtures/` (3 monthly statements + edge cases incl. BOM and Windows-1252 files) with a README of expected results |
| 2026-12-09 | Looked at one transaction from Jacqueline's bank PDF (screenshot); converted it to a CSV outside the project; added PDF import to `PLAN.md` as an idea for later |
| 2026-12-09 | Went through all 10 open importer edge cases with Jacqueline; added test rows for the new rules; conversion rule added to the PDF idea in `PLAN.md` |
| 2026-12-09 | Wrote the importer tests before the importer: unit tests for dates, amounts and parsing + API tests for every fixture file and duplicate handling; all new tests fail as expected, the 29 old ones pass |
| 2026-12-09 | Phase 3: added `python-multipart`, wrote `importer.py`, `db.expense_exists` and `POST /import`; 94 tests pass; checked the file button in `/docs` (no upload, real DB) |
| 2026-12-09 | Jacqueline tested the importer in `/docs` and gave her OK; phase 3 marked done in `PLAN.md` (2 h) |
| 2026-12-09 | Phase 3 merged into `main` and its branch deleted; new branch `phase-4-summary-budgets`; switched command instructions from PowerShell to cmd |
| 2026-12-11 | Decided the 5 open phase 4 design questions with Jacqueline; added the 90 % warning idea to `PLAN.md` |
| 2026-12-11 | Wrote the phase 4 tests before the code (budgets, summary totals, over-budget flags, carry-over); 30 of 31 fail as expected, the 94 old ones pass |
| 2026-12-11 | Phase 4 code: `reports.py`, `db.set_budget` / `budgets_for_month` / `spent_per_category`, two endpoints; 125 tests pass; checked `GET /summary/2026-11` and the 422 for `2026-13` in the running app (read-only, real DB untouched) |
| 2026-12-11 | Jacqueline tested phase 4 in `/docs` (with database backup) and gave her OK; phase 4 marked done in `PLAN.md` (1.5 h) |
| 2026-12-11 | Built the SpendLens design system (claude.ai artifact) for phase 5 mockups: tokens, brand book, 11 components; nothing in the code changed |
| 2026-12-11 | Design system switched to German texts; dark mode and English version added to `PLAN.md` ideas for later |
| 2026-12-11 | Chose the design system as the phase 5 direction (English UI); extras moved to `PLAN.md` ideas for later; built the 3 screens (Expenses, Import, Summary) in the "SpendLens screens" canvas on claude.ai with November test data computed by the real backend code in a throwaway database; nothing in the code changed |
| 2026-12-11 | Screens reordered (Summary first), stacked phone lists for expenses and budgets; design system README and sidebar order updated |
| 2026-12-11 | Designed 6 state screens (empty month, loading, no expenses, form errors + delete confirm, server not reachable, file rejected) with real backend messages |
| 2026-12-11 | Added phone lists to 3 state screens and designed 2 more import states (uploading, file has no rows) |
| 2026-12-11 | Phase 5 design done (Jacqueline's OK), 2.5 h logged in `PLAN.md` |
