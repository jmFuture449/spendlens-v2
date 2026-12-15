---
name: consistency-check
description: Check that the SpendLens documents still match the code. Compares the API list in PLAN.md and README.md with the backend routes, the npm commands in CLAUDE.md and README.md with package.json, the phase status in PLAN.md with PROGRESS.md, and looks for leftover temporary or debug code. Use at the end of every phase, or when the user types /consistency-check or asks whether docs and code still agree. Report only; changes nothing without the user's OK.
---

# Consistency check for SpendLens

Tests check whether the app **works**. This check finds what tests can't: documents that no longer
match the code, and code that is no longer needed. It exists because two things slipped through
once: a budget path in `PLAN.md` that the code had changed, and an unused phase 1 endpoint.

## Hard rules
- **Read-only.** Read files and search; don't edit anything during the check.
- Report every finding with the file and line, and say which side is probably right: the code, or the document.
  If a decision in `PROGRESS.md` explains the difference, name it.
- Afterwards, offer the fixes and wait for the user's OK (`CLAUDE.md`: don't quietly pick one side).
- Explain findings in beginner-friendly words.

## The checks

### 1. API: plan and README against the code
- List the routes in `backend/app/main.py` (every `@app.get`, `@app.post`, `@app.put`, `@app.delete`).
- Compare them with the API block in `PLAN.md` ("## API") and the API table in `README.md`.
- Look for: a route missing from a document, a documented route that doesn't exist, a different method,
  or a placeholder that means something different (e.g. `{category}` read as a name, while the code wants
  the number `{category_id}`). Placeholders that mean the same thing (`{id}` vs `{expense_id}`, both the
  expense's number) are fine: mention them in one line at most.

### 2. Leftover temporary or debug code
Search `backend/app/` and `frontend/src/` (not `node_modules`, `dist`, `.venv`):
- Comments marked temporary: `Temporary`, `TODO`, `FIXME`, `HACK`, `remove after`. For each, check
  whether the phase it names is finished (phase table in `PLAN.md`).
- Debug output: `print(` in backend code, `console.log` / `debugger` in frontend code.
- Unused routes: a route in `main.py` that neither `frontend/src/api.ts` nor any test in `backend/tests/`
  calls. (The `/docs` test page doesn't count as a user.)

### 3. Commands: CLAUDE.md and README against package.json
- Read the `"scripts"` in the root `package.json`.
- Compare them with the command list in `CLAUDE.md` ("Daily use") and the commands in `README.md`.
- Look for: a script nobody documents, a documented command that doesn't exist, an old name.

### 4. Phase status: PLAN.md against PROGRESS.md
- The phase table in `PLAN.md` (☑ / ☐) and "Where we are" in `PROGRESS.md` must name the same current phase,
  and "Where we are" must describe what's actually done and still open in that phase (compare it with the
  newest lines of the session log at the end of `PROGRESS.md`).
- Recent decision rows in `PROGRESS.md` that change something `PLAN.md` describes (an API path, a screen,
  the scope, a tool) should be reflected in `PLAN.md` too (`CLAUDE.md` rule).

## Answer format
1. **Result table:** one row per check: ✓ (all match) or the number of findings.
2. **Findings:** for each: what differs, where (`file:line`), which side looks right and why.
3. **Suggested fixes:** a short list, then ask which ones to apply.
If everything matches, say so in one sentence; don't invent findings.
