# SpendLens v2 – Project Plan

Expense and budget management app for the AI Engineering training final project.

**Time budget:** 24 hours of work over ~1.5 weeks.
**Guiding rule:** small, tested layers. Backend first, frontend second, extras only if time is left.

---

## Scope

### In scope
- Enter, edit, delete expenses
- CSV import with error handling for invalid rows (the core of the project)
- Monthly summary by category
- Monthly budgets per category with over-budget alerts
- SQLite storage
- Simple web interface (React + TypeScript)

### Stretch goal (only if phases 1–5 are done with time to spare)
- AI categorization of uncategorized expenses (~2 h, taken from the buffer). Now planned as phase 7, feature 2 (2026-12-15).

### Out of scope
User accounts, CLI, router library, chart libraries, UI component library, Docker, n8n workflow. (Charts drawn by hand in SVG and CSS are phase 9, Jacqueline decided 2026-12-18.)
**Note (2026-12-16, updated 2026-12-18):** Jacqueline's tutor asked for the project to be hosted (suggested: GitHub Actions), so deployment is now **phase 8** (see "Phase 8: hosting" below). The hosted version only ever holds made-up demo data and is protected by **one shared password** (no user accounts, no login page per person); real bank data never goes online (Jacqueline decided).

### Ideas for later (phase 7 picks from these; the rest stay outside the 24 h)
- **PDF statement import:** upload a bank statement PDF, turn its transaction table into rows, then hand them to the existing CSV importer logic. Needs a PDF library (e.g. `pdfplumber`); every bank's layout differs, so it's too big for the buffer. Things seen in Jacqueline's bank PDF: two dates per row (booking + value date), expenses as negative amounts with a decimal comma (`-13,05`), descriptions spread over several lines with card numbers and reference numbers.
  **Conversion rule (Jacqueline decided):** minus in the PDF = expense → store as a positive amount (`-13,05` → `13.05`); plus = income or refund → leave it out. The CSV importer itself rejects negative amounts as a safety net.
