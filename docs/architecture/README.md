# OpsForge Architecture

This document describes the high-level structure visible in the current implementation. It is intentionally not a substitute for source code or the OpenAPI contract.

## System context

```mermaid
flowchart TB
    Browser[Browser] --> Frontend[React 19 + Vite]
    Frontend -->|REST requests| Backend[Express 5 API]
    Backend --> Identity[Authentication and authorization]
    Backend --> Domains[Application modules]
    Domains --> PostgreSQL[(PostgreSQL 16)]
    Domains --> Evidence[Private evidence storage]
    Domains --> Audit[Audit events and notifications]
```

## Application structure

The repository uses npm workspaces:

- `frontend` — React, TypeScript and Vite browser application.
- `backend` — Express and TypeScript API, Prisma data access, migrations and seed logic.

The application is organized as a modular monolith: frontend and backend are separate workspaces, while backend domain capabilities are kept within one API application.

## Request and access flow

1. The browser sends an HTTP request to the backend API.
2. The backend validates request input and resolves the authenticated session.
3. Authorization checks role and project-level permissions before protected operations.
4. Domain logic reads or writes PostgreSQL through Prisma.
5. Sensitive evidence downloads pass through authorized backend routes rather than being exposed as public frontend assets.

## Data and file storage

- PostgreSQL stores application records.
- Evidence files are stored outside the public frontend directory.
- Evidence handling includes a file-type allowlist, upload size limit and SHA-256 checksum.
- Environment-specific configuration belongs in local environment files, not source control.

## API contract

When the backend is running locally, the OpenAPI JSON is available at:

`http://localhost:8080/api/docs/openapi.json`

## Important implementation boundaries

- The current GitHub integration supports manually maintained repository, commit, pull-request and review references. Do not assume automatic synchronization.
- Rule-based insights and task breakdowns are deterministic fallback behavior; do not describe them as generative AI.
- Workload percentage is intended for capacity planning, not individual performance scoring.
- Deployment architecture and production readiness must be assessed separately from this local development architecture.
