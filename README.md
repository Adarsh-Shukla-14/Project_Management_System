# Multi-Project Management & Engineering Operations Platform (OpsForge)

A modular monolith platform for managing multiple software development projects, team members, modules, tasks, cycle-checked dependencies, capacity workload, work logs, authorized evidence storage, GitHub references, shared knowledge, personal backend learning, reports, and notifications.

## Technology Stack

- **Frontend**: React 19, Vite 8, TypeScript 6, React Router 7, Tailwind CSS 4, Lucide React
- **Backend**: Node.js 24, Express 5, TypeScript 6, REST API, Zod 4, Helmet, CORS, Multer
- **Database**: PostgreSQL 16 (Docker), Prisma 7 (`@prisma/adapter-pg`, `pg`)
- **Testing**: Vitest 5, Supertest, React Testing Library, ESLint 10
- **Architecture**: Modular monolith (`@platform/frontend` + `@platform/backend` npm workspaces)

## Implemented Modules

| Module | Status | Notes |
| --- | --- | --- |
| Auth & Users | Implemented & tested | Opaque SHA-256 DB sessions, `crypto.scrypt` password hashing, HttpOnly cookies, profile & password change |
| Roles & Permissions (RBAC) | Implemented & tested | `ADMIN`, `TEAM_LEAD`, `DEVELOPER`, `TESTER` + 19 granular permissions + project-level access guards |
| Projects & Members | Implemented & tested | CRUD, archive, search, member assignments, live task/effort rollups |
| Modules & Tasks | Implemented & tested | CRUD, subtasks, DFS cycle-checked dependencies, comments, blockers, reviews |
| Workload & Capacity | Implemented & tested | `Assigned estimated effort / Available capacity × 100`, configurable thresholds (never a productivity score) |
| Work Logs & Time Entries | Implemented & tested | Daily logs with automatic task `actualHours` rollup + duration entries |
| Evidence Management | Implemented & tested | Safe local uploads under `storage/evidence`, MIME/ext allowlist, size limit, SHA-256 checksum, authorized downloads |
| GitHub Integration | Implemented (manual mode) | Repository registration & manual commit/PR/review refs (`GITHUB_TOKEN` optional; no live sync fabricated) |
| Knowledge & Skills | Implemented & tested | Skill directory, member skills, shared technical resources |
| Personal Backend Learning | Implemented & tested | Private user-scoped roadmap, concepts, exercises, notes, hours, progress %, skills acquired |
| Reports & Dashboard | Implemented & tested | Live KPIs, SVG donut/bar charts, CSV export |
| Notifications & AI Fallback | Implemented & tested | Task/blocker/review alerts, due-date scan, deterministic rule-based insights & task breakdown |
| Settings & Audit Logs | Implemented & tested | Configurable workload thresholds, profile settings, admin audit log |

## Quick Start (Local)

1. Ensure Docker Desktop is running and PostgreSQL container is healthy:
   ```powershell
   docker ps --filter "name=project-management-postgres"
   ```
2. Backend env: `backend/.env` is already configured (see `backend/.env.example` for reference — never commit `.env`).
3. Apply migrations & seed (idempotent):
   ```powershell
   npm run db:migrate --workspace=@platform/backend
   npm run db:seed --workspace=@platform/backend
   ```
4. Run both frontend (`http://localhost:5173`) and backend (`http://localhost:8080`):
   ```powershell
   npm run dev
   ```
5. OpenAPI contract: `http://localhost:8080/api/docs/openapi.json`

### Local Development Demo Accounts
Default local seed password (override via `SEED_DEFAULT_PASSWORD` env var): `DevPass!2026`
- `admin@platform.local` (`ADMIN`, `DEVELOPER`)
- `lead@platform.local` (`TEAM_LEAD`)
- `dev@platform.local` (`DEVELOPER`)
- `qa@platform.local` (`TESTER`)

> **Important:** Demo credentials are strictly for local development and must be changed before any shared or cloud deployment.

## Verification Commands

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

## Known Security Advisory (Open Upstream Blocker)

See [prisma-effect-advisory.md](docs/decisions/prisma-effect-advisory.md) regarding `GHSA-7589-6fvf-x4pw` (`effect@3.20.0` via dev dependency `prisma@7.10.1` → `@prisma/config`). Runtime `@prisma/client` and `@prisma/adapter-pg` are unaffected.
