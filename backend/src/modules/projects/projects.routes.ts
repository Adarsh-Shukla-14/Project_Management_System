import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import {
  buildPaginationMeta,
  getParam,
  paginationQuerySchema,
} from '../../shared/pagination.js'
import { conflict, forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  requirePermission,
} from '../../middleware/auth.js'
import { recordAudit } from '../../shared/audit.js'
import { Priority, ProjectStatus, TaskStatus } from '../../generated/prisma/index.js'

const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.PLANNING),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  startDate: z.coerce.date().nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
  ownerId: z.string().uuid().optional(),
})

const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  startDate: z.coerce.date().nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
})

const addMemberSchema = z.object({
  userId: z.string().uuid(),
  projectRole: z.string().trim().min(2).max(40).default('DEVELOPER'),
  allocationPercent: z.coerce.number().int().min(0).max(100).default(100),
})

const listQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(ProjectStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  includeArchived: z.coerce.boolean().default(false),
})

export const projectsRouter = Router()
projectsRouter.use(authenticate)

projectsRouter.get('/', requirePermission('projects.read'), async (request, response, next) => {
  try {
    const query = listQuerySchema.parse(request.query)
    const accessibleIds = await getAccessibleProjectIds(request.auth!)

    const where = {
      ...(accessibleIds !== null ? { id: { in: accessibleIds } } : {}),
      ...(query.status
        ? { status: query.status }
        : query.includeArchived
          ? {}
          : { status: { not: ProjectStatus.ARCHIVED } }),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' as const } },
              { code: { contains: query.search, mode: 'insensitive' as const } },
              { description: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [total, projects] = await prisma.$transaction([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: [{ updatedAt: 'desc' }],
        include: {
          owner: { select: { id: true, fullName: true, email: true } },
          members: {
            include: {
              user: { select: { id: true, fullName: true, email: true, jobTitle: true } },
            },
          },
          tasks: {
            select: { id: true, status: true, estimatedHours: true, actualHours: true, dueDate: true },
          },
          _count: {
            select: { modules: true, evidence: true, githubRepositories: true },
          },
        },
      }),
    ])

    const now = new Date()
    const data = projects.map((p) => {
      const totalTasks = p.tasks.length
      const doneTasks = p.tasks.filter((t) => t.status === TaskStatus.DONE).length
      const blockedTasks = p.tasks.filter((t) => t.status === TaskStatus.BLOCKED).length
      const overdueTasks = p.tasks.filter(
        (t) =>
          t.dueDate &&
          t.dueDate < now &&
          t.status !== TaskStatus.DONE &&
          t.status !== TaskStatus.CANCELLED,
      ).length
      const estimatedHours = p.tasks.reduce((sum, t) => sum + t.estimatedHours, 0)
      const actualHours = p.tasks.reduce((sum, t) => sum + t.actualHours, 0)
      const progressPercent =
        totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0

      return {
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        status: p.status,
        priority: p.priority,
        startDate: p.startDate,
        targetDate: p.targetDate,
        archivedAt: p.archivedAt,
        owner: p.owner,
        memberCount: p.members.length,
        members: p.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          projectRole: m.projectRole,
          allocationPercent: m.allocationPercent,
          user: m.user,
        })),
        moduleCount: p._count.modules,
        evidenceCount: p._count.evidence,
        repositoryCount: p._count.githubRepositories,
        stats: {
          totalTasks,
          doneTasks,
          blockedTasks,
          overdueTasks,
          estimatedHours,
          actualHours,
          progressPercent,
        },
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }
    })

    response.status(200).json({
      status: 'ok',
      data,
      meta: buildPaginationMeta(query.page, query.limit, total),
    })
  } catch (error) {
    next(error)
  }
})

