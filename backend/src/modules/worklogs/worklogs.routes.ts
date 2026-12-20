import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import {
  buildPaginationMeta,
  getParam,
  paginationQuerySchema,
} from '../../shared/pagination.js'
import { forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  isAdmin,
  requirePermission,
} from '../../middleware/auth.js'

const createWorkLogSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid().nullable().optional(),
  workDate: z.coerce.date(),
  hoursSpent: z.coerce.number().positive().max(24),
  summary: z.string().trim().min(3).max(2000),
  progressPercent: z.coerce.number().int().min(0).max(100).nullable().optional(),
  blockers: z.string().trim().max(1000).nullable().optional(),
})

const createTimeEntrySchema = z.object({
  taskId: z.string().uuid(),
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().nullable().optional(),
  durationMinutes: z.coerce.number().int().positive().max(1440),
  description: z.string().trim().max(1000).optional(),
})

const listQuerySchema = paginationQuerySchema.extend({
  projectId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  taskId: z.string().uuid().optional(),
})

export const workLogsRouter = Router()
workLogsRouter.use(authenticate)

workLogsRouter.get('/', requirePermission('projects.read'), async (request, response, next) => {
  try {
    const query = listQuerySchema.parse(request.query)
    const accessibleIds = await getAccessibleProjectIds(request.auth!)

    if (query.projectId && accessibleIds !== null && !accessibleIds.includes(query.projectId)) {
      throw forbidden('You do not have access to this project.')
    }

    const where = {
      ...(query.projectId
        ? { projectId: query.projectId }
        : accessibleIds !== null
          ? { projectId: { in: accessibleIds } }
          : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.taskId ? { taskId: query.taskId } : {}),
      ...(query.search
        ? {
            OR: [
              { summary: { contains: query.search, mode: 'insensitive' as const } },
              { blockers: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [total, logs] = await prisma.$transaction([
      prisma.workLog.count({ where }),
      prisma.workLog.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          project: { select: { id: true, code: true, name: true } },
          task: { select: { id: true, taskKey: true, title: true } },
        },
      }),
    ])

    const totalHours = logs.reduce((s, l) => s + l.hoursSpent, 0)
    response.status(200).json({
      status: 'ok',
      data: logs,
      meta: {
        ...buildPaginationMeta(query.page, query.limit, total),
        pageTotalHours: Math.round(totalHours * 10) / 10,
      },
    })
  } catch (error) {
    next(error)
  }
})

workLogsRouter.post('/', requirePermission('worklogs.write'), async (request, response, next) => {
  try {
    const parsed = createWorkLogSchema.parse(request.body)
    const allowed = await canAccessProject(request.auth!, parsed.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const log = await prisma.$transaction(async (tx) => {
      const created = await tx.workLog.create({
        data: {
          userId: request.auth!.userId,
          projectId: parsed.projectId,
          taskId: parsed.taskId ?? null,
          workDate: parsed.workDate,
          hoursSpent: parsed.hoursSpent,
          summary: parsed.summary,
          progressPercent: parsed.progressPercent ?? null,
          blockers: parsed.blockers ?? null,
        },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          project: { select: { id: true, code: true, name: true } },
          task: { select: { id: true, taskKey: true, title: true } },
        },
      })

      if (parsed.taskId) {
        await tx.task.update({
          where: { id: parsed.taskId },
          data: {
            actualHours: { increment: parsed.hoursSpent },
          },
        })
      }
      return created
    })

    response.status(201).json({ status: 'ok', data: log })
  } catch (error) {
    next(error)
  }
})

workLogsRouter.delete('/:id', requirePermission('worklogs.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.workLog.findUnique({ where: { id } })
    if (!existing) throw notFound('Work log not found.')

    if (existing.userId !== request.auth!.userId && !isAdmin(request.auth!)) {
      throw forbidden('You can only delete your own work logs.')
    }

    await prisma.$transaction(async (tx) => {
      await tx.workLog.delete({ where: { id } })
      if (existing.taskId) {
        const task = await tx.task.findUnique({ where: { id: existing.taskId } })
        if (task) {
          await tx.task.update({
            where: { id: existing.taskId },
            data: { actualHours: Math.max(0, task.actualHours - existing.hoursSpent) },
          })
        }
      }
    })

    response.status(200).json({ status: 'ok', message: 'Work log deleted.' })
  } catch (error) {
    next(error)
  }
})

workLogsRouter.get('/time-entries', requirePermission('projects.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const entries = await prisma.timeEntry.findMany({
      where:
        accessibleIds !== null
          ? { task: { projectId: { in: accessibleIds } } }
          : {},
      orderBy: { startedAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        task: {
          select: {
            id: true,
            taskKey: true,
            title: true,
            project: { select: { id: true, code: true, name: true } },
          },
        },
      },
    })
    response.status(200).json({ status: 'ok', data: entries })
  } catch (error) {
    next(error)
  }
})

workLogsRouter.post('/time-entries', requirePermission('worklogs.write'), async (request, response, next) => {
  try {
    const parsed = createTimeEntrySchema.parse(request.body)
    const task = await prisma.task.findUnique({ where: { id: parsed.taskId } })
    if (!task) throw notFound('Task not found.')

    const allowed = await canAccessProject(request.auth!, task.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    const entry = await prisma.timeEntry.create({
      data: {
        userId: request.auth!.userId,
        taskId: parsed.taskId,
        startedAt: parsed.startedAt,
        endedAt: parsed.endedAt ?? null,
        durationMinutes: parsed.durationMinutes,
        description: parsed.description ?? null,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        task: { select: { id: true, taskKey: true, title: true } },
      },
    })

    response.status(201).json({ status: 'ok', data: entry })
  } catch (error) {
    next(error)
  }
})
