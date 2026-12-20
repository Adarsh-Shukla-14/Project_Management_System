# OpsForge — Complete User, Architecture & Production Hosting Guide

This guide explains **everything inside the platform**, how to use each module with real data, and **what you must configure before hosting it publicly** for a real team.

---

## 1. Is It Runnable With Real Data Right Now?

**Yes — for local / small-team use (2–4 members), everything works with real PostgreSQL persistence.**

Every button, form, filter, modal, upload, chart, and report reads and writes live data in PostgreSQL 16 (`project_management_db`). No fake frontend mock arrays are used.

However, **before hosting it on the public internet**, you must complete the production hardening checklist in Section 6 (remove/replace demo accounts, enable HTTPS with `Secure` cookies, add rate limiting, plan persistent storage/backups, and track the Prisma dev-time advisory).

---

## 2. What Is Inside the Platform (All 14 Views)

| # | Page | Route | What You Can Do |
| --- | --- | --- | --- |
| 1 | **Dashboard** | `/` | Live KPIs (projects, completed tasks, blocked/overdue, work log hours, evidence), task status donut chart, project progress bars, rule-based risk & capacity recommendations, team capacity snapshot, private backend learning summary, overdue/blocked lists, recent work logs. |
| 2 | **Projects** | `/projects` | Create, edit, archive, search projects; filter archived; assign/remove project members with project roles (`OWNER`, `LEAD`, `DEVELOPER`, `TESTER`, `OBSERVER`) and allocation %; see live task & effort rollups. |
| 3 | **Team** | `/team` | Team directory, search, add members (`ADMIN`), update weekly availability & PTO leave hours, add/update member skills, view the full RBAC roles & permissions matrix. |
| 4 | **Modules** | `/modules` | Break projects into ordered functional modules; filter by project; create/edit/delete modules with live task completion bars and effort rollups. |
| 5 | **Tasks** | `/tasks` | Create, edit, delete, search, filter (project, status, overdue), quick inline status changes, task detail modal with subtasks, **DFS cycle-checked dependencies**, comments, blocker notes, reviews, and a rule-based **Breakdown Assistant**. |
| 6 | **Workload** | `/workload` | Displays formula `(Assigned estimated effort / Available capacity) × 100`, configurable indicator thresholds (`UNDER_UTILIZED`, `BALANCED`, `NEAR_CAPACITY`, `OVERALLOCATED`), leave deductions, and per-member task breakdowns. *Explicitly never used as a productivity score.* |
| 7 | **Work Logs** | `/work-logs` | Two tabs: **Daily Work Logs** (transactional rollup into `Task.actualHours`, progress %, blockers) and **Time Entries** (focused duration logs linked to tasks). |
| 8 | **Evidence** | `/evidence` | Upload task-linked screenshots, documents, test reports, deliverables (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`, `.txt`, `.md`, `.csv`, `.json`, `.log`, max 10 MB default) OR attach external GitHub URLs. Files are stored under `storage/evidence/` with random UUID keys and SHA-256 checksums and downloaded only via authorized backend streaming (`X-Content-Type-Options: nosniff`). |
| 9 | **GitHub Activity** | `/github` | Register project repositories and record manual commit, PR, review, issue, and release references linked to tasks. Shows transparent mode badge (`manual-references` when `GITHUB_TOKEN` is unset — never fabricates live sync). |
| 10 | **Knowledge** | `/knowledge` | Shared skill directory (`BACKEND`, `FRONTEND`, `DATABASE`, `DEVOPS`, `TESTING`, `ARCHITECTURE`, `SECURITY`, etc.) and shared technical learning resources. |
| 11 | **My Learning** | `/learning` | **Private owner-scoped Backend Engineering roadmap.** Track topics, concepts, exercises, notes, study hours, progress %, resource URLs, and acquired skills. Strictly isolated (`403` for other users) and excluded from team work performance metrics. |
| 12 | **Reports** | `/reports` | Live operational analytics (tracked time, work log hours, evidence count, GitHub refs, priority donut, capacity bars, project summary table) plus **CSV export**. |
| 13 | **Notifications** | `/notifications` | Assignment, blocker, review, and overdue alerts; mark single or all read; trigger **Scan Due-Date Reminders** for tasks due within 3 days or overdue. |
| 14 | **Settings** | `/settings` | Update own profile & weekly capacity, change password (revokes other sessions), configure **Workload Thresholds** (`settings.manage`), and view the **Security & Audit Log** (`audit.read`). |

---

## 3. Roles & Permissions (RBAC)

| Role | Scope |
| --- | --- |
| `ADMIN` | Full platform administration, user management, settings, audit logs, and access to all projects. |
| `TEAM_LEAD` | Create/manage projects, modules, tasks, reviews, GitHub refs, skills, and view reports for accessible projects. |
| `DEVELOPER` | Read accessible projects, create/update tasks, log work, upload evidence, record GitHub refs, read knowledge & reports. |
| `TESTER` | Read accessible projects, file/update tasks, log work, upload test reports, submit reviews, read knowledge & reports. |

**Security boundaries enforced on the backend:**
- Non-admin users can **only** access projects they own or are assigned to (`ProjectMember`).
- Personal learning records (`/api/learning`) can **only** be viewed/edited/deleted by their owner (`403` otherwise).
- Password hashes use salted `crypto.scrypt`; sessions use opaque 32-byte random tokens stored as SHA-256 hashes in PostgreSQL (`sessions` table) and delivered via `HttpOnly; SameSite=Lax` cookies (`Secure` when `NODE_ENV=production`).

---

## 4. Key Architecture & Files

- **Database schema:** [schema.prisma](../../backend/prisma/schema.prisma) — 28 models (29 tables including `_prisma_migrations`)
- **Initial migration:** `backend/prisma/migrations/20261220052600_init/migration.sql`
- **Seed script (idempotent):** [seed.ts](../../backend/prisma/seed.ts)
- **Backend entrypoint:** [app.ts](../../backend/src/app.ts) & [server.ts](../../backend/src/server.ts)
- **OpenAPI 3.0 contract:** `GET /api/docs/openapi.json` (36 paths)
- **Frontend router:** [App.tsx](../../frontend/src/App.tsx)
- **Tracked upstream advisory:** [prisma-effect-advisory.md](../decisions/prisma-effect-advisory.md)

### Useful Local Commands

```powershell
# Run both frontend (5173) and backend (8080)
npm run dev

# Run verification suite
npm run typecheck
npm run lint
npm test
npm run build

# Database commands
npm run prisma:generate --workspace=@platform/backend
npm run db:migrate --workspace=@platform/backend
npm run db:seed --workspace=@platform/backend
```

> If port `5173` is already busy on your PC, run frontend on another port (e.g., `5174`) and pass `$env:FRONTEND_URL="http://localhost:5174"` when starting the backend.

---

## 5. How to Switch From Demo Data to Your Real Data

1. **Change default passwords immediately** (in **Settings → Change Password**) or create real accounts via **Team → Add Member**.
2. **Deactivate or remove demo users** (`lead@platform.local`, `dev@platform.local`, `qa@platform.local`) once real team members exist — do this directly via Settings/Team or SQL only when ready.
3. **Create your real projects** in **Projects → New Project** and assign real members with accurate weekly capacities and allocations.
4. **Update your private learning topics** in **My Learning** — edit or delete the seeded roadmap items to match your real study plan.
5. **Upload real evidence files** in **Evidence** and register real repo URLs in **GitHub Activity**.

---

## 6. Real-World Cloud Hosting Guide

### Recommended Simple Deployment Topology
- **Database:** Managed PostgreSQL 16 (Neon, Supabase Postgres, Railway Postgres, Render Postgres, or AWS RDS).
- **Backend:** Node.js 24 container/service (Render, Railway, Fly.io, or a VPS running Docker/PM2).
  - Build command: `npm ci && npm run prisma:generate --workspace=@platform/backend && npm run build --workspace=@platform/backend`
  - Migration command (run on deploy): `npm run db:migrate --workspace=@platform/backend`
  - Start command: `npm run start --workspace=@platform/backend`
- **Frontend:** Static site built from `frontend/dist` (Cloudflare Pages, Vercel, Netlify, or Nginx).
  - Build command: `npm run build --workspace=@platform/frontend`
  - Output directory: `frontend/dist`
  - Configure `/api/*` rewrite/proxy to your backend domain (same-site proxy is best for `HttpOnly; SameSite=Lax` cookies).

### Production Environment Variables (Backend)

| Variable | Example / Requirement |
| --- | --- |
| `NODE_ENV` | `production` *(enables `Secure` flag on session cookies)* |
| `PORT` | `8080` *(or host-assigned port)* |
| `HOST` | `0.0.0.0` |
| `FRONTEND_URL` | `https://app.yourdomain.com` *(exact HTTPS origin for CORS)* |
| `DATABASE_URL` | Managed PostgreSQL TLS connection string (`?sslmode=require`) |
| `SESSION_TTL_HOURS` | `168` (7 days) or shorter (e.g., `24`) |
| `EVIDENCE_STORAGE_DIR` | Persistent mounted volume path (e.g., `/data/evidence`) |
| `MAX_EVIDENCE_SIZE_MB` | `10` |
| `GITHUB_TOKEN` | Optional — add only when you implement live GitHub API sync |

### Mandatory Production Hardening Checklist (Do Before Going Live)
1. **Remove the demo-account helper box** from `frontend/src/pages/LoginPage.tsx` (the `Fill Admin / Lead / Dev / QA` buttons and visible dev password hint).
2. **Never run `seed.ts` with default password** in production. Set a strong unique `SEED_DEFAULT_PASSWORD` only for initial bootstrap, or create your admin account securely and delete the password env var.
3. **Require HTTPS everywhere** (both frontend and backend) so `HttpOnly; Secure; SameSite=Lax` cookies work safely.
4. **Add rate limiting** on `/api/auth/login` and `/api/auth/register` (e.g., `express-rate-limit` or reverse proxy limits) to block brute-force attempts.
5. **Use persistent storage for Evidence uploads** — most PaaS containers (Render/Railway/Fly) have ephemeral filesystems that wipe uploads on redeploy unless you attach a **persistent volume** (`EVIDENCE_STORAGE_DIR`) or migrate storage to **S3 / Cloudflare R2**.
6. **Enable automated daily PostgreSQL backups** and verify you can restore from backup.
7. **Set up uptime monitoring & centralized error logs** (and alert on `/api/health/db`).
8. **Track upstream Prisma advisory `GHSA-7589-6fvf-x4pw`** and upgrade Prisma once `@prisma/config` moves past `effect@3.20.0`.
9. **Optional P2 upgrades when ready:** live GitHub webhook/API sync, email notifications (SMTP/Resend) for due-date/blocker alerts, external AI provider adapter, and Swagger UI viewer at `/api/docs`.
