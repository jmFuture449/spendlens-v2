# SpendLens

A small expense and budget tracker that runs on your own computer. Import your bank statement as a CSV file, set a monthly budget per category, and see at a glance where your money went and which budgets you went over.

Built as the final project of an AI Engineering training, with AI-assisted development (Claude Code), in a 24-hour time budget.

## What it does

SpendLens has four screens:

1. **Dashboard** (opens first): your newest month at a glance. Three key figures: spent so far, day-to-day spending (without the fixed costs Rent, Utilities, Insurance, Phone & internet, Savings & investments) and budget left. A chart compares this month with last month day by day, a dark box says in one sentence how this month compares with the **same days** of last month and which category changed most, a ring shows where the money goes (with arrows: more, less or the same as last month) and bars show the last 6 months. All charts are drawn by hand with SVG, no chart library, and stay readable on a phone.
2. **Summary:** pick a month (← and → step one month; click the month name to jump to any month and year; it opens on the newest month with expenses and keeps your choice while the app is open) and see the total spent, how many budgets you went over, and spending without a category. For each category: what you spent, your budget and how much is left or over. **Edit budgets** turns all budgets into fields; **Save budgets** saves them (Enter works too), **Cancel** or Escape throws the changes away. Leaving the month or screen with unsaved changes asks first.
3. **Expenses:** add, edit and delete expenses. Mistakes (a date that doesn't exist, a missing description, a negative amount) are explained next to the field. Filter the list by month (or a whole year, or all months), by category (or "Uncategorized", to find what still needs a category) and by part of the description; click a column heading to sort by it, again to reverse (on a phone: the "Sort by" menu). The line above the list says what you see, e.g. "4 of 15 expenses · 321,10 € · amount, highest first". Filters stay while the app is open and reset when you reload the page.
4. **Import:** drop in a CSV file, in SpendLens's own format or an ING bank export as it is. Good rows are imported; broken rows are listed with the row number and what's wrong, so one bad line never stops the whole file. Rows imported before are skipped, so importing the same file twice doesn't double your expenses.

Your data stays on your computer, in a single SQLite file (`backend/spendlens.db`). There are no accounts and nothing is sent anywhere.

## What you need

- **Windows** (the short `npm run` commands use Windows paths)
- **Python** 3.12 or newer: [python.org](https://www.python.org/downloads/)
- **Node.js** (built with version 26): [nodejs.org](https://nodejs.org/)
- **git** to download the project

## Setup (once)

Run these in Command Prompt (cmd). First download the project and go into its folder:

```cmd
git clone https://github.com/jmFuture449/spendlens-v2.git
```

```cmd
cd spendlens-v2
```

Create the Python environment for the backend and install its libraries:

```cmd
python -m venv backend\.venv
```

```cmd
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Install the frontend libraries:

```cmd
npm install --prefix frontend
```

## Start the app

SpendLens has two parts that run at the same time, each in its own cmd window, both started from the project folder.

**Window 1: the backend** (stores and calculates the data):

```cmd
npm run backend
```

**Window 2: the frontend** (the screens you click):

```cmd
npm run frontend
```

Then open **http://localhost:5173** in your browser. To stop either part, press `Ctrl + C` in its window.

The backend runs on port 8001. Its built-in test page, where you can try every API call by hand, is at http://localhost:8001/docs.

## Try it out

The app starts empty. To see it with data, import a made-up bank statement:

1. Open **Import** and choose `backend\tests\fixtures\statement_2026-11.csv` (15 expenses from November 2026).
2. Open **Dashboard**: it shows **November 2026**, the newest month with expenses. Import `statement_2026-10.csv` too and the dashboard compares November with October.
3. Open **Summary**: it also opens on November 2026.
4. Click **Edit budgets**, type a budget for a few categories, for example 350 for Groceries and 80 for Eating out, click **Save budgets** and see which ones go over.
5. Open **Expenses**, type `frisch` into Search and click **Amount** to see the four Supermarkt Frisch receipts, highest first.

To see how the importer handles mistakes, import `mixed_demo.csv` from the same folder: 12 rows are imported and 3 broken rows are listed with the reason.

All files in `backend/tests/fixtures` are made up: no real names, accounts or IBANs.

### Demo order (for showing the project)

1. **The app:** the steps above, then the made-up ING export `ing_with_balance.csv` from the same folder (with a `GEMINI_API_KEY`, the new expenses get categories automatically), and the month picker and filters.
2. **How it was built:** [PLAN.md](PLAN.md) (scope, phases, time log), [PROGRESS.md](PROGRESS.md) (decisions with their source, session log), [CLAUDE.md](CLAUDE.md) (rules for the AI assistant) and the two project skills in `.claude/skills` (`consistency-check`, `git-helper`).
3. **Tests:** `npm test` (231 backend tests, the CSV edge cases written before the importer) and `npm run e2e-watch` (15 browser tests clicking through the app).

## The CSV formats

SpendLens reads two formats and tells them apart by itself: its own simple format, and the CSV that ING online banking exports.

### SpendLens format

The first line names the columns:

```
date,amount,description,category
2026-11-03,12.50,Supermarkt Frisch,Groceries
```

- **date:** `2026-11-03` or the German `03.11.2026`. Unclear dates like `11/03/2026` are refused.
- **amount:** in euros, positive, with a dot (`12.50`) or the German comma (`12,50`, `1.234,56`). In a comma-separated file, put comma amounts in quotes: `"12,50"`.
- **description:** any text.
- **category** (optional): one of Groceries, Rent, Transport, Eating out, Leisure, Health, Clothing, Drugstore, Insurance, Phone & internet, Savings & investments, Other. Leave it empty for "uncategorized".

The importer also understands `;` as separator, files saved by Excel (UTF-8 with BOM) and older German bank exports (Windows-1252), and it ignores extra columns. The full list of tested cases is in [backend/tests/fixtures/README.md](backend/tests/fixtures/README.md).

### ING bank export

In ING online banking, open the account's transactions (Umsatzanzeige), pick the period and click **Exportieren** at the bottom. Upload the file as it is, without editing it.

- The account information at the top of the file (IBAN, names, balance) is skipped and never saved.
- From each row SpendLens keeps only the date (`Buchung`), the payee (`Auftraggeber/Empfänger`, or `Buchungstext` if there is no payee) and the amount (`Betrag`). The purpose text and reference are ignored, with one exception: for PayPal payments the shop is taken from the purpose text ("…, Ihr Einkauf bei Zalando SE"), and the description becomes `PayPal: Zalando SE`.
- Minus amounts are expenses and are saved as positive amounts. Income and refunds (no minus) are skipped and listed separately, not as errors.
- The file has no categories: SpendLens sorts the rows automatically (see below), the rest stay "Uncategorized".
- Both export variants work, with or without the balance column. **Tip:** tick the option to leave out the balance when exporting: less personal data in the file, same result.
- Error messages count real file lines, so "Row 15" is line 15 in a text editor.

## Automatic categories (AI)

New expenses that arrive without a category are sorted automatically during the import:

1. **Earlier choices first:** if an expense with the same payee already has a category (capitals don't matter), the new one gets the category of the most recent one. So when you correct a category by hand, the next import uses your choice.
2. **Then the AI:** the remaining payees go to Google's Gemini API (free tier, model `gemini-3.5-flash-lite`) in one request. The AI may only answer with one of the categories, or "unsure"; unsure rows stay "Uncategorized".

**Payment services** say nothing about what was bought, so the AI never sees them and a correction is never copied to other payments of the same service:
- **Amazon** always gets **Leisure** as a fixed default (in our household it's mostly leisure or hobby shopping). Correct the exceptions by hand.
- **PayPal without a shop name** and **Klarna** stay "Uncategorized" for you to decide.

The Import screen says how many expenses were sorted. You can change any category on the Expenses screen.

**What is sent:** only the payee and the amount of each new uncategorized expense, e.g. `REWE Markt GmbH | 23.45 EUR`. No dates, purpose texts, IBANs or names from the top of the bank file. Google doesn't store the request (`store: false`), and in the EEA (Germany) its terms apply the paid-tier data rules to the free tier, so the data isn't used to improve Google's products.

**Turning it on:** create a free API key in [Google AI Studio](https://aistudio.google.com/apikey) (Google account needed, no credit card), then save it as a Windows user environment variable:

```cmd
setx GEMINI_API_KEY "your-key-here"
```

Close the terminal and start `npm run backend` in a **new** one (`setx` only applies to newly opened terminals). The key is never stored in the project.

Without a key, or when the AI can't be reached, the import works as before and the rows stay "Uncategorized". The tests never use the key or the internet: the backend tests replace the AI with a fake answer, and the browser tests remove the key.

## Tests

Run these from the project folder.

**Backend tests** (231 tests with pytest, mostly the CSV importer's edge cases, ING exports, the automatic categories, the dashboard figures, the demo mode and the password included). GitHub Actions runs them too, on every push (see [Hosted demo](#hosted-demo)):

```cmd
npm test
```

**Browser tests** (15 tests with Playwright that click through all four screens, filters and sorting included). The first time, download the test browser:

```cmd
npx --prefix frontend playwright install chromium
```

Then stop `npm run backend` if it's running (the tests start their own backend on port 8001) and run:

```cmd
npm run e2e
```

The browser tests use a throwaway database in the Windows temp folder and reset it before every test, so your own data is never touched. If port 8001 is already in use, they refuse to start on purpose.

Two more commands for the browser tests:

- `npm run e2e-watch` opens Playwright's window: click a test, then a step, to replay what the browser saw.
- `npm run e2e-report` opens the report of the last run.

## Hosted demo

A demo version runs online, for showing the project without installing anything. It **only ever holds made-up data**: your own `backend\spendlens.db` stays on your computer (`*.db` is in `.gitignore`, so it never reaches GitHub or the server).

| Part | Where | How it gets there |
|---|---|---|
| Frontend | GitHub Pages: `https://jmfuture449.github.io/spendlens-v2/` | GitHub Actions builds and publishes it after every push to `main` (`.github/workflows/deploy-frontend.yml`) |
| Backend | Render, free plan | Render builds it from the GitHub repo after every push to `main` |
| Tests | GitHub Actions | Every push runs the backend tests and the frontend build (`.github/workflows/tests.yml`) |

What's different online:

- **Demo data.** The setting `SPENDLENS_DEMO=1` makes the backend use its own database and fill it with the made-up statements for October to December 2026 every time it starts. Changes made by visitors are gone after the next restart.
- **Password.** The setting `SPENDLENS_PASSWORD` protects the demo, and your Gemini free quota, from strangers. The app asks for it once per browser tab. There are no user accounts; everyone who has the password sees the same demo.
- **Waking up.** Render's free plan goes to sleep when nobody uses it. The first visit after a break shows "Waking up the server…" for up to a minute.

On your computer none of these settings exist, so the app works exactly as before.

### Setting it up (once)

Type every value below **without the backticks** (`` ` ``): they only format the text here. In a command field on Render they would even break the build.

**1. Choose a password.** Use a long one (it's the only lock). To make a random one:

```cmd
backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(16))"
```

**2. Backend on Render.** On [render.com](https://render.com), sign in with GitHub, then **New → Web Service** and pick the `spendlens-v2` repository:

| Field | Value |
|---|---|
| Branch | `main` |
| Language | Python 3 |
| Build Command | `pip install -r backend/requirements.txt` |
| Start Command | `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT` |
| Instance Type | Free |

Under **Environment Variables** add:

| Key | Value |
|---|---|
| `PYTHON_VERSION` | `3.12.10` |
| `SPENDLENS_DEMO` | `1` |
| `SPENDLENS_PASSWORD` | your password from step 1 |
| `SPENDLENS_FRONTEND_URL` | `https://jmfuture449.github.io` (no path, no slash at the end) |
| `GEMINI_API_KEY` | your Gemini key (leave it out to switch the AI off online) |

After the first deploy, Render shows the backend's address, e.g. `https://spendlens-api.onrender.com`. Opening `<address>/categories` in the browser should answer `{"detail":"password missing or wrong"}`: the server runs and the password works.

**3. Frontend on GitHub Pages.** In the repository on GitHub:

- **Settings → Pages → Source:** "GitHub Actions".
- **Settings → Secrets and variables → Actions → Variables → New repository variable:** name `SPENDLENS_API_URL`, value the Render address from step 2 (no slash at the end).
- **Actions → Deploy frontend → Run workflow** (afterwards it runs by itself after every push to `main`).

Then open `https://jmfuture449.github.io/spendlens-v2/` and enter the password.

## How it's built

| Part | Technology |
|---|---|
| Backend | Python, FastAPI, SQLite (Python's built-in `sqlite3`) |
| Frontend | React and TypeScript with Vite, plain CSS |
| Tests | pytest for the backend, Playwright for the browser |

Money is stored as whole cents (never as decimal numbers, which round badly) and dates as `YYYY-MM-DD`.

```
spendlens-v2/
  backend/
    app/
      main.py       # the API routes (no calculations here)
      db.py         # database tables and queries
      models.py     # the shape of an expense, with validation
      importer.py   # reads CSV files (own format or ING export): valid rows plus a list of row errors
      categorizer.py # sorts new uncategorized expenses: earlier choices, then the Gemini API
      reports.py    # monthly summary, over-budget checks and the dashboard figures
      demo.py       # demo mode for the hosted version: made-up data in its own database
      auth.py       # the shared password of the hosted version
    tests/          # pytest tests, test CSV files, the browser-test backend
  frontend/
    src/
      screens/      # Dashboard, Summary, Expenses, Import
      components/   # shared pieces such as the sidebar and the month picker
      api.ts        # talks to the backend (sends the password in the hosted version)
      expenseView.ts # filters and sorts the expense list (in the browser)
      texts.ts      # the texts shown in the app
    e2e/            # Playwright browser tests
  .github/workflows/ # GitHub Actions: tests, frontend to GitHub Pages
  PLAN.md           # scope, API, phases and time log
  PROGRESS.md       # decisions, gotchas and session log
```

### API

| Method | Path | What it does |
|---|---|---|
| GET, POST | `/expenses` | List all expenses, add one |
| PUT, DELETE | `/expenses/{id}` | Change or delete one expense |
| POST | `/import` | Upload a CSV file (own format or ING export); returns how many rows were imported, plus a message for each rejected or skipped row, and how many new expenses were categorized automatically |
| GET | `/summary/{month}` | Totals per category and over-budget flags, e.g. `/summary/2026-11` |
| GET | `/dashboard/{month}` | Key figures, day-by-day totals for this and last month, categories, last 6 months and the insight, e.g. `/dashboard/2026-12` |
| PUT | `/budgets/{month}/{category_id}` | Set a category's budget for a month, e.g. `/budgets/2026-11/1` |
| GET | `/categories` | The thirteen categories |

In the hosted version every path needs the password as the header `Authorization: Bearer <password>`; without it the answer is 401. On the test page `/docs`, click **Authorize** to enter it.

## Not included

On purpose, to fit the 24 hours: user accounts (the hosted demo has one shared password), charts, deleting a budget once it's set, adding your own categories, and storing real data online. Ideas for later are listed in [PLAN.md](PLAN.md).

## How this was made

The project was planned and built step by step with Claude Code. [PLAN.md](PLAN.md) holds the plan and time log, and [PROGRESS.md](PROGRESS.md) records every decision and the mistakes the AI made along the way (and how they were caught).
