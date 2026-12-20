# Database Schema Overview

Primary database: **PostgreSQL 16** (`project_management_db` on host port `5433`, container `project-management-postgres`).
ORM: **Prisma 7** (`backend/prisma/schema.prisma`, configured via `backend/prisma.config.ts`).

## Entity Groups

1. **Identity & Access**: `User`, `Session`, `Role`, `Permission`, `RolePermission`, `UserRole`
   - Passwords stored as salted `crypto.scrypt` hashes.
   - Sessions store only SHA-256 hashes of opaque 32-byte random tokens.
2. **Projects & Membership**: `Project`, `ProjectMember`
   - Unique project `code` and unique `(projectId, userId)` membership.
   - Non-admin users only access projects they own or belong to.
3. **Delivery Hierarchy**: `Module`, `Task`, `TaskDependency`, `TaskComment`, `Review`
   - Tasks support subtasks (`parentTaskId`), unique `taskKey`, dependencies with cycle check in API, comments, blockers, and reviews.
4. **People & Capacity**: `Skill`, `MemberSkill`, `Availability`
   - Tracks weekly available hours and leave hours for capacity calculations.
5. **Activity & Time**: `WorkLog`, `TimeEntry`
   - Creating/deleting a task-linked `WorkLog` updates `Task.actualHours` inside a Prisma `$transaction`.
6. **Evidence**: `Evidence`
   - Metadata stored in PostgreSQL; binary files stored under `storage/evidence` using random UUID `storageKey`, MIME/extension allowlist, size limit, and SHA-256 checksum.
7. **GitHub & Contributions**: `GitHubRepository`, `GitHubActivity`, `Contribution`
   - Unique `(repositoryId, type, referenceId)` prevents duplicate activity references.
   - Manual references are flagged `isManual = true`.
8. **Knowledge & Personal Learning**: `LearningRecord`, `LearningResource`, `SkillProgress`
   - `LearningRecord` rows are strictly user-scoped and excluded from employee work performance metrics.
9. **Operations & Governance**: `Notification`, `AuditLog`, `SystemSetting`
   - Stores configurable workload thresholds (`workload.thresholds`) and security audit trails.

## Migrations & Seed
- Initial migration: `backend/prisma/migrations/20261220052600_init/migration.sql`
- Idempotent seed: `backend/prisma/seed.ts` (`npm run db:seed --workspace=@platform/backend`)
