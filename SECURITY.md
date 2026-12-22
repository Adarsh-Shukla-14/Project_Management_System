# Security Policy

## Supported status

OpsForge is an actively developed project. No formal version-based support window is currently published.

## Reporting a vulnerability

Please do not disclose exploitable vulnerabilities in a public issue.

Use GitHub's **Private vulnerability reporting** feature for this repository if it is enabled. If it is unavailable, contact the repository maintainer privately through their GitHub profile and request a secure reporting channel.

Include, where possible:

- A concise description of the affected component.
- Steps to reproduce, with a minimal proof of concept.
- Potential impact and prerequisites.
- A suggested mitigation, if known.

Do not include real user data, passwords, API keys, session cookies, or production database contents.

## Security notes for operators

- Use unique, strong secrets and keep them outside version control.
- Keep `ALLOW_PUBLIC_REGISTRATION=false` unless public registration is explicitly intended.
- Change all local seed passwords before using a shared environment.
- Restrict database and evidence-storage access.
- Keep dependencies patched and review the tracked advisory in `docs/decisions/prisma-effect-advisory.md`.
- Do not expose the development server as a production deployment.
