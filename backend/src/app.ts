import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { prisma } from './shared/prisma.js'
import { notFoundHandler } from './middleware/not-found.js'
import { errorHandler } from './middleware/error-handler.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { usersRouter } from './modules/users/users.routes.js'
import { projectsRouter } from './modules/projects/projects.routes.js'
import { modulesRouter } from './modules/modules/modules.routes.js'
import { tasksRouter } from './modules/tasks/tasks.routes.js'
import { workloadRouter } from './modules/workload/workload.routes.js'
import { workLogsRouter } from './modules/worklogs/worklogs.routes.js'
import { evidenceRouter } from './modules/evidence/evidence.routes.js'
import { githubRouter } from './modules/github/github.routes.js'
import { knowledgeRouter } from './modules/knowledge/knowledge.routes.js'
import { learningRouter } from './modules/learning/learning.routes.js'
import { reportsRouter } from './modules/reports/reports.routes.js'
import { notificationsRouter } from './modules/notifications/notifications.routes.js'
import { assistantRouter } from './modules/assistant/assistant.routes.js'
import { settingsRouter } from './modules/settings/settings.routes.js'
import { docsRouter } from './modules/docs/openapi.routes.js'


const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const frontendDist = path.resolve(currentDirectory, '../../frontend/dist')
const app = express()

app.use(helmet())

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
)

app.use(
  express.json({
    limit: '1mb',
  }),
)

app.get('/api/health', (_request, response) => {
  response.status(200).json({
    status: 'ok',
    service: 'project-management-backend',
  })
})

app.get('/api/health/db', async (_request, response, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    response.status(200).json({
      status: 'ok',
      database: 'connected',
    })
  } catch (error) {
    next(error)
  }
})

app.use('/api/docs', docsRouter)
app.use('/api/auth', authRouter)
app.use('/api/users', usersRouter)
app.use('/api/projects', projectsRouter)
app.use('/api/modules', modulesRouter)
app.use('/api/tasks', tasksRouter)
app.use('/api/workload', workloadRouter)
app.use('/api/work-logs', workLogsRouter)
app.use('/api/evidence', evidenceRouter)
app.use('/api/github', githubRouter)
app.use('/api/knowledge', knowledgeRouter)
app.use('/api/learning', learningRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/assistant', assistantRouter)
app.use('/api/settings', settingsRouter)

if (existsSync(frontendDist)) {
  app.use(express.static(frontendDist, { index: false }))

  app.get('/{*splat}', (request, response, next) => {
    if (
      request.path === '/api' ||
      request.path.startsWith('/api/')
    ) {
      return next()
    }

    if (!request.accepts('html')) {
      return next()
    }

    response.sendFile(
      path.join(frontendDist, 'index.html'),
      (error) => {
        if (error) {
          next(error)
        }
      },
    )
  })
}
app.use(notFoundHandler)
app.use(errorHandler)

export default app
