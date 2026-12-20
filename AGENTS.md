# AGENTS.md — AI Development Instructions

## 1. Project Overview

Project Name: Multi-Project Management & Engineering Operations Platform

Purpose:
Build a platform to manage multiple software development projects,
allocate tasks, track workloads, record work, manage evidence,
integrate GitHub activity, and monitor knowledge development.

The platform must also include a dedicated personal backend
learning journey for its owner.

Initial Team Size: 2–4 members.

Development Strategy:
- Local development first.
- Cloud deployment later.
- Incremental implementation.
- Human review and approval of important changes.

## 2. Technology Stack

Frontend:
- React
- Vite
- TypeScript
- Tailwind CSS

Backend:
- Node.js
- Express.js
- TypeScript
- REST APIs

Database:
- PostgreSQL
- Prisma ORM

Validation:
- Zod

API Documentation:
- OpenAPI / Swagger

Testing:
- Vitest
- Supertest

Infrastructure:
- Docker
- Docker Compose
- Git
- GitHub

Do not introduce a different framework, database, ORM,
or major infrastructure dependency without documenting
the reason and obtaining project-owner approval.

## 3. Architecture Rules

The initial application must follow a modular monolith architecture.

Maintain clear separation between:
- Frontend
- Backend
- Database
- Shared backend utilities
- Business modules
- Tests
- Documentation

Do not introduce microservices in the initial implementation.

Each business module must have:
- A clearly defined responsibility.
- Controlled interfaces.
- Appropriate validation.
- Error handling.
- Tests.
- Documented dependencies where necessary.

Avoid unnecessary coupling between modules.

## 4. Core Business Modules

The planned modules include:

1. Authentication and User Management
2. Roles and Permissions
3. Project Management
4. Module and Task Management
5. Task Dependencies
6. Member Availability and Workload
7. Work Logs and Time Tracking
8. Evidence Management
9. GitHub Integration
10. Skills and Knowledge Management
11. Personal Backend Learning Journey
12. Reports and Analytics
13. Notifications

Do not assume a planned module is already implemented.

Maintain a clear distinction between:
- Planned functionality
- Implemented functionality
- Tested functionality
- Approved functionality

## 5. Coding Standards

- Use TypeScript for frontend and backend application code.
- Prefer clear, descriptive variable and function names.
- Keep functions focused and reasonably small.
- Avoid duplicated business logic.
- Avoid unnecessary abstractions.
- Use consistent naming conventions.
- Add comments when they explain important decisions or non-obvious logic.
- Do not leave unfinished placeholder implementations disguised as completed features.
- Do not silently suppress errors.

Follow the existing code conventions once established.

## 6. Backend Development Rules

- Keep routes, controllers, services and repositories separated where appropriate.
- Keep business logic out of route definitions.
- Validate incoming data using Zod.
- Use Prisma for database access.
- Handle errors consistently.
- Use appropriate HTTP status codes.
- Never expose secrets or sensitive internal details in API responses.
- Enforce authentication and authorization on protected endpoints.
- Enforce project-level data access restrictions.
- Document API contracts.

## 7. Database Rules

- PostgreSQL is the primary database.
- Prisma manages the database schema and migrations.
- Use appropriate primary keys and foreign keys.
- Add constraints and indexes where justified.
- Preserve referential integrity.
- Avoid destructive migrations without explicit approval.
- Never reset or delete existing databases without explicit approval.
- Do not use production data for local testing without authorization.
- Document important schema decisions.

## 8. Frontend Rules

- Use reusable React components.
- Keep pages, modules, hooks, services and types organized.
- Separate API communication from presentation components.
- Handle loading, empty, success and error states.
- Validate user input appropriately.
- Keep authorization-sensitive decisions on the backend.
- Do not rely on frontend restrictions as the only security control.

## 9. Security Rules

