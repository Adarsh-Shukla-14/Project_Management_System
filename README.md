<div align="center">

# OpsForge
### Multi-Project Management & Engineering Operations Platform

A full-stack workspace for organizing software projects, teams, delivery work, workload, evidence, and engineering knowledge.

[Explore the code](https://github.com/Adarsh-Shukla-14/Project_Management_System/tree/develop) · [Report a bug](https://github.com/Adarsh-Shukla-14/Project_Management_System/issues/new) · [Request a feature](https://github.com/Adarsh-Shukla-14/Project_Management_System/issues/new)

</div>

---

## Overview

OpsForge is a modular-monolith application designed to bring day-to-day engineering project operations into one workspace. It connects project planning and task execution with team capacity, work logs, evidence, technical knowledge, and reporting.

The repository currently documents a locally runnable development setup. A hosted demo is not advertised here because deployment availability and production readiness should be verified independently.

## What it includes

| Area | Capabilities | Implementation status |
|---|---|---|
| Identity & access | Login, DB-backed sessions, password hashing, roles and granular permissions | Implemented; tested |
| Project workspace | Project CRUD, archive, search, membership and rollups | Implemented; tested |
| Work planning | Modules, tasks, subtasks, comments, blockers, reviews and dependencies | Implemented; tested |
| Dependency safety | DFS-based cycle checks for task dependencies | Implemented; tested |
| Workload & capacity | Estimated effort against available capacity, configurable thresholds | Implemented; tested |
| Time tracking | Daily work logs and task actual-hours rollups | Implemented; tested |
| Evidence | Validated uploads, file-size limits, SHA-256 checksums and authorized downloads | Implemented; tested |
| GitHub references | Manually maintained repository, commit, PR and review references | Implemented; manual mode |
| Knowledge & skills | Skill directory, member skills and shared technical resources | Implemented; tested |
| Learning workspace | Private learning roadmaps, concepts, exercises, notes and progress | Implemented; tested |
| Reporting | Dashboard KPIs, SVG charts and CSV export | Implemented; tested |
| Notifications & insights | Task/blocker/review notifications, due-date scan and deterministic rule-based suggestions | Implemented; tested |
| Administration | Settings, workload thresholds and audit logs | Implemented; tested |

> **Workload is a capacity-planning indicator, not an employee productivity score.** The platform compares assigned estimated effort with available capacity.

## Product preview

Screenshots and a short walkthrough will be added here after capturing the current application UI. No mock screenshots are presented as live product evidence.

<!-- Suggested assets: docs/screenshots/dashboard.png, projects.png, task-details.png, workload.png, reports.png -->

## Technology

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, TypeScript 6, React Router 7, Tailwind CSS 4, Lucide React |
| Backend | Node.js 24, Express 5, TypeScript 6, REST API, Zod 4, Helmet, CORS, Multer |
| Data | PostgreSQL 16, Prisma 7, `@prisma/adapter-pg`, `pg` |
| Testing & quality | Vitest 5, Supertest, React Testing Library, ESLint 10 |
| Structure | npm workspaces; modular monolith with separate frontend and backend workspaces |

## Architecture

At a high level, the browser-based React application calls the Express REST API. The backend applies authentication and authorization, validates requests, and accesses PostgreSQL through Prisma. Evidence files are stored separately from the public frontend and served only through authorized backend routes.

```mermaid
flowchart TB
    U[User / Browser] --> FE[React + Vite Frontend]
    FE -->|HTTP / REST| API[Express + TypeScript API]
    API --> AUTH[Authentication & RBAC]
    API --> SVC[Domain modules]
    SVC --> DB[(PostgreSQL)]
    SVC --> FS[Private evidence storage]
    SVC --> AUD[Audit log & notifications]
```

See [Architecture Notes](docs/architecture/README.md) for more detail.

## Getting started

### Prerequisites

- Node.js 24 (or a compatible supported Node.js release)
- npm
- PostgreSQL 16
- Git
- A terminal (examples below use PowerShell)

### 1. Clone the repository

```powershell
git clone https://github.com/Adarsh-Shukla-14/Project_Management_System.git
Set-Location Project_Management_System
```

### 2. Install dependencies

```powershell
npm ci
```

### 3. Configure the backend environment

Create your local environment file from the committed template:

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` and set a strong, unique PostgreSQL password and a matching `DATABASE_URL`. The example template uses PostgreSQL on `localhost:5433`; change the host/port if your database listens elsewhere.

Do not commit `backend/.env`, real credentials, tokens, database dumps, or uploaded evidence. The repository ignores environment files other than the example template.

### 4. Prepare the database

Make sure PostgreSQL is running and that the database, user, and password in `backend/.env` exist and match your configuration.

### 5. Apply migrations and seed local development data

```powershell
npm run db:migrate --workspace=@platform/backend
npm run db:seed --workspace=@platform/backend
```

Seeding creates local development accounts. Set `SEED_DEFAULT_PASSWORD` in your local environment to a strong password before running the seed command. Never reuse local seed credentials in a shared or production environment.

### 6. Start the application

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:8080
- OpenAPI JSON: http://localhost:8080/api/docs/openapi.json

### 7. Verify changes

Run from the repository root:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

## Environment variables

Use [backend/.env.example](backend/.env.example) as the source of truth for available settings. Important configuration includes:

- PostgreSQL connection details (`POSTGRES_*`, `DATABASE_URL`)
- Backend host and port (`HOST`, `PORT`)
- Frontend origin (`FRONTEND_URL`)
- Session cookie name and lifetime
- Evidence upload size and storage configuration
- Optional `GITHUB_TOKEN` for API-backed GitHub functionality
- `ALLOW_PUBLIC_REGISTRATION` (keep disabled unless public registration is intentionally required)

Never paste secrets into issues, pull requests, screenshots, or commit history.

## Security & known limitations

- Authentication uses opaque database-backed sessions, HttpOnly cookies and `crypto.scrypt` password hashing.
- Authorization includes role and project-level permission checks.
- Evidence uploads use an allowlist, size limits, checksums and authorized download routes.
- GitHub references are manually entered in the current implementation; the README does not claim automatic synchronization.
- The repository contains a tracked security decision concerning the transitive `effect` dependency advisory. Read [the advisory record](docs/decisions/prisma-effect-advisory.md) before treating the dependency issue as resolved.
- This project should not be considered production-ready solely because it builds or runs locally. Review deployment configuration, secrets, backups, access controls and dependency advisories before exposing an instance publicly.

See [SECURITY.md](SECURITY.md) for responsible vulnerability reporting.

## Project documentation

- [Architecture notes](docs/architecture/README.md)
- [Roadmap](ROADMAP.md)
- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Prisma / effect advisory decision](docs/decisions/prisma-effect-advisory.md)

## Contributing

Suggestions, bug reports and improvements are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request.

## License

No license has been declared in this repository yet. Unless and until a license is added, normal copyright restrictions apply; do not assume the code is available for unrestricted reuse.

---

<div align="center">

**OpsForge** · Engineering work, organized.

</div>
