import { Router } from 'express'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { prisma } from '../../shared/prisma.js'
import { getParam } from '../../shared/pagination.js'
import { forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  requirePermission,
} from '../../middleware/auth.js'
import { GitHubActivityType } from '../../generated/prisma/index.js'

const createRepoSchema = z.object({
  projectId: z.string().uuid(),
  owner: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(100),
  url: z.string().trim().url().max(500),
  defaultBranch: z.string().trim().min(1).max(100).default('main'),
  description: z.string().trim().max(1000).optional(),
})

const createActivitySchema = z.object({
  repositoryId: z.string().uuid(),
  taskId: z.string().uuid().nullable().optional(),
  type: z.nativeEnum(GitHubActivityType),
  referenceId: z.string().trim().min(1).max(100),
  title: z.string().trim().min(2).max(240),
  url: z.string().trim().url().max(500).optional(),
  authorLogin: z.string().trim().max(100).optional(),
  summary: z.string().trim().max(2000).optional(),
  status: z.string().trim().max(50).optional(),
  occurredAt: z.coerce.date().optional(),
})

export const githubRouter = Router()
githubRouter.use(authenticate)

githubRouter.get('/status', requirePermission('github.read'), (_req, res) => {
  const configured = Boolean(env.GITHUB_TOKEN && env.GITHUB_TOKEN.length > 0)
  res.status(200).json({
    status: 'ok',
    data: {
      mode: configured ? 'token-configured' : 'manual-references',
      liveSyncAvailable: configured,
      message: configured
        ? 'GITHUB_TOKEN is configured in backend environment.'
        : 'Running in manual reference mode. No GitHub token is configured and no live activity is fabricated.',
    },
  })
})

githubRouter.get('/repositories', requirePermission('github.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const repos = await prisma.gitHubRepository.findMany({
      where: accessibleIds !== null ? { projectId: { in: accessibleIds } } : {},
      include: {
        project: { select: { id: true, code: true, name: true } },
        _count: { select: { activities: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    response.status(200).json({ status: 'ok', data: repos })
  } catch (error) {
    next(error)
  }
})

githubRouter.post('/repositories', requirePermission('github.manage'), async (request, response, next) => {
  try {
    const parsed = createRepoSchema.parse(request.body)
    const allowed = await canAccessProject(request.auth!, parsed.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const fullName = `${parsed.owner}/${parsed.name}`
    const repo = await prisma.gitHubRepository.create({
      data: {
        projectId: parsed.projectId,
        owner: parsed.owner,
        name: parsed.name,
        fullName,
        url: parsed.url,
        defaultBranch: parsed.defaultBranch,
        description: parsed.description ?? null,
      },
      include: { project: { select: { id: true, code: true, name: true } } },
    })

    response.status(201).json({ status: 'ok', data: repo })
  } catch (error) {
    next(error)
  }
})

githubRouter.get('/activities', requirePermission('github.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const repositoryId =
      typeof request.query.repositoryId === 'string' && request.query.repositoryId.length > 0
        ? request.query.repositoryId
        : undefined
    const type =
      typeof request.query.type === 'string' && request.query.type.length > 0
        ? (request.query.type as GitHubActivityType)
        : undefined

    const activities = await prisma.gitHubActivity.findMany({
      where: {
        ...(repositoryId ? { repositoryId } : {}),
        ...(type ? { type } : {}),
        ...(accessibleIds !== null
          ? { repository: { projectId: { in: accessibleIds } } }
          : {}),
      },
      include: {
        repository: {
          select: {
            id: true,
            fullName: true,
            project: { select: { id: true, code: true, name: true } },
          },
        },
        task: { select: { id: true, taskKey: true, title: true } },
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: 100,
    })

    response.status(200).json({ status: 'ok', data: activities })
  } catch (error) {
    next(error)
  }
})

githubRouter.post('/activities', requirePermission('github.manage'), async (request, response, next) => {
  try {
    const parsed = createActivitySchema.parse(request.body)
    const repo = await prisma.gitHubRepository.findUnique({
      where: { id: parsed.repositoryId },
    })
    if (!repo) throw notFound('Repository not found.')

    const allowed = await canAccessProject(request.auth!, repo.projectId)
    if (!allowed) throw forbidden('You do not have access to this repository.')

    const activity = await prisma.gitHubActivity.create({
      data: {
        repositoryId: parsed.repositoryId,
        taskId: parsed.taskId ?? null,
        userId: request.auth!.userId,
        type: parsed.type,
        referenceId: parsed.referenceId,
        title: parsed.title,
        url: parsed.url ?? null,
        authorLogin: parsed.authorLogin ?? null,
        summary: parsed.summary ?? null,
        status: parsed.status ?? null,
        occurredAt: parsed.occurredAt ?? new Date(),
        isManual: true,
      },
      include: {
        repository: { select: { id: true, fullName: true } },
        task: { select: { id: true, taskKey: true, title: true } },
      },
    })

    response.status(201).json({ status: 'ok', data: activity })
  } catch (error) {
    next(error)
  }
})

githubRouter.delete('/activities/:id', requirePermission('github.manage'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.gitHubActivity.findUnique({
      where: { id },
      include: { repository: { select: { projectId: true } } },
    })
    if (!existing) throw notFound('Activity record not found.')

    const allowed = await canAccessProject(request.auth!, existing.repository.projectId)
    if (!allowed) throw forbidden('You do not have access to this activity.')

    await prisma.gitHubActivity.delete({ where: { id } })
    response.status(200).json({ status: 'ok', message: 'Activity removed.' })
  } catch (error) {
    next(error)
  }
})
