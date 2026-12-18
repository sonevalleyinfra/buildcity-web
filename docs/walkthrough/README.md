# Codebase walkthrough

A plain-language tour of the code, written on 2026-12-18 against `main` at `2edb3d6` for the cleanup in issue 92.
Line numbers refer to that commit and will drift as files are split.

Read in this order:

| Doc | Covers |
|---|---|
| [01-tooling-build-deploy.md](01-tooling-build-deploy.md) | How a commit reaches staging and production, npm scripts, CI, e2e, Android, root config |
| [02-server-api.md](02-server-api.md) | `server/src/index.js`: every API route, its auth and its logic |
| [03-server-modules-and-data.md](03-server-modules-and-data.md) | Other server modules, the database models, scripts, tests, Vercel functions |
| [04-frontend-core.md](04-frontend-core.md) | App boot, routing, context providers, utils, shared components |
| [05-frontend-staff-pages.md](05-frontend-staff-pages.md) | Admin, district representative and vendor screens |
| [06-frontend-customer-pages.md](06-frontend-customer-pages.md) | Public, customer and login screens, and where prices are calculated |

Each doc ends with "Refactor notes": verified dead code, duplication and proposed file splits.
Anything marked DO-NOT-CHANGE implements a formula from `docs/rules.md`.