- Never commit passwords, API keys, tokens or private credentials.
- Use environment variables for configuration and secrets.
- Keep .env files out of Git.
- Maintain a safe .env.example without real secrets.
- Validate and sanitize external input.
- Enforce role-based and project-level authorization.
- Protect uploaded evidence files.
- Avoid logging passwords, tokens or sensitive personal information.
- Record important administrative actions in audit logs.

## 10. Evidence and Activity Tracking

The platform may store:
- Task-linked screenshots.
- Documents.
- Test reports.
- Work logs.
- GitHub references.
- Review records.

Evidence collection must be transparent and task-related.

Do not implement hidden screenshots, covert surveillance,
keylogging, or unauthorized monitoring.

Do not treat commit counts, lines of code, or hours alone
as reliable measures of individual productivity.

## 11. Git and Collaboration Rules

Branches:
- main: stable, approved code.
- develop: integration branch.
- feature/<module-name>: module-specific development.

Rules:
- Do not work directly on main.
- Do not force-push shared branches without approval.
- Do not overwrite another contributor's work.
- Do not commit secrets or generated dependency folders.
- Review changes before integration.
- Run relevant tests before proposing a merge.
- Keep commits focused and descriptive.

Use pull requests and code reviews for integration.

## 12. AI Agent Safety Rules

Before changing files:
1. Inspect the existing project structure.
2. Read relevant documentation.
3. Check the current Git branch and working tree.
4. Identify the exact files that need modification.
5. Explain potentially destructive operations.

Never:
- Delete files without authorization.
- Overwrite unrelated existing work.
- Replace project configuration without inspection.
- Modify Git history without approval.
- Reset databases without approval.
- Install major dependencies without explaining why.
- Claim a feature works without verification.
- Mark untested code as tested.

Prefer small, reviewable changes.

After implementation:
1. List changed files.
2. Explain what changed.
3. Run relevant checks and tests.
4. Report actual results.
5. Mention known limitations.
6. Wait for approval before moving to unrelated work.

## 13. Testing Requirements

- Write tests for important business logic.
- Test validation and error cases.
- Test authorization boundaries.
- Test database-dependent operations.
- Add integration tests for critical workflows.
- Do not remove existing tests simply to make a build pass.
- Report failed tests honestly.

## 14. Documentation Requirements

Maintain documentation for:
- Architecture.
- Database design.
- API contracts.
- Business modules.
- Development setup.
- Important technical decisions.

Update relevant documentation when implementation changes
the documented behavior or architecture.

## 15. Development Workflow

Follow this workflow for each major feature:

1. Understand requirements.
2. Inspect existing implementation.
3. Define acceptance criteria.
4. Identify dependencies.
5. Propose implementation.
6. Obtain approval where required.
7. Implement incrementally.
8. Run tests and validation.
9. Review changes.
10. Update documentation.
11. Report completion and limitations.

Do not skip design and verification for major features.

## 16. Project Owner Authority

The project owner has final authority over:
- Architecture.
- Technology choices.
- Scope.
- Security decisions.
- Database changes.
- Git integration.
- Deployment.
- Feature acceptance.

When requirements are unclear, ask before making
high-impact assumptions.

These instructions apply to all AI-assisted development
within this repository.

## 17. Strict TypeScript Policy

- Enable strict mode in TypeScript configuration.
- Avoid using any unless there is a documented justification.
- Prefer unknown with proper type narrowing for uncertain data.
- Define typed API request and response contracts.
- Validate external data at application boundaries.
- Avoid unsafe type assertions.
- Keep frontend and backend contracts consistent.

## 18. Evidence Storage and Access

- Store uploaded evidence outside publicly accessible frontend directories.
- Access evidence through authorized backend operations.
- Verify user permissions before allowing uploads, downloads or deletion.
- Validate file type, file size and file names.
- Do not trust client-provided file metadata.
- Do not expose direct unrestricted access to private evidence.
- Keep evidence metadata and physical file storage appropriately separated.
- Never commit actual user-uploaded evidence files to Git.