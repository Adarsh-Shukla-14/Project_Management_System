import { Router } from 'express'

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Multi-Project Management & Engineering Operations API',
    version: '0.1.0',
    description:
      'Modular monolith REST API for projects, teams, modules, tasks, workload, work logs, evidence, GitHub references, knowledge, personal backend learning, reports, and notifications.',
  },
  servers: [{ url: 'http://localhost:8080', description: 'Local development server' }],
  paths: {
    '/api/health': { get: { summary: 'Backend health check' } },
    '/api/health/db': { get: { summary: 'Database connectivity health check' } },
    '/api/auth/login': { post: { summary: 'Sign in with email & password' } },
    '/api/auth/register': { post: { summary: 'Register a new Developer account' } },
    '/api/auth/logout': { post: { summary: 'Revoke session and clear cookie' } },
    '/api/auth/me': { get: { summary: 'Get authenticated user profile and permissions' } },
    '/api/auth/profile': { patch: { summary: 'Update own profile' } },
    '/api/auth/change-password': { post: { summary: 'Change own password' } },
    '/api/users': { get: { summary: 'List team directory' }, post: { summary: 'Create user (ADMIN)' } },
    '/api/users/roles': { get: { summary: 'List roles and permissions' } },
    '/api/projects': { get: { summary: 'List accessible projects' }, post: { summary: 'Create project' } },
    '/api/projects/{id}': { get: { summary: 'Project detail' }, patch: { summary: 'Update project' } },
    '/api/projects/{id}/archive': { post: { summary: 'Archive project' } },
    '/api/projects/{id}/members': { post: { summary: 'Add/update project member' } },
    '/api/modules': { get: { summary: 'List modules' }, post: { summary: 'Create module' } },
    '/api/tasks': { get: { summary: 'List tasks with filters' }, post: { summary: 'Create task' } },
    '/api/tasks/{id}': { get: { summary: 'Task detail' }, patch: { summary: 'Update task' }, delete: { summary: 'Delete task' } },
    '/api/tasks/{id}/dependencies': { post: { summary: 'Add dependency with cycle detection' } },
    '/api/tasks/{id}/comments': { post: { summary: 'Add task comment' } },
    '/api/tasks/{id}/reviews': { post: { summary: 'Submit task review' } },
    '/api/workload': { get: { summary: 'Team capacity utilization report' } },
    '/api/work-logs': { get: { summary: 'List work logs' }, post: { summary: 'Create work log' } },
    '/api/work-logs/time-entries': { get: { summary: 'List time entries' }, post: { summary: 'Create time entry' } },
    '/api/evidence': { get: { summary: 'List evidence records' }, post: { summary: 'Upload evidence or link URL' } },
    '/api/evidence/{id}/download': { get: { summary: 'Authorized evidence file download' } },
    '/api/github/status': { get: { summary: 'GitHub integration mode status' } },
    '/api/github/repositories': { get: { summary: 'List repositories' }, post: { summary: 'Register repository' } },
    '/api/github/activities': { get: { summary: 'List manual/linked activities' }, post: { summary: 'Record activity reference' } },
    '/api/knowledge/skills': { get: { summary: 'Skill directory' }, post: { summary: 'Add skill' } },
    '/api/knowledge/resources': { get: { summary: 'Shared learning resources' }, post: { summary: 'Add resource' } },
    '/api/learning': { get: { summary: 'Personal backend learning roadmap' }, post: { summary: 'Add personal learning topic' } },
    '/api/reports/overview': { get: { summary: 'Aggregated reports & dashboard analytics' } },
    '/api/notifications': { get: { summary: 'User notifications' } },
    '/api/assistant/insights': { get: { summary: 'Rule-based summaries, risks & workload recommendations' } },
    '/api/assistant/breakdown': { post: { summary: 'Rule-based task breakdown suggestions' } },
    '/api/settings': { get: { summary: 'System settings' } },
  },
}

export const docsRouter = Router()

docsRouter.get('/openapi.json', (_req, res) => {
  res.status(200).json(openApiSpec)
})
