# SpendLens v2 – Progress

Claude's running notes for picking up where the last session left off.
Phase checkboxes and the time log stay in `PLAN.md`; this file holds what the plan doesn't.
Every entry says where it comes from: a file, a test, or "Jacqueline decided".

## Where we are
- **Current phase:** phase 1 (setup) done (Jacqueline's OK on 2026-12-09) and merged into `main`. Next up is phase 2 (DB schema + expense CRUD) on branch `phase-2-expense-crud`.
- **Open questions:** none.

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

## Gotchas
_Things that went wrong once and shouldn't again._

- Port 8000 is taken by Windows (process "System") on this machine: use 8001 for the backend. If the port ever changes, update `API_URL` in `frontend/src/App.tsx`, the commands in `CLAUDE.md` and `.claude/launch.json` too. (Source: port check in phase 1)

## Session log
_One line per session: what got done._

| Date | What happened |
|---|---|
| 2026-12-09 | Added `PROGRESS.md` and three working rules to `CLAUDE.md` |
| 2026-12-09 | Added `.gitignore` (git init done, nothing committed yet) |
| 2026-12-09 | First push to GitHub (branch renamed `master` → `main`); added `/git-helper` skill |
| 2026-12-09 | Phase 1: FastAPI backend with `GET /hello` + CORS, Vite React frontend shows the message; checked in browser incl. error when backend is down |
