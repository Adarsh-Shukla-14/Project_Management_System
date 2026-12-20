import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import app from '../src/app.js'
import { disconnectPrisma, prisma } from '../src/shared/prisma.js'

const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.skipIf(!hasDatabase)('Database-backed API Integration', () => {
  let adminCookie = ''
  let devCookie = ''
  let createdProjectId = ''
  let createdTaskA = ''
  let createdTaskB = ''
  let createdEvidenceId = ''
  let createdLearningId = ''

  afterAll(async () => {
    if (createdEvidenceId) {
      await request(app)
        .delete(`/api/evidence/${createdEvidenceId}`)
        .set('Cookie', adminCookie)
        .catch(() => undefined)
    }
    if (createdLearningId) {
      await prisma.learningRecord.deleteMany({ where: { id: createdLearningId } })
    }
    if (createdProjectId) {
      await prisma.project.deleteMany({ where: { id: createdProjectId } })
    }
    await disconnectPrisma()
  })

  it('verifies PostgreSQL health endpoint', async () => {
    const res = await request(app).get('/api/health/db')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', database: 'connected' })
  })

  it('serves the OpenAPI spec', async () => {
    const res = await request(app).get('/api/docs/openapi.json')
    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe('3.0.3')
  })

  it('rejects unauthenticated access to protected endpoints', async () => {
    const res = await request(app).get('/api/projects')
    expect(res.status).toBe(401)
  })

  it('authenticates seeded Admin and Developer accounts', async () => {
    const demoPassword = process.env.SEED_DEFAULT_PASSWORD ?? 'DevPass!2026'

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@platform.local', password: demoPassword })
    expect(adminLogin.status).toBe(200)
    expect(adminLogin.body.data.user.roles).toContain('ADMIN')
    adminCookie = (adminLogin.headers['set-cookie'] as unknown as string[])[0] ?? ''
    expect(adminCookie).toContain('pms_session=')

    const devLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'dev@platform.local', password: demoPassword })
    expect(devLogin.status).toBe(200)
    expect(devLogin.body.data.user.roles).toContain('DEVELOPER')
    devCookie = (devLogin.headers['set-cookie'] as unknown as string[])[0] ?? ''
  })

  it('enforces RBAC permissions for admin-only endpoints', async () => {
    const forbiddenRes = await request(app)
      .post('/api/projects')
      .set('Cookie', devCookie)
      .send({ code: 'NOPE', name: 'Unauthorized project' })
    expect(forbiddenRes.status).toBe(403)

    const auditDenied = await request(app)
      .get('/api/settings/audit-logs')
      .set('Cookie', devCookie)
    expect(auditDenied.status).toBe(403)
  })

  it('creates a project, tasks, detects dependency cycles, and rolls up work logs', async () => {
    const projCode = `TST${Date.now().toString().slice(-4)}`
    const projRes = await request(app)
      .post('/api/projects')
      .set('Cookie', adminCookie)
      .send({ code: projCode, name: 'Integration Test Project', status: 'ACTIVE' })
    expect(projRes.status).toBe(201)
    createdProjectId = projRes.body.data.id

    const taskARes = await request(app)
      .post('/api/tasks')
      .set('Cookie', adminCookie)
      .send({ projectId: createdProjectId, title: 'Task A', estimatedHours: 4 })
    const taskBRes = await request(app)
      .post('/api/tasks')
      .set('Cookie', adminCookie)
      .send({ projectId: createdProjectId, title: 'Task B', estimatedHours: 6 })
    expect(taskARes.status).toBe(201)
    expect(taskBRes.status).toBe(201)
    createdTaskA = taskARes.body.data.id
    createdTaskB = taskBRes.body.data.id

    const dep1 = await request(app)
      .post(`/api/tasks/${createdTaskA}/dependencies`)
      .set('Cookie', adminCookie)
      .send({ dependsOnTaskId: createdTaskB })
    expect(dep1.status).toBe(201)

    const cycle = await request(app)
      .post(`/api/tasks/${createdTaskB}/dependencies`)
      .set('Cookie', adminCookie)
      .send({ dependsOnTaskId: createdTaskA })
    expect(cycle.status).toBe(409)

    const logRes = await request(app)
      .post('/api/work-logs')
      .set('Cookie', adminCookie)
      .send({
        projectId: createdProjectId,
        taskId: createdTaskA,
        workDate: new Date().toISOString(),
        hoursSpent: 2.5,
        summary: 'Verified integration flow',
      })
    expect(logRes.status).toBe(201)

    const taskAfter = await request(app)
      .get(`/api/tasks/${createdTaskA}`)
      .set('Cookie', adminCookie)
    expect(taskAfter.body.data.actualHours).toBe(2.5)
  })

  it('prevents non-members from accessing restricted projects', async () => {
    const res = await request(app)
      .get(`/api/projects/${createdProjectId}`)
      .set('Cookie', devCookie)
    expect(res.status).toBe(403)
  })

  it('uploads and downloads safe evidence files and rejects disallowed extensions', async () => {
    const rejected = await request(app)
      .post('/api/evidence')
      .set('Cookie', adminCookie)
      .field('projectId', createdProjectId)
      .field('title', 'Bad File')
      .attach('file', Buffer.from('echo hi'), 'script.sh')
    expect(rejected.status).toBe(400)

    const accepted = await request(app)
      .post('/api/evidence')
      .set('Cookie', adminCookie)
      .field('projectId', createdProjectId)
      .field('taskId', createdTaskA)
      .field('type', 'TEST_REPORT')
      .field('title', 'Vitest Report Artifact')
      .attach('file', Buffer.from('All integration tests passed'), 'report.txt')
    expect(accepted.status).toBe(201)
    expect(accepted.body.data.checksumSha256).toBeTruthy()
    createdEvidenceId = accepted.body.data.id

    const dl = await request(app)
      .get(`/api/evidence/${createdEvidenceId}/download`)
      .set('Cookie', adminCookie)
    expect(dl.status).toBe(200)
    expect(dl.headers['x-content-type-options']).toBe('nosniff')
  })

  it('keeps personal backend learning records private to the owner', async () => {
    const createRes = await request(app)
      .post('/api/learning')
      .set('Cookie', adminCookie)
      .send({
        topic: 'Test Topic Isolation',
        concept: 'Verify personal learning access control',
        status: 'IN_PROGRESS',
        hoursSpent: 1.5,
        progressPercent: 40,
      })
    expect(createRes.status).toBe(201)
    createdLearningId = createRes.body.data.id

    const devAttempt = await request(app)
      .patch(`/api/learning/${createdLearningId}`)
      .set('Cookie', devCookie)
      .send({ progressPercent: 99 })
    expect(devAttempt.status).toBe(403)
  })

  it('returns workload, reports, GitHub status, and rule-based assistant insights', async () => {
    const [wl, rep, gh, ai] = await Promise.all([
      request(app).get('/api/workload').set('Cookie', adminCookie),
      request(app).get('/api/reports/overview').set('Cookie', adminCookie),
      request(app).get('/api/github/status').set('Cookie', adminCookie),
      request(app).get('/api/assistant/insights').set('Cookie', adminCookie),
    ])

    expect(wl.status).toBe(200)
    expect(wl.body.data.formula).toContain('Assigned estimated effort')
    expect(rep.status).toBe(200)
    expect(rep.body.data.kpis.activeProjects).toBeGreaterThanOrEqual(2)
    expect(gh.status).toBe(200)
    expect(gh.body.data.mode).toBe('manual-references')
    expect(ai.status).toBe(200)
    expect(ai.body.data.mode).toBe('rule-based-fallback')
  })
})
