---
name: git-helper
description: Look at the current git state of SpendLens and advise whether now is a good time to create a new branch (and what to call it), whether a branch is ready to merge, and suggest commit groupings and commit messages. Use when the user asks for git advice, branch names, commit messages, or types /git-helper. Claude makes the commits and pushes itself (since 2026-12-15); branches, merges and other git changes only after asking.
---

# Git helper for SpendLens

The user is learning git. Since 2026-12-15 (Jacqueline decided) **Claude makes the commits itself and pushes the current branch** and reports each one briefly (hash + message, and that it was pushed).
Everything else that changes git (creating or switching branches, merging, rebasing, resetting, deleting, force-pushing) Claude only proposes and does after the user's OK.
Explain in simple, beginner-friendly language.

## Hard rules
- **Allowed without asking:** looking (`git status`, `git branch`, `git log`, `git diff`) committing (`git add <file>`, `git commit`), following Step 3, and pushing the current branch (`git push`; `git push -u origin <branch>` the first time). After each commit, tell the user briefly: `<hash> <message>`, and whether it was pushed.
- **Only after the user's OK:** `switch`, `checkout`, `branch <name>`, `merge`, `push --force`, pushing `main`, `rebase`, `reset`, `stash`, deleting branches, or anything else that changes the repo. Explain what it does, then wait for a clear yes.
- If the user wants to run a command themselves, give it in a ```cmd block (the user works in cmd, not PowerShell), one command per block.
- Never suggest committing files that may hold secrets or real data: `*.db`, `.env`, real bank CSV exports (names, IBANs). If you see one in `git status`, warn first.

## Step 1: Gather the facts
Run these (read-only) and read the project notes:

```
git branch --show-current
git status --short
git log --oneline -10
git diff --stat
git diff --staged --stat
git branch --list
```

Also read `PROGRESS.md` ("Where we are") and the phase table in `PLAN.md` to know which phase is current.
If a diff is small, look at the actual changes (`git diff <file>`) so your commit messages describe what really changed.

## Step 2: Branch advice
Branch strategy for this project: **one branch per phase from `PLAN.md`**, merged into `main` when the phase is done and the user has given their OK.

It is a **good time for a new branch** when:
- the user is on `main` and about to start (or has just started) a phase, or
- the change they're about to make doesn't belong to the phase branch they're on (for example a small fix to an earlier phase).

It is **not** a good time when:
- they are already on the right branch for the current phase: just keep committing there.
- there are uncommitted changes that belong to the current branch: commit those first, then branch.

**Naming:** lowercase, words joined with hyphens, no spaces or special characters.
- Phase work: `phase-<number>-<short-topic>`, e.g. `phase-1-setup`, `phase-2-expense-crud`, `phase-3-csv-import`, `phase-4-summary-budgets`, `phase-5-frontend`, `phase-6-readme`
- Small fix outside the current phase: `fix-<what>`, e.g. `fix-date-parsing`
- Documentation only: `docs-<what>`

Propose the branch name and ask before creating it. After the OK, create and switch in one step:
```cmd
git switch -c phase-2-expense-crud
```

**Ready to merge?** If the current phase looks done (its "done when" from `PLAN.md` is met, tests pass, `PROGRESS.md` is updated, and nothing is uncommitted), say so and propose the steps: switch to `main`, merge the branch, push `main`. Do them only after the user's OK, and only once they're happy with the phase.

## Step 3: Commits
- If nothing has changed, say so: there's nothing to commit.
- **Group the changes** into small commits that each do one thing (e.g. "tests for the importer" separate from "importer code"). If everything belongs together, one commit is fine.
- Commit each group yourself (`git add <file>`, then `git commit`), then report it in one line: `<hash> <message>`.
- **Message style: Conventional Commits.** Summary line is `<type>: <summary>`:
  - Types: `feat` (new feature), `fix` (bug fix), `test` (tests only), `docs` (documentation, `PLAN.md`, `PROGRESS.md`, `CLAUDE.md`), `refactor` (restructure without changing behavior), `chore` (housekeeping: `.gitignore`, config, dependencies, setup).
  - Summary: English, imperative ("add", "fix", not "added"), starts **lowercase**, no period at the end, whole line max ~50 characters (72 at most).
  - If the change mixes types, that's a sign to split it into two commits. If it can't be split, use the type of the main change.
- **Body:** add a second `-m` only when the *why* isn't obvious from the summary. It explains why, not how, in one or two sentences.
- **Command format** (only when the user runs a commit themselves): always on **one line** (the user is on cmd, where `\` doesn't continue a line). Use double quotes `"..."` for messages; single quotes don't work in cmd. Example:
  ```cmd
  git commit -m "fix: handle German decimal comma in amounts" -m "Bank exports write 12,50 instead of 12.50, which was rejected as invalid."
  ```
  - Good: `test: add CSV importer edge-case tests`
  - Good: `feat: add expense CRUD endpoints`
  - Too vague: `fix: changes`, `chore: update`, `wip`
- Use `git add <file>`, never `git add .`, so only the intended files go in.
- Commit at natural checkpoints: tests pass, a "done when" is met, or before trying something risky.

## Step 4: Answer format
Keep it short, in this order:
1. **Where you are:** branch, phase, what's changed (2–3 lines).
2. **Branch:** stay / create new (with name and command) / ready to merge.
3. **Commits:** the commits just made (`<hash> <message>`), or "nothing to commit".
4. **Watch out:** only if something is risky (secrets, real data, huge files, being on `main` mid-phase).
