import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import { getParam } from '../../shared/pagination.js'
import { forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  requirePermission,
} from '../../middleware/auth.js'
import { ModuleStatus, TaskStatus } from '../../generated/prisma/index.js'

const createModuleSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  status: z.nativeEnum(ModuleStatus).default(ModuleStatus.PLANNED),
  orderIndex: z.coerce.number().int().min(0).default(0),
  startDate: z.coerce.date().nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
})

const updateModuleSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  status: z.nativeEnum(ModuleStatus).optional(),
  orderIndex: z.coerce.number().int().min(0).optional(),
  startDate: z.coerce.date().nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
})

export const modulesRouter = Router()
modulesRouter.use(authenticate)

modulesRouter.get('/', requirePermission('tasks.read'), async (request, response, next) => {
  try {
    const projectId =
      typeof request.query.projectId === 'string' && request.query.projectId.length > 0
        ? request.query.projectId
        : undefined
    const status =
      typeof request.query.status === 'string' && request.query.status.length > 0
        ? (request.query.status as ModuleStatus)
        : undefined

    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    if (projectId && accessibleIds !== null && !accessibleIds.includes(projectId)) {
      throw forbidden('You do not have access to this project.')
    }

    const modules = await prisma.module.findMany({
      where: {
        ...(projectId
          ? { projectId }
          : accessibleIds !== null
            ? { projectId: { in: accessibleIds } }
            : {}),
        ...(status ? { status } : {}),
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        tasks: {
          select: { id: true, status: true, estimatedHours: true, actualHours: true },
        },
      },
      orderBy: [{ project: { code: 'asc' } }, { orderIndex: 'asc' }, { name: 'asc' }],
    })

    const data = modules.map((m) => {
      const totalTasks = m.tasks.length
      const doneTasks = m.tasks.filter((t) => t.status === TaskStatus.DONE).length
      const blockedTasks = m.tasks.filter((t) => t.status === TaskStatus.BLOCKED).length
      return {
        id: m.id,
        projectId: m.projectId,
        project: m.project,
        name: m.name,
        description: m.description,
        status: m.status,
        orderIndex: m.orderIndex,
        startDate: m.startDate,
        targetDate: m.targetDate,
        stats: {
          totalTasks,
          doneTasks,
          blockedTasks,
          progressPercent:
            totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
          estimatedHours: m.tasks.reduce((s, t) => s + t.estimatedHours, 0),
          actualHours: m.tasks.reduce((s, t) => s + t.actualHours, 0),
        },
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      }
    })

    response.status(200).json({ status: 'ok', data })
  } catch (error) {
    next(error)
  }
})

modulesRouter.post('/', requirePermission('tasks.write'), async (request, response, next) => {
  try {
    const parsed = createModuleSchema.parse(request.body)
    const allowed = await canAccessProject(request.auth!, parsed.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const created = await prisma.module.create({
      data: {
        projectId: parsed.projectId,
        name: parsed.name,
        description: parsed.description ?? null,
        status: parsed.status,
        orderIndex: parsed.orderIndex,
        startDate: parsed.startDate ?? null,
        targetDate: parsed.targetDate ?? null,
      },
      include: { project: { select: { id: true, code: true, name: true } } },
    })

    response.status(201).json({ status: 'ok', data: created })
  } catch (error) {
    next(error)
  }
})

modulesRouter.patch('/:id', requirePermission('tasks.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.module.findUnique({ where: { id } })
    if (!existing) throw notFound('Module not found.')

    const allowed = await canAccessProject(request.auth!, existing.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const parsed = updateModuleSchema.parse(request.body)
    const updated = await prisma.module.update({
      where: { id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.orderIndex !== undefined ? { orderIndex: parsed.orderIndex } : {}),
        ...(parsed.startDate !== undefined ? { startDate: parsed.startDate } : {}),
        ...(parsed.targetDate !== undefined ? { targetDate: parsed.targetDate } : {}),
      },
    })

    response.status(200).json({ status: 'ok', data: updated })
  } catch (error) {
    next(error)
  }
})

modulesRouter.delete('/:id', requirePermission('tasks.delete'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.module.findUnique({ where: { id } })
    if (!existing) throw notFound('Module not found.')

    const allowed = await canAccessProject(request.auth!, existing.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    await prisma.module.delete({ where: { id } })
    response.status(200).json({ status: 'ok', message: 'Module deleted.' })
  } catch (error) {
    next(error)
  }
})