- **"Close to your limit" warning:** flag a category when spending reaches e.g. 90 % of its budget (in addition to the over-budget flag), shown e.g. in orange in the summary. Colour plan (Jacqueline decided, 2026-12-14): only two warning colours, orange/amber for "close" and red for "over"; bars that are fine stay black (no green), so colour only marks problems. The Status column keeps saying it in words, so colour is never the only signal.
- **Percentage in the Status column:** show how much of the budget is used next to what is left, e.g. "23,80 € left · 93 %" (and "Over by 28,30 € · 140 %"). Frontend only: works out from `spent_cents` and `limit_cents` in `GET /summary/{month}`.
- **Budget total in the total row:** under the Budget column of the summary table, the sum of all budgets. Catch: it only adds categories that have a budget, while the spent total also includes "Other" and "Uncategorized", so the two totals can't be compared directly and need a clear label (e.g. "Budgets total"). Frontend only. ("2 of 6 over" is left out there: it already is a big figure at the top.)
- **Sorting and filtering the expense list** (now phase 7, feature 3): e.g. sort by date, amount or category, and filter by category or month, since the list grows every month. Could start in the frontend; for long lists the backend may need filter parameters on `GET /expenses`. The summary table (8 rows) doesn't need it.
- **Budget edit mode** (now phase 7, feature 4): budgets shown as plain text in the summary table; an "Edit budgets" button in the table header turns them all into fields, and Save / Cancel replace that button (same pattern as editing an expense row). Needs: saving several budgets at once (one `PUT` each, with a message if one fails) and a warning when leaving the month or screen with unsaved changes. Budgets stay in the summary (not on a settings page), because you decide on a budget while looking at the spending (Jacqueline decided, 2026-12-14).
- **Settings page for categories:** a separate page for things set once and rarely changed, e.g. adding, renaming or removing categories (the 13 categories are fixed in the database today: the 7 starter ones plus Clothing, Insurance, Phone & internet, Savings & investments, Drugstore and Utilities, added 2026-12-16). Catches found 2026-12-16: starter categories are re-added by name on every start, colours are matched by name, and the AI needs a hint per category. Needs new backend endpoints for categories and a rule for what happens to expenses of a removed category (e.g. they become Uncategorized).
- **Month and year picker:** clicking the month name on the summary opens a picker to jump straight to a month and year; the ← → arrows stay for quick steps. Could also limit the range: today the arrows have no limit (the API accepts any year 0000–9999), so you can click into endless empty months. Nicer: mark or limit to months that have expenses, which needs a small backend addition (e.g. a list of months with data).
- **FinTS bank connection** (Jacqueline decided to note it, 2026-12-15): fetch transactions straight from the bank with FinTS (formerly HBCI), the German online banking standard that many banks support (ING too), instead of downloading CSV files. Too big and risky for the 24 h: the app would handle the banking PIN and TAN approvals, every FinTS program must be registered with the Deutsche Kreditwirtschaft (free, takes days to weeks), and it needs a new library (`python-fints`).
- **Tooltips for extra detail:** hovering (or keyboard-focusing) a key figure or bar shows more, e.g. "93 % of 350,00 € used". Only as an extra: labels stay on screen, because phones have no hover, and numbers without labels are hard to understand. Tooltips must also work with the keyboard and screen readers.
- **Dashboard page with charts** (now phase 9, see below): a 4th screen with visuals. Most useful first: spending per month over time (a trend the table can't show), then spending per category as horizontal bars (easier to compare than a pie chart with 8 slices). Needs data for several months (several `GET /summary` calls or a new backend function in `reports.py`). Fits together with the insight panel idea.
- **Dark mode:** a dark version of the interface, switchable or following the system setting. The design system's colours are named by role (`paper`, `ink`, `night` …), so this is mostly a second set of colour values plus a switch.
- **Local AI model (Ollama)** (noted 2026-12-16): run the AI categorization on a model on your own computer, so payee names never leave it. Free, but needs a 2–5 GB model and 4–6 GB free RAM, is slower without a graphics card, and can't run on free hosting. Jacqueline decided against it for now (too much work for a small task).
- **German version:** the interface is English for now, like the code, API and importer messages (Jacqueline decided, 2026-12-11). A German version needs all UI texts in one place (e.g. one file of texts per language), German category labels and a language switch; the database keeps the English category names.
- **Insight panel:** the design system's dark `InsightCard` with one fact and one tip, e.g. "Your expenses rose by 3,7 % compared with October." Needs a month-to-month comparison, which the backend doesn't offer yet (new function in `reports.py`, or two `/summary` calls).
- **"Last import" time:** the sidebar footer "Last import · 11.12.2026, 14:32". Needs the import time stored somewhere; the database has no such field yet.
- **"Remaining" figure** (now phase 9, "Budget left"): total budget minus total spent for the month, as a big figure on the summary screen. Can be worked out from `GET /summary/{month}`, but it's a new figure outside the 3 screens' spec.

---

## Tech stack

| Part | Choice | Why |
|---|---|---|
| Backend | Python + FastAPI | Little code per endpoint; built-in test page at `/docs` |
| Database | SQLite (built-in `sqlite3`) | Nothing to install |
| Frontend | React + TypeScript via Vite | Standard setup, minimal configuration |
| Styling | Plain CSS | No time for a UI library |
| Tests | pytest (backend) + Playwright (browser tests of the 3 screens) | CSV edge cases live in the backend; Playwright checks the main flows end to end (added in phase 6, Jacqueline decided) |

---

## Folder structure

```
spendlens-v2/
  PLAN.md
  backend/
    app/
      main.py         # FastAPI app + routes (no business logic)
      db.py           # connection, schema, queries
      models.py       # data classes + validation
      importer.py     # CSV parsing -> (valid_rows, errors)
      reports.py      # monthly summary, budget alerts
      categorizer.py  # (stretch) AI categorization
      demo.py         # (phase 8) demo mode: fills a separate database with made-up data
      auth.py         # (phase 8) the shared password check for the hosted version
    tests/
      fixtures/       # sample CSVs, including broken ones
  frontend/           # Vite React + TypeScript app
  .github/workflows/  # (phase 8) GitHub Actions: tests, frontend to GitHub Pages
```

---

## Data model

```
categories:  id, name (unique)
expenses:    id, date, amount_cents, description, category_id (nullable),
             source ('manual' | 'csv'), created_at
budgets:     id, category_id, month ('YYYY-MM'), limit_cents
```

- Store money as **integer cents**, never floats.
- Store dates as ISO `YYYY-MM-DD`.

---

## API

```
GET/POST        /expenses
PUT/DELETE      /expenses/{id}
POST            /import                       (CSV upload -> {imported, errors[], categorized, uncategorized, ai_status})
GET             /summary/{month}              (totals per category + over-budget flags)
GET             /dashboard/{month}            (key figures, day-by-day totals, categories, last 6 months, insight)
PUT             /budgets/{month}/{category_id}   (e.g. /budgets/2026-11/1)
GET             /categories
```

The budget path takes the category's id, not its name (Jacqueline decided, 2026-12-11; see `PROGRESS.md`).

When the server has a password set (`SPENDLENS_PASSWORD`, hosted version only), every route needs the header `Authorization: Bearer <password>`; without it, or with a wrong one, the answer is **401**. Without the setting (on the laptop) nothing changes (phase 8, Jacqueline decided 2026-12-18).

---

## Phases and time budget

| # | Phase | Hours | Done when… | Status |
|---|---|---|---|---|
| 1 | Setup: both apps running, frontend can call backend (CORS) | 2 | React shows "hello" from a FastAPI endpoint | ☑ |
| 2 | Backend: DB schema + expense CRUD API + tests | 4 | Add / edit / delete work in `/docs`, tests pass | ☑ |
| 3 | Backend: CSV import + edge-case tests | 5 | Broken CSVs import valid rows and return row-level errors | ☑ |
| 4 | Backend: monthly summary + budgets + alerts | 2 | `GET /summary/2026-11` returns totals and over-budget flags | ☑ |
| 5 | Frontend: 3 screens | 7 | Everything can be demoed in the browser | ☑ |
| 6 | Buffer, README, presentation prep; Playwright browser tests (~1.5 h, added 2026-12-14) | 4 | `npm run e2e` passes; README explains setup and use | ☑ |
| 7 | Extra features (added 2026-12-15, chosen later from "Ideas for later" or the stretch goal) | ≤ 7.5 | The chosen features work in the browser, have tests, `npm test` and `npm run e2e` pass, README updated | ☑ |
| 8 | Hosting: demo mode, shared password, Render + GitHub Pages, GitHub Actions (added 2026-12-16) | ≤ 4.5 | See "Phase 8: hosting" below | ☑ |
| 9 | Dashboard: first screen with key figures and SVG charts (added 2026-12-18) | ~2 | See "Phase 9: dashboard" below | ☑ |
|   | **Total** | **24** | Phases 7 and 8 only use time saved in phases 1–6 | |

**Finish and test the backend (phases 2–4) before writing any React.**

### Phase 7: extra features
Added 2026-12-15 (Jacqueline decided). Phases 1–5 took 12.5 of the planned 20 h, so phase 7 uses that saved time, not extra hours: **24 h stays the limit**. Its budget is whatever phase 6 leaves over, at most 7.5 h (24 − 12.5 used − 4 for phase 6). If phase 6 needs more time, phase 7 gets less.

- **Runs alongside phase 6** on its own branch `phase-7-extras`, made from `phase-6-readme`, while phase 6 waits for answers from Jacqueline's tutor. Phase 6 still gets finished and merged into `main` first.
- **Chosen features:** picked from "Ideas for later" (or the AI categorization stretch goal). Each one is added to this list when chosen, with its own "done when".
  1. **ING CSV import** (Jacqueline decided, 2026-12-15): import the CSV that ING online banking exports (Umsatzanzeige → "Exportieren"), so real statements can be used without editing them by hand. ING's export has **two header variants** (Jacqueline found, 2026-12-15), depending on the checkbox that leaves out the account balance; both must work:
     - with balance: `Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Referenz;Saldo;Währung;Betrag;Währung` (`Währung` twice: the balance's currency and the amount's currency)
     - without balance: `Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Referenz;Betrag;Währung`
     - Above the header: lines of account information: creation date, IBAN, account name, bank, customer names, period, balance, sort order, a note (13 lines in the export with balance). The file is Windows-1252 encoded and uses `;`. SpendLens then supports **two CSV formats**: its own (`date,amount,description,category`, positive amounts) and the ING export. Decided (Jacqueline, 2026-12-15):
     - **Automatic recognition:** the same upload on the Import screen finds the ING header by itself; no extra button. A line counts as the ING header when it has the columns `Buchung`, `Auftraggeber/Empfänger` and `Betrag`, so both variants (and the varying number of info lines above) work. Lines above the header are skipped and never stored.
     - **Columns used:** date from `Buchung`, description from `Auftraggeber/Empfänger` only (payee: short and less personal), amount from `Betrag`, currency from the `Währung` right after `Betrag`. The other columns (including the running balance `Saldo`) are ignored. No category column, so ING rows arrive as "Uncategorized".
     - **Amounts:** in ING files a minus amount is an expense and is stored as a positive amount (`-13,05` → 1305 cents). Our own format keeps positive amounts for expenses (negative still rejected there).
     - **Empty payee** (e.g. bank fees): the description becomes the `Buchungstext` instead (e.g. "Entgelt"), so the row isn't lost.
     - **`0,00` amount:** a row error, the same as in our own format.
     - **Row numbers** in messages count the real file lines, so the first row after the header is e.g. "Row 15" and can be found in Excel or an editor.
     - **No quotes:** ING writes every value as plain text, without quotation marks. So a `;` typed inside a text (almost always the long `Verwendungszweck`) gives a row too many values. Such rows are **read from both ends**: `Buchung` … `Buchungstext` from the left, `Betrag` and its `Währung` from the right, so they still import. Limit: a `;` inside the payee name would give a wrong description (never a wrong amount).
     - **Importing the same file twice:** already handled by the existing duplicate check (same date, amount and description → "skipped, already imported").
     - **Documentation:** the README and the Import screen both say which two formats work.
     - **Plus amounts** (income, refunds) in ING files are skipped and shown as a neutral count, like "already imported", not as errors: SpendLens only tracks expenses.
     - Test files use made-up names and IBANs only.
     *Done when:* an ING export imports without editing, account information is not stored, our own format still imports as before, the edge-case tests pass, README and Import screen name both formats. **Status:** built 2026-12-15, all of this met; checked by Jacqueline with her real October export (46 imported, 3 income skipped, second import skipped everything).
  2. **AI categorization** (Jacqueline decided, 2026-12-15; the training's "advanced feature" option "automatic categorization of new expenses using an AI API"): uncategorized expenses get a category from the existing list, suggested by an AI API. Rules in "Stretch: AI categorization" below. Sends the payee and amount, never the full ING purpose text. Runs **automatically on import** (Jacqueline decided, 2026-12-15). Decided 2026-12-16 (Jacqueline):
     - **Must be free:** no paid tokens, no local model. So: **Google's Gemini API, free tier**, model `gemini-3.5-flash-lite` (free and "Stable", Google's fastest; `gemini-3.8-flash` was tried first but was overloaded for free users, 2026-12-16), through the Interactions API with `store: false`. In the EEA (Germany) Google's terms apply the paid-tier data rules to the free tier too, so the data isn't used to improve Google's products.
     - **No new library:** the backend calls the API with Python's built-in `urllib`.
     - **The key never enters the project:** Jacqueline creates it in Google AI Studio and stores it as a Windows user environment variable `GEMINI_API_KEY` (`setx`). Not in `.env`, not in git. The tests and browser tests remove it, so they never call the API.
     - **Remember earlier choices first:** a new expense whose payee (capitals ignored) already has a categorized expense gets the category of the most recent one, without asking the AI. Corrections made by hand therefore win next time.
     - **One request per import** for the rest: each payee once, with one amount, numbered. The answer must be a category from the list or `unsure`; `unsure`, unknown categories or numbers are ignored. A broken answer, an error or a 20 s timeout leaves the rows Uncategorized.
     - Only rows of the current import that came **without** a category are touched; rows with a category from the file stay as they are. Expenses imported before are not re-sorted.
     - **After the first real run (Jacqueline decided, 2026-12-16):** too much landed in "Other" and PayPal said nothing about the purchase. So:
       - **Payment services** (PayPal, Amazon, Klarna, whole words) are never reused from earlier choices and never sent to the AI: they stay Uncategorized for Jacqueline to decide.
       - **PayPal shop name:** ING writes the shop in the purpose text ("…, Ihr Einkauf bei Zalando SE"); the importer reads it out and the description becomes `PayPal: Zalando SE`, which is categorized like any payee. Only the shop name is kept. PayPal rows imported before (plain PayPal payee, same date and amount) still count as already imported.
       - **Four new categories:** Clothing, Insurance, Phone & internet, Savings & investments (11 in total). An existing database gets them on the next start.
       - Clearer hints for the AI (e.g. Rent includes electricity, gas, water and the broadcasting fee).
       - **Second round (Jacqueline decided, 2026-12-16):** a fifth new category **Drugstore** (drugstores, cosmetics, perfume, skin care, toiletries; no longer part of Groceries), so 12 in total. **Amazon defaults to Leisure**: the bank file never says what was bought, and in Jacqueline's household it's mostly leisure or hobby shopping. A fixed rule, not the AI; corrections are not copied to other Amazon payments. PayPal without a shop and Klarna stay Uncategorized.
       - **Colours** for the five new categories (Jacqueline chose them from a mock, 2026-12-16): Clothing `#b0656f`, Drugstore `#8f7bb0`, Insurance `#3c766d`, Phone & internet `#4a5590`, Savings & investments `#6c4a33`. Each has at least 3:1 contrast on the paper background and stays away from the warning colours.
     - **Import screen:** one line under the counts, e.g. "Categories set automatically for 40 of 46 new expenses; 6 stay Uncategorized", or a grey line when there's no key or the AI couldn't be reached.
     *Done when:* imported uncategorized expenses get a category from the list, manual correction still works, without an API key or on an API error they stay "Uncategorized", tests pass with the API mocked. **Status:** built 2026-12-16, all of this met; checked by Jacqueline with her real October and November data (Jacqueline: done for now).
  3. **Sorting and filtering the expense list** (Jacqueline decided, 2026-12-16; from "Ideas for later"): with real data (109 expenses in two months) the list is hard to check.
     - **Filters:** month (all, one month or a whole year, chosen in a month and year picker that the Summary uses too; Jacqueline decided 2026-12-16 instead of a dropdown), category (all, one, or Uncategorized) and a search field for part of the description (capitals ignored). They work together.
     - **Sorting:** click the column headers Date, Description, Category, Amount; clicking again reverses. Default: newest date first, as today. On phones, where the list has no headers, a small "Sort by" menu instead.
     - **Totals of the filtered list:** e.g. "17 of 109 expenses · 412,30 €".
     - **Frontend only:** the list is small enough to filter and sort in the browser; `GET /expenses` stays as it is.
     - **Added after Jacqueline's check (2026-12-16):** the month and year picker also on the Summary (the month name opens it; ← → stay); the Summary opens on the newest month with expenses and remembers the chosen month while the app is open (Jacqueline decided).
     *Done when:* the three filters and the sorting work on desktop and phone, the totals line matches the filtered rows, adding, editing and deleting still work with a filter on, tests pass (`npm test`, `npm run e2e` with a new browser test), README updated. **Status:** built 2026-12-16, all of this met (`npm run e2e`: 11 passed); checked by Jacqueline with her real data (2026-12-16).
  4. **Budget edit mode** (Jacqueline decided, 2026-12-16; from "Ideas for later"): budgets are plain text in the Summary table; "Edit budgets" turns them all into fields, "Save budgets" / "Cancel" replace that button (like editing an expense row). Budgets stay on the Summary (decided 2026-12-14).
     - **Saving:** all amounts are checked first; if one is wrong, nothing is saved and the field says what to fix. Then one `PUT /budgets/{month}/{category_id}` per changed budget; if one fails, edit mode stays open with a message, the others are saved. No backend change.
     - **Keys:** Enter saves, Escape cancels.
     - **Unsaved changes:** leaving the month (← →, picker) or the screen asks first; a reload too (the browser's own question).
     - **Not included:** removing a budget (still refused once one exists, as before).
     *Done when:* edit, save and cancel work on desktop and phone, a wrong amount blocks saving with a message, leaving with unsaved changes asks first, tests pass (`npm run e2e` with the budget test rewritten), README updated. **Status:** built 2026-12-16, all of this met (`npm run e2e`: 12 passed); waiting for Jacqueline's check.

### Phase 8: hosting
Added 2026-12-16, planned 2026-12-18 (Jacqueline decided). The tutor asked for a hosted version (suggested: GitHub Actions). Budget: the **4.5 h** left of the 24 h. Built on branch `phase-8-hosting` (merged into `main` and deleted 2026-12-18).

- **Demo data only, never real data.** The same code runs in two places. With the setting `SPENDLENS_DEMO=1` (only on the server), the backend uses a separate database file and fills it with the made-up statements for October to December 2026 (`backend/tests/fixtures/statement_2026-*.csv`) and the six sample budgets every time it starts. Jacqueline's `backend/spendlens.db` stays on her laptop (`*.db` is in `.gitignore`, so it never reaches GitHub or the server). The demo filling never calls the AI.
- **Where it runs:**
  - **Backend** on Render's free plan (built from the GitHub repo). It sleeps after a while without visitors and wipes its disk on restart, so every restart gives a fresh demo.
  - **Frontend** on GitHub Pages, built and published by a **GitHub Actions** workflow on every push to `main`.
  - **Tests:** a second GitHub Actions workflow runs `pytest` and the frontend build (type check) on every push.
- **One shared password, no user accounts** (changes "Login / user accounts" in Out of scope; Jacqueline decided 2026-12-18). Its job is to protect Jacqueline's **Gemini free quota**, since the AI categorization also runs online, and to keep strangers from changing the demo. The password is a setting on Render (`SPENDLENS_PASSWORD`), never in the code. If it is set, every API call needs it (header `Authorization: Bearer <password>`), otherwise the answer is 401. Without it (on the laptop) nothing changes. The frontend asks for it once and keeps it until the browser tab is closed (`sessionStorage`).
- **"Waking up" message**, hosted version only: if the server doesn't answer within a few seconds, the app says it is waking up and keeps trying for about a minute. Locally the existing "backend isn't running" message stays as it is.
- **Done when:** the hosted frontend opens, asks for the password, shows the demo data and can import a CSV with AI categorization; a wrong or missing password gets 401; the backend never touches the real database; `npm test` and `npm run e2e` pass locally and the test workflow is green on GitHub; README explains the setup. **Status:** done 2026-12-18 (Jacqueline's OK): live at `https://jmfuture449.github.io/spendlens-v2/` with the backend on Render; Jacqueline checked password, demo data and import online; `npm test` 213 passed, `npm run e2e` 12 passed, both GitHub Actions workflows green.

### Phase 9: dashboard
Added 2026-12-18 (Jacqueline decided). A new first screen with key figures and charts, from the "Dashboard page with charts" and "Remaining figure" ideas. Budget: about **2 h** (Jacqueline's estimate of the time left). Branch `phase-9-dashboard`. Mockup first, then build.

- **Design:** approved by Jacqueline from mockup version 3 (2026-12-18), after two earlier versions were dropped. Uses the whole screen width (the other screens stop at 1200 px).
- **Position:** first screen in the menu (01 Dashboard, 02 Summary, 03 Expenses, 04 Import); the app opens on it.
- **Month:** the newest month with expenses, no month picker (a month is usually still running when you look). "So far" means up to the day of the newest expense in that month.
- **Key figures (3):**
  1. **Spent so far**, with "until 9 Dec · 8 expenses".
  2. **Day-to-day spending:** spent so far minus the **fixed costs** (categories Rent, Utilities, Insurance, Phone & internet, Savings & investments; Jacqueline decided).
  3. **Budget left:** the budgets of all categories that have one, minus what was spent in those categories ("of 1.560,00 € in 6 budgeted categories").
  - Left out: "Biggest category" (almost always Rent, Jacqueline decided), a % change in the key figures (a running month against a full month misleads; the insight compares the same days instead), and income and balance (SpendLens only stores expenses).
- **Charts, drawn with plain SVG and CSS, no chart library** (Jacqueline decided), in the design system's style. They are drawn for the width they really have (redrawn when it changes), so text keeps its size on every screen and nothing scrolls sideways; narrow charts show fewer axis labels.
  1. **This month vs last month** (the big chart): both months added up day by day as smooth lines, this month thick with a dot and label at its newest day, last month thin and grey with its label at its end, the budgets total as a dashed red line.
  2. **Where it goes:** a ring with this month's categories (the 5 biggest, the rest as "All others"), the total in the middle, and a list with amounts and a text arrow per category compared with the same days of last month: ↑ in red (more, with %), ↓ in green (less, with %), → in grey (the same), "↑ new" when there was nothing.
  3. **Last 6 months:** bars per month up to this month; this month striped ("so far"), months without expenses as a short line.
- **Insight panel** (the design system's dark panel): one sentence by fixed rules, no AI: compares this month so far with the **same days of last month** ("About the same as November so far." within ±5 %, otherwise "… € more/less than November so far."), both figures, and the category with the biggest change in euros.
- **Screen sizes:** desktop: chart and insight side by side, ring and 6 months side by side. Below 1280 px: chart and insight full width, one under the other; the bottom row stacks. Below 900 px (phones): one column.
- **Backend:** one new route `GET /dashboard/{month}`; the calculations live in `reports.py`, with pytest tests first.
- **Left out:** month picker on the dashboard, top payees.
- **Done when:** the dashboard opens first and shows the 3 figures, the 3 charts and the insight panel on desktop, tablet and phone without sideways scrolling; tests pass (`npm test` with new tests, `npm run e2e` with the tests updated for the new first screen); README updated; live on GitHub Pages after the merge.

---

## Frontend screens (simple tabs, no routing)

1. **Dashboard** – the newest month at a glance: 3 key figures, this month vs last month day by day, an insight sentence, where the money goes, last 6 months (phase 9, opens first since 2026-12-18)
2. **Monthly summary** – month picker (← → step one month; the month name opens a month and year picker; opens on the newest month with expenses and keeps the chosen month while the app is open), totals per category, budgets per category ("Edit budgets" turns them into fields, Save / Cancel), over-budget in red (opened first until phase 9)
3. **Expenses** – table with edit/delete + "add expense" form; filters (month or year, category, search) and sortable columns
4. **Import** – file upload -> "12 imported, 3 rejected" + list of rejected rows with reasons

Order changed on 2026-12-11 (Jacqueline decided): summary first, then expenses, then import. Since phase 9 (2026-12-18, Jacqueline decided) the dashboard comes first.

---

## CSV import – edge-case test plan

Write these broken test CSVs **before** asking the AI to write the importer, then check whether its code handles them. The importer must **never crash on one bad row**: import the valid rows and report errors like `Row 7: invalid date '32.13.2026'`.

- **Empty fields:** missing amount, date or description
- **Date formats:** `2026-11-03`, `03.11.2026`, `11/03/2026` (ambiguous!), `not a date`
- **Amounts:** `12,50` (German decimal comma), `1.234,56`, `-45.00`, `€12`, empty, `abc`
- **Special characters:** umlauts (`Bäckerei Müller`), commas inside quoted fields, emoji
- **Encodings:** UTF-8 with BOM (Excel exports), Latin-1 / Windows-1252 (German banks)
- **Delimiters:** `;` vs `,`
- **Structure:** missing header, extra columns, blank lines, empty file, duplicate rows (same file imported twice)

Document which cases the AI-generated code got wrong at first. That makes good material for the presentation.

---

## Stretch: AI categorization

Now built as phase 7, feature 2 (see above for the decisions of 2026-12-16).

- Send description + amount; ask for **one category from the existing list** (structured output, so it can't invent categories).
- Manual correction always possible.
- No API key or API failure -> leave the expense uncategorized, don't crash.
- Mock the API in tests (no network, no cost).

---

## Working rules

- Give the AI **one phase at a time**, with the "done when" from the table.
- After each phase: run it yourself, then **commit to git**.
- Ask the AI to explain any code you don't understand. You'll need to present it.
- Track hours. If a phase runs more than 50% over, **cut scope** instead of pushing through.

## Time log

| Date | Phase | Hours | Notes |
|---|---|---|---|
| 2026-12-09 | 1 – Setup | 1.5 | Under budget (2 h). Backend on port 8001 because Windows uses 8000. |
| 2026-12-09 | 2 – Expense CRUD | 2 | Under budget (4 h). Switched test library httpx → httpx2; added short npm scripts. |
| 2026-12-09 | 3 – CSV import | 2 | Under budget (5 h). Agreed all edge cases before writing tests; importer passed all tests on the first run. Added `python-multipart`. |
| 2026-12-11 | 4 – Summary + budgets | 1.5 | Under budget (2 h). Decided 5 design questions first (category id, Uncategorized line, carry-over, over = more than limit, all categories shown); passed all tests on the first run. |
| 2026-12-11 | 5 – Frontend (design) | 2.5 | Design part of phase 5: SpendLens design system, 3 screens for desktop and phone, 8 states, in Claude Design. 4.5 h of the phase budget (7 h) left for building the React screens. |
| 2026-12-14 | 5 – Frontend (React build) | 3 | Phase 5 total 5.5 h, under budget (7 h). 3 screens with all states, built from the design system, tested in the browser on a throwaway database; Jacqueline's design check led to small fixes (figure sizes and weight, budget cents, import outcome heading, offline check on Import) and a list of ideas for later. |
| 2026-12-15/16 | 7 – Extra features | 2 | ING CSV import (both export variants, income skipped, checked with a real export) and AI categorization (Gemini free tier, earlier choices first, tests with a fake API). Of at most 7.5 h. Phase 6 hours not logged yet. |
| 2026-12-16 | 7 – Extra features | 1.5 | AI categorization, second part: real test (model switch to `gemini-3.5-flash-lite`), payment services stay Uncategorized, PayPal shop names, 5 new categories (incl. Drugstore) with colours in app and design system, Amazon default Leisure, one-time re-sorts of the real database. Phase 7 so far 3.5 of at most 7.5 h. |
| 2026-12-16 | 7 – Extra features | 1.5 | Sorting and filtering the expense list (month, category, search, sortable headings, totals line), month and year picker on Summary and Expenses (also in the design system), Summary opens on the newest month with expenses and remembers the chosen month; dropdown and filter-layout fixes after Jacqueline's check. Phase 7 so far 5 of at most 7.5 h. |
| 2026-12-16 | 7 – Extra features | 1.5 | Budget edit mode (Edit / Save / Cancel, asks before leaving with unsaved changes), new category Utilities taken out of Rent (colour copper after slate looked too close to Transport, also in the design system, 5 real rows moved), consistency-check fixes. Phase 7 total 6.5 of 7.5 h (Jacqueline decided the hours). |
| 2026-12-16 | 6 – Buffer, README, presentation prep | 0.5 | Logged after phase 7 (Jacqueline decided the hours): Playwright tests, README, consistency-check skill. Presentation prep = a short demo order in the README, since the tutor only wants to see the app and how it was built. Total so far: 19.5 of 24 h. |
| 2026-12-18 | 8 – Hosting | 1.5 | Demo mode, shared password, "Waking up" screen, GitHub Actions (tests, GitHub Pages), backend on Render (Jacqueline set it up). Jacqueline decided the hours. Total so far: 21 of 24 h. |
| 2026-12-18 | 9 – Dashboard | 1.5 | Three mockups (version 3 approved, then tablet, phone and sideways-scrolling fixes), `GET /dashboard/{month}` test-first, dashboard screen with hand-drawn SVG charts as the new first screen, browser tests. Under budget (~2 h). Jacqueline decided the hours. Total: 22.5 of 24 h. |
