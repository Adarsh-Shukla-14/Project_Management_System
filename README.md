# Multi-Project Management & Engineering Operations Platform

## 1. Project Overview

A centralized platform for managing multiple software development projects,
allocating tasks, tracking workloads, recording contributions, managing
evidence, integrating GitHub activity and monitoring technical learning.

## 2. Technology Stack

- Frontend: React, Vite, TypeScript
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Validation: Zod
- API: REST / JSON
- Testing: Vitest and Supertest
- Containers: Docker
- Version Control: Git and GitHub

## 3. Architecture

The project will follow a modular monolith architecture.

Frontend and backend will be maintained as separate applications
within one repository.

The backend will contain independent business modules with
clearly defined responsibilities and interfaces.

## 4. User Roles

- Admin
- Team Lead
- Developer
- Tester

Users may have multiple roles, subject to explicit permissions.

## 5. Core Modules

1. Authentication and User Management
2. Project Management
3. Module and Task Management
4. Workload and Capacity Management
5. Work Logs and Time Tracking
6. Evidence Management
7. GitHub Integration
8. Knowledge and Skills Management
9. Personal Backend Learning Journey
10. Reports and Analytics
11. AI-Assisted Recommendations

## 6. Development Strategy

- Local development first.
- Docker-based PostgreSQL environment.
- Feature branches and pull-request-based integration.
- Automated testing and code review.
- Cloud deployment in a later phase.

## 7. Current Status

Repository initialized.

Initial project documentation and Git configuration are being prepared.

Application development has not started.

## 8. Development Principles

- Secure authentication and authorization.
- Explicit project-level access control.
- No secrets committed to version control.
- Human approval for important AI recommendations.
- Evidence and contribution records linked to actual tasks.
- Maintainable, tested and documented code.