projectsRouter.get('/:id', requirePermission('projects.read'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const allowed = await canAccessProject(request.auth!, id)
    if (!allowed) {
      throw forbidden('You do not have access to this project.')
    }

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, fullName: true, email: true, jobTitle: true } },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                jobTitle: true,
                weeklyCapacityHours: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        modules: {
          orderBy: { orderIndex: 'asc' },
          include: {
            tasks: { select: { id: true, status: true, estimatedHours: true } },
          },
        },
        githubRepositories: true,
        _count: { select: { tasks: true, workLogs: true, evidence: true } },
      },
    })

    if (!project) throw notFound('Project not found.')

    response.status(200).json({ status: 'ok', data: project })
  } catch (error) {
    next(error)
  }
})

projectsRouter.post('/', requirePermission('projects.create'), async (request, response, next) => {
  try {
    const parsed = createProjectSchema.parse(request.body)
    const existing = await prisma.project.findUnique({ where: { code: parsed.code } })
    if (existing) throw conflict(`Project code "${parsed.code}" already exists.`)

    const ownerId = parsed.ownerId ?? request.auth!.userId
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          code: parsed.code,
          name: parsed.name,
          description: parsed.description ?? null,
          status: parsed.status,
          priority: parsed.priority,
          startDate: parsed.startDate ?? null,
          targetDate: parsed.targetDate ?? null,
          ownerId,
        },
      })
      await tx.projectMember.create({
        data: {
          projectId: created.id,
          userId: ownerId,
          projectRole: 'OWNER',
          allocationPercent: 100,
        },
      })
      return created
    })

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: project.id,
      details: { code: project.code, name: project.name },
      request,
    })

    response.status(201).json({ status: 'ok', data: project })
  } catch (error) {
    next(error)
  }
})

projectsRouter.patch('/:id', requirePermission('projects.manage'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const allowed = await canAccessProject(request.auth!, id)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const parsed = updateProjectSchema.parse(request.body)
    const project = await prisma.project.update({
      where: { id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.priority !== undefined ? { priority: parsed.priority } : {}),
        ...(parsed.startDate !== undefined ? { startDate: parsed.startDate } : {}),
        ...(parsed.targetDate !== undefined ? { targetDate: parsed.targetDate } : {}),
        ...(parsed.status === ProjectStatus.ARCHIVED
          ? { archivedAt: new Date() }
          : parsed.status
            ? { archivedAt: null }
            : {}),
      },
    })

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'PROJECT_UPDATED',
      entityType: 'Project',
      entityId: project.id,
      details: { updatedFields: Object.keys(parsed) },
      request,
    })

    response.status(200).json({ status: 'ok', data: project })
  } catch (error) {
    next(error)
  }
})

projectsRouter.post('/:id/archive', requirePermission('projects.manage'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const allowed = await canAccessProject(request.auth!, id)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const project = await prisma.project.update({
      where: { id },
      data: {
        status: ProjectStatus.ARCHIVED,
        archivedAt: new Date(),
      },
    })

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'PROJECT_ARCHIVED',
      entityType: 'Project',
      entityId: id,
      request,
    })

    response.status(200).json({ status: 'ok', data: project })
  } catch (error) {
    next(error)
  }
})

projectsRouter.post('/:id/members', requirePermission('projects.manage'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const allowed = await canAccessProject(request.auth!, id)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const parsed = addMemberSchema.parse(request.body)
    const member = await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: id, userId: parsed.userId } },
      update: {
        projectRole: parsed.projectRole,
        allocationPercent: parsed.allocationPercent,
      },
      create: {
        projectId: id,
        userId: parsed.userId,
        projectRole: parsed.projectRole,
        allocationPercent: parsed.allocationPercent,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, jobTitle: true } },
      },
    })

    response.status(201).json({ status: 'ok', data: member })
  } catch (error) {
    next(error)
  }
})

projectsRouter.delete(
  '/:id/members/:userId',
  requirePermission('projects.manage'),
  async (request, response, next) => {
    try {
      const id = getParam(request.params.id)
      const userId = getParam(request.params.userId, 'userId')
      const allowed = await canAccessProject(request.auth!, id)
      if (!allowed) throw forbidden('You do not have access to this project.')

      await prisma.projectMember.delete({
        where: { projectId_userId: { projectId: id, userId } },
      })

      response.status(200).json({ status: 'ok', message: 'Member removed from project.' })
    } catch (error) {
      next(error)
    }
  },
)
