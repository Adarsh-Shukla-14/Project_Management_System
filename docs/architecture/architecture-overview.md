# System Architecture Overview

## 1. Architecture Style

The platform will use a modular monolith architecture.

The application will initially consist of:
- One React frontend.
- One Node.js and Express backend.
- One PostgreSQL database.
- Independent backend business modules.

Microservices are not part of the initial architecture.

## 2. Frontend

Technology:
- React
- Vite
- TypeScript
- Tailwind CSS

Responsibilities:
- User interface.
- Authentication screens.
- Project and task dashboards.
- Workload and work-log interfaces.
- Evidence submission.
- GitHub activity presentation.
- Learning dashboard.
- Reports.

## 3. Backend

Technology:
- Node.js
- Express.js
- TypeScript
- Prisma ORM
- Zod validation

Responsibilities:
- API endpoints.
- Authentication and authorization.
- Business rules.
- Database operations.
- Validation.
- Evidence metadata.
- GitHub integration.
- Reporting and analytics.

## 4. Backend Business Modules

1. Authentication and Users
2. Projects
3. Tasks and Dependencies
4. Workload and Availability
5. Work Logs and Time Tracking
6. Evidence Management
7. GitHub Integration
8. Skills and Knowledge
9. Personal Backend Learning Journey
10. Reports and Analytics
11. Notifications

Each module must have clear responsibilities and controlled
interfaces with other modules.

## 5. Database

Database: PostgreSQL

ORM: Prisma

The database will maintain relationships between:
- Users
- Roles and permissions
- Projects and project members
- Tasks and dependencies
- Availability and workload
- Work logs and time entries
- Evidence metadata
- GitHub repositories and activity
- Skills and learning records
- Reviews and audit logs

Project-level authorization and database constraints
must protect the integrity of records.

## 6. API Communication

The frontend will communicate with the backend through
REST APIs using JSON.

API validation will use Zod.

API documentation will use OpenAPI/Swagger.

## 7. Supporting Infrastructure

- Docker for local development.
- Local filesystem for initial evidence storage.
- Git and GitHub for version control and collaboration.
- Cloud storage and deployment will be considered later.

## 8. Security Principles

- No secrets committed to Git.
- Role-based and project-level authorization.
- Secure authentication.
- Input validation.
- Audit logging for important actions.
- Controlled evidence access.
- Human approval for important AI recommendations.

## 9. Development Principles

- Local development first.
- Modular implementation.
- Feature branches and reviewed pull requests.
- Automated tests.
- Documented API contracts.
- No direct unreviewed changes to main.

## 10. Architecture Status

Proposed architecture recorded.

Implementation is pending further design review and approval.
