# ADR: Prisma 7 Transitive `effect` Security Advisory (GHSA-7589-6fvf-x4pw)

## Status
Open — Upstream Dependency Blocker (Tracked, Not Resolved)

## Summary
`npm audit` reports 3 high-severity findings stemming from a single transitive dependency:

- Advisory: `GHSA-7589-6fvf-x4pw` (`effect <= 3.22.0`, patched in `3.22.1`)
- Dependency path: `@platform/backend` → `prisma@7.10.1` (devDependency) → `@prisma/config@7.10.1` → `effect@3.20.0`
- Upstream check: `@prisma/config@latest` (from `prisma@8.0.0-rc.45`) also pins `effect: 3.20.0`.

## Risk Assessment
- `prisma` and `@prisma/config` are CLI/development-time dependencies used only for schema generation and migrations.
- `effect` is NOT referenced by the runtime `@prisma/client@7.10.1` or `@prisma/adapter-pg@7.10.1` packages.
- Running `npm audit fix --force` would forcibly downgrade Prisma across a major version to `prisma@6.12.0`, breaking Prisma 7 configuration and adapter compatibility.
- Blind npm `overrides` previously failed to resolve cleanly and were removed.

## Decision
1. Keep Prisma 7.10.1 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) aligned and intact.
2. Do NOT run `npm audit fix --force` or apply untested overrides.
3. Track upstream Prisma releases and upgrade once `@prisma/config` depends on `effect >= 3.22.1`.
4. Ensure production deployments do not ship or invoke Prisma CLI with untrusted config files.
5. Revisit this ADR before any public/cloud deployment.
