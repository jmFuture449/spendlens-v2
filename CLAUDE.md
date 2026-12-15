# SpendLens v2

Expense and budget tracker: final project for my AI Engineering training.
Full plan, scope, API and phases: see `PLAN.md`. Read it before starting work.
Current status, decisions and gotchas: see `PROGRESS.md`. Read it at the start of every session.

## Stack
- Backend: Python + FastAPI + SQLite (built-in `sqlite3`), tests with pytest — in `backend/`
- Frontend: React + TypeScript (Vite), plain CSS — in `frontend/`

## Commands
I use **cmd** (Command Prompt), not PowerShell. Give every command so it works in cmd, in ```cmd code blocks, run from the project folder. No PowerShell-only commands (`Copy-Item`, `Move-Item`, `Get-ChildItem`, `$env:...`); use the cmd versions (`copy`, `move /Y`, `dir`, `set`). git, npm and `backend\.venv\Scripts\python.exe` commands work the same in both. The backend runs on port **8001** (Windows uses 8000 on this machine).

Backend (first time only: create the venv and install libraries):
- `python -m venv backend\.venv`
- `backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt`

Frontend (first time only): `npm install --prefix frontend`

Daily use: short scripts from the root `package.json` (each app in its own terminal):
- `npm run backend` → http://localhost:8001, test page at http://localhost:8001/docs
- `npm run frontend` → http://localhost:5173
- `npm test` → backend tests (pytest)
- `npm run e2e` → browser tests (Playwright); stop `npm run backend` first, they need port 8001. `npm run e2e-watch` to watch them, `npm run e2e-report` for the last report

The full commands behind these live in the root `package.json` "scripts" section.

## Rules for the code
- Money is stored as integer cents, never floats.
- Dates are stored as ISO `YYYY-MM-DD`.
- The CSV importer must never crash on a bad row: import valid rows, return a list of row errors.
- No business logic in FastAPI route handlers; it belongs in `db.py`, `importer.py`, `reports.py`.
- Don't add new libraries or features outside `PLAN.md` without asking me first.
- Mark temporary code (setup checks, debug helpers) with a comment saying when to remove it, e.g. `# Temporary: remove after phase 1`.

## How to work with me
- I'm learning AI-assisted development and have a 24-hour budget, so keep things simple.
- Work on one phase from `PLAN.md` at a time.
- For the CSV importer, write the edge-case tests before the implementation.
- After each change, explain what the new code does in beginner-friendly terms.
- Wait for my OK before moving on to the next phase.
- Commits: Claude commits by itself (since 2026-12-15), following the `/git-helper` rules (small commits that each do one thing, Conventional Commits messages, `git add <file>` instead of `git add .`, never `*.db`, `.env` or real bank data). After each commit, tell me briefly: the hash and the message. Claude also pushes the current branch to GitHub after committing and says so.
- Ask me first before anything else that changes git: creating or switching branches, merging, rebasing, resetting, deleting, force-pushing.
- Update `PROGRESS.md` at the end of each phase (before asking for my OK) and when we make a decision.
- When a decision changes or clarifies something in `PLAN.md` (an API path, a screen, the scope), update `PLAN.md` in the same step, not only `PROGRESS.md`.
- At the end of each phase, before asking for my OK: run the `/consistency-check` skill (documents against code, leftover temporary code) and report what it finds.
- End every reply with a summary: a horizontal rule (`---`), then one quote block (`> **Summary:** …`) of 1–2 short sentences saying what you did (or the key answer) and what's next or waiting on me.

## Project notes rules
- Never store passwords, API keys or real bank details (names, IBANs) in the project, including sample CSVs.
- If something contradicts `PLAN.md` (e.g. code that doesn't match the API spec), point it out openly instead of quietly picking one.
- In `PROGRESS.md`, say where each fact comes from: a file, a test, or "Jacqueline decided".
