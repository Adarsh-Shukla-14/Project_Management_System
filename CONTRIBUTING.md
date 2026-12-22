# Contributing to OpsForge

Thank you for considering a contribution.

## Before you start

1. Read the project overview and setup steps in [README.md](README.md).
2. Search existing issues to avoid duplicate reports.
3. For significant changes, open an issue first to discuss the approach.
4. Do not include secrets, personal data, database dumps, or uploaded evidence in a contribution.

## Development setup

Use the instructions in the README to configure PostgreSQL, create `backend/.env` from `backend/.env.example`, install dependencies with `npm ci`, and run migrations.

Start the frontend and backend from the repository root:

```powershell
npm run dev
```

## Before submitting

Run the checks relevant to your change:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

If a check cannot be run, state why and include the output or limitation in your pull request.

## Pull request expectations

- Keep changes focused and explain the problem being solved.
- Describe user-visible behavior and any API or database changes.
- Include tests for bug fixes and new behavior where practical.
- Update documentation when setup, configuration, permissions, or behavior changes.
- Never commit `.env`, tokens, passwords, local uploads, backups, or generated build output.
- Do not silently change authorization rules, data retention, or migration behavior.

## Commit messages

Use short, descriptive messages, for example:

- `feat: add project filtering`
- `fix: prevent dependency cycles`
- `docs: clarify local database setup`
- `test: cover workload threshold rules`

## Reporting issues

Use the repository issue templates. Include reproducible steps, expected behavior, actual behavior, and relevant sanitized logs. Remove credentials and personal data before sharing logs.
