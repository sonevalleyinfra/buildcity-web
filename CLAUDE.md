# CLAUDE.md

Guidance for coding agents working in this repository.

## Read first

- `docs/rules.md`: hard-locked business rules and calculations. Do not change these formulas without written confirmation.
- `docs/architecture.md`, `docs/prd.md`, `docs/design.md`: how the product is built and why.
- `docs/task.md`: roadmap and history. `docs/memory.md`: project notes.

## Code organization & file size

- **Max 300 lines per file:** Keep every new or refactored source file to **≤ 300 lines of code**. Avoid monolithic, endlessly scrolling files.
- **Modular structure:** Organize features **module-wise** into focused, single-purpose files (e.g., separate UI components, custom hooks/utilities, data/constants, and backend route/service modules).
- **Extract on edit:** When adding a new feature or section to an existing large file, extract it into a dedicated module rather than growing the monolith.

## Work tracking

Every task is a GitHub issue in this repo, and every project sits on one board: https://github.com/users/pilgrim-AIEngineer/projects/1 (columns: Backlog, Next, Doing, Review, Done; this repo is the "BuildCity" project).

- At the start of a session, say which issue you are working on. If the work has no issue, create one first.
- A bug or new idea found in the middle of a task is filed as a new issue, mentioned in one line, and left for later. Do not switch tasks unless the human says "switch" or production is down.
- When you stop, write the exact next step as a comment on the issue.
- The existing `office:*`, `p1`-`p3` and `role:*` labels stay in use; the board mirrors them.
- On Sumit's PC the board is updated with `~/.claude/board.ps1` (see the global `~/.claude/CLAUDE.md`). Cloud sessions cannot reach the board: file the issue and say the board was not updated.

## How we build

1. **Never push to `main`.** Work on a branch and open a PR. Only PRs with green checks merge.
2. **Spec first.** The issue states in a few lines what changes, who uses it, how we will know it works, what is left out, and the rough size. Do not start building until the person who owns the task has said yes on the issue.
3. **Small PRs.** Keep a PR under about 400 changed lines, not counting lockfiles and images (the `pr-size` check warns above that). Split bigger work into PRs that each ship on their own.
4. **Two open agent PRs at most.** Finish or close one before opening another.
5. **Tests first for rules.** Rules from `docs/rules.md` (prices, delivery charges, limits) get a test before the code. Before pushing, run `npm run lint`, `npm run build`, `npm run test:unit` and the server tests that touch your change.
6. **Red means stop.** Never weaken, skip or delete a test to get green. Fix the cause, or stop and say what is failing.
7. **Plain PR text.** Fill the PR template in plain words, with the Vercel preview link and the page to open, so the reviewer can check it in a couple of minutes.
