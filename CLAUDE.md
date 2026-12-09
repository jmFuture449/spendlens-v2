# SpendLens v2

Expense and budget tracker: final project for my AI Engineering training.
Full plan, scope, API and phases: see `PLAN.md`. Read it before starting work.
Current status, decisions and gotchas: see `PROGRESS.md`. Read it at the start of every session.

## Stack
- Backend: Python + FastAPI + SQLite (built-in `sqlite3`), tests with pytest — in `backend/`
- Frontend: React + TypeScript (Vite), plain CSS — in `frontend/`

## Commands
_To be filled in after phase 1._

## Rules for the code
- Money is stored as integer cents, never floats.
- Dates are stored as ISO `YYYY-MM-DD`.
- The CSV importer must never crash on a bad row: import valid rows, return a list of row errors.
- No business logic in FastAPI route handlers; it belongs in `db.py`, `importer.py`, `reports.py`.
- Don't add new libraries or features outside `PLAN.md` without asking me first.

## How to work with me
- I'm learning AI-assisted development and have a 24-hour budget, so keep things simple.
- Work on one phase from `PLAN.md` at a time.
- For the CSV importer, write the edge-case tests before the implementation.
- After each change, explain what the new code does in beginner-friendly terms.
- Wait for my OK before moving on to the next phase.
- Never commit without asking me.
- Update `PROGRESS.md` at the end of each phase (before asking for my OK) and when we make a decision.
- End every reply with a summary: a horizontal rule (`---`), then one quote block (`> **Summary:** …`) of 1–2 short sentences saying what you did (or the key answer) and what's next or waiting on me.

## Project notes rules
- Never store passwords, API keys or real bank details (names, IBANs) in the project, including sample CSVs.
- If something contradicts `PLAN.md` (e.g. code that doesn't match the API spec), point it out openly instead of quietly picking one.
- In `PROGRESS.md`, say where each fact comes from: a file, a test, or "Jacqueline decided".
