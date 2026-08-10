# Contributing

Work happens on branches and pull requests. Direct pushes to `main` are blocked by the branch ruleset.

## Workflow

1. **Pick an issue** — take an open GitHub issue (or create one first). Do not start large changes without an issue that describes the goal.
2. **Create a branch** from the latest `main`, named after the issue, e.g. `fix/42-login-crash` or `feat/17-quest-reroll`.
3. **Implement** — keep the change scoped to that issue.
4. **Open a pull request** into `main` and reference the issue (e.g. `Closes #42`).
5. **Wait for review** — at least one approval is required before merge.
6. **Merge via GitHub** — do not push straight to `main`.

## Rules of thumb

- No issue → no meaningful PR. Small typos are fine; features and fixes need a tracked issue.
- No PR → no merge to `main`. That is intentional.
- Keep PRs small and reviewable. Prefer several focused PRs over one dump.
- Rebase or update your branch if `main` moved while you worked.

## Local setup

```bash
npm install
npx expo start
```

API defaults to production (`apiv2.dayquest.de`). For a local gateway, see `.env.example` and README.

Quality checks (same as CI):

```bash
npm run typecheck
npm run lint
npm run doctor
```

See [README.md](README.md) for scripts and project layout.
