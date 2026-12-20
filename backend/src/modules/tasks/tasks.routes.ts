import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import {
  buildPaginationMeta,
  getParam,
  paginationQuerySchema,
} from '../../shared/pagination.js'
import { badRequest, conflict, forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  requirePermission,
} from '../../middleware/auth.js'
import { createNotification } from '../../shared/notifications.js'
import {
  DependencyType,
  NotificationType,
  Priority,
  ReviewDecision,
  ReviewEntityType,
  TaskStatus,
  TaskType,
} from '../../generated/prisma/index.js'

const taskListQuerySchema = paginationQuerySchema.extend({
  projectId: z.string().uuid().optional(),
  moduleId: z.string().uuid().optional(),
  assigneeId: z.string().uuid().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  type: z.nativeEnum(TaskType).optional(),
  overdueOnly: z.coerce.boolean().optional(),
})

const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  moduleId: z.string().uuid().nullable().optional(),
  parentTaskId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional(),
  type: z.nativeEnum(TaskType).default(TaskType.FEATURE),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  estimatedHours: z.coerce.number().min(0).max(1000).default(0),
  blockerReason: z.string().trim().max(500).nullable().optional(),
})

const updateTaskSchema = z.object({
  moduleId: z.string().uuid().nullable().optional(),
  parentTaskId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  type: z.nativeEnum(TaskType).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  estimatedHours: z.coerce.number().min(0).max(1000).optional(),
  actualHours: z.coerce.number().min(0).max(5000).optional(),
  blockerReason: z.string().trim().max(500).nullable().optional(),
})

const dependencySchema = z.object({
  dependsOnTaskId: z.string().uuid(),
  type: z.nativeEnum(DependencyType).default(DependencyType.BLOCKS),
})

const commentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
})

const reviewSchema = z.object({
  decision: z.nativeEnum(ReviewDecision),
  comments: z.string().trim().max(2000).optional(),
})

async function generateTaskKey(projectId: string): Promise<string> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { code: true },
  })
  if (!project) throw notFound('Project not found.')
  const prefix = project.code.split('-')[0] || project.code.slice(0, 4)
  const existing = await prisma.task.findMany({
    where: { taskKey: { startsWith: `${prefix}-` } },
    select: { taskKey: true },
  })
  let maxNum = 0
  for (const row of existing) {
    const suffix = row.taskKey.slice(prefix.length + 1)
    const num = Number.parseInt(suffix, 10)
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num
    }
  }
  return `${prefix}-${maxNum + 1}`
}

async function wouldCreateCycle(taskId: string, dependsOnTaskId: string): Promise<boolean> {
  if (taskId === dependsOnTaskId) return true
  const visited = new Set<string>()
  const stack = [dependsOnTaskId]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (current === taskId) return true
    if (visited.has(current)) continue
    visited.add(current)

    const edges = await prisma.taskDependency.findMany({
      where: { taskId: current },
      select: { dependsOnTaskId: true },
    })
    for (const edge of edges) {
      stack.push(edge.dependsOnTaskId)
    }
  }
  return false
}

export const tasksRouter = Router()
tasksRouter.use(authenticate)

tasksRouter.get('/', requirePermission('tasks.read'), async (request, response, next) => {
  try {
    const query = taskListQuerySchema.parse(request.query)
    const accessibleIds = await getAccessibleProjectIds(request.auth!)

    if (query.projectId && accessibleIds !== null && !accessibleIds.includes(query.projectId)) {
      throw forbidden('You do not have access to this project.')
    }

    const now = new Date()
    const where = {
      ...(query.projectId
        ? { projectId: query.projectId }
        : accessibleIds !== null
          ? { projectId: { in: accessibleIds } }
          : {}),
      ...(query.moduleId ? { moduleId: query.moduleId } : {}),
      ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.overdueOnly
        ? {
            dueDate: { lt: now },
            status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' as const } },
              { taskKey: { contains: query.search, mode: 'insensitive' as const } },
              { description: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [total, tasks] = await prisma.$transaction([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: [{ updatedAt: 'desc' }],
        include: {
          project: { select: { id: true, code: true, name: true } },
          module: { select: { id: true, name: true } },
          assignee: { select: { id: true, fullName: true, email: true } },
          reporter: { select: { id: true, fullName: true, email: true } },
          _count: {
            select: {
              subtasks: true,
              comments: true,
              dependencies: true,
              evidence: true,
              workLogs: true,
            },
          },
        },
      }),
    ])

    response.status(200).json({
      status: 'ok',
      data: tasks,
      meta: buildPaginationMeta(query.page, query.limit, total),
    })
  } catch (error) {
    next(error)
  }
})

tasksRouter.get('/:id', requirePermission('tasks.read'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, code: true, name: true } },
        module: { select: { id: true, name: true } },
        parentTask: { select: { id: true, taskKey: true, title: true } },
        subtasks: {
          select: { id: true, taskKey: true, title: true, status: true, priority: true },
        },
        assignee: { select: { id: true, fullName: true, email: true, jobTitle: true } },
        reporter: { select: { id: true, fullName: true, email: true } },
        dependencies: {
          include: {
            dependsOnTask: { select: { id: true, taskKey: true, title: true, status: true } },
          },
        },
        dependents: {
          include: {
            task: { select: { id: true, taskKey: true, title: true, status: true } },
          },
        },
        comments: {
          include: { author: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: 'asc' },
        },
        reviews: {
          include: { reviewer: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        evidence: {
          select: {
            id: true,
            title: true,
            type: true,
            originalName: true,
            externalUrl: true,
            createdAt: true,
          },
        },
      },
    })
    if (!task) throw notFound('Task not found.')

    const allowed = await canAccessProject(request.auth!, task.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    response.status(200).json({ status: 'ok', data: task })
  } catch (error) {
    next(error)
  }
})

tasksRouter.post('/', requirePermission('tasks.write'), async (request, response, next) => {
  try {
    const parsed = createTaskSchema.parse(request.body)
    const allowed = await canAccessProject(request.auth!, parsed.projectId)
    if (!allowed) throw forbidden('You do not have access to this project.')

    const taskKey = await generateTaskKey(parsed.projectId)
    const task = await prisma.task.create({
      data: {
        projectId: parsed.projectId,
        moduleId: parsed.moduleId ?? null,
        parentTaskId: parsed.parentTaskId ?? null,
        taskKey,
        title: parsed.title,
        description: parsed.description ?? null,
        type: parsed.type,
        status: parsed.status,
        priority: parsed.priority,
        assigneeId: parsed.assigneeId ?? null,
        reporterId: request.auth!.userId,
        dueDate: parsed.dueDate ?? null,
        estimatedHours: parsed.estimatedHours,
        blockerReason: parsed.blockerReason ?? null,
        completedAt: parsed.status === TaskStatus.DONE ? new Date() : null,
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        module: { select: { id: true, name: true } },
        assignee: { select: { id: true, fullName: true, email: true } },
      },
    })

    if (task.assigneeId && task.assigneeId !== request.auth!.userId) {
      await createNotification({
        userId: task.assigneeId,
        type: NotificationType.TASK_ASSIGNED,
        title: `Assigned to ${task.taskKey}`,
        message: `You were assigned "${task.title}" in ${task.project.name}.`,
        linkUrl: '/tasks',
      })
    }

    response.status(201).json({ status: 'ok', data: task })
  } catch (error) {
    next(error)
  }
})

tasksRouter.patch('/:id', requirePermission('tasks.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.task.findUnique({
      where: { id },
      include: { project: { select: { name: true, ownerId: true } } },
    })
    if (!existing) throw notFound('Task not found.')

    const allowed = await canAccessProject(request.auth!, existing.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    const parsed = updateTaskSchema.parse(request.body)
    if (parsed.parentTaskId === id) {
      throw badRequest('A task cannot be its own parent.')
    }

    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...(parsed.moduleId !== undefined ? { moduleId: parsed.moduleId } : {}),
        ...(parsed.parentTaskId !== undefined ? { parentTaskId: parsed.parentTaskId } : {}),
        ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description } : {}),
        ...(parsed.type !== undefined ? { type: parsed.type } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.priority !== undefined ? { priority: parsed.priority } : {}),
        ...(parsed.assigneeId !== undefined ? { assigneeId: parsed.assigneeId } : {}),
        ...(parsed.dueDate !== undefined ? { dueDate: parsed.dueDate } : {}),
        ...(parsed.estimatedHours !== undefined ? { estimatedHours: parsed.estimatedHours } : {}),
        ...(parsed.actualHours !== undefined ? { actualHours: parsed.actualHours } : {}),
        ...(parsed.blockerReason !== undefined ? { blockerReason: parsed.blockerReason } : {}),
        ...(parsed.status === TaskStatus.DONE && existing.status !== TaskStatus.DONE
          ? { completedAt: new Date() }
          : parsed.status && parsed.status !== TaskStatus.DONE
            ? { completedAt: null }
            : {}),
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        module: { select: { id: true, name: true } },
        assignee: { select: { id: true, fullName: true, email: true } },
      },
    })

    if (
      parsed.assigneeId &&
      parsed.assigneeId !== existing.assigneeId &&
      parsed.assigneeId !== request.auth!.userId
    ) {
      await createNotification({
        userId: parsed.assigneeId,
        type: NotificationType.TASK_ASSIGNED,
        title: `Assigned to ${updated.taskKey}`,
        message: `You were assigned "${updated.title}".`,
        linkUrl: '/tasks',
      })
    }

    if (parsed.status === TaskStatus.BLOCKED && existing.status !== TaskStatus.BLOCKED) {
      await createNotification({
        userId: existing.project.ownerId,
        type: NotificationType.BLOCKER_ALERT,
        title: `Task ${updated.taskKey} is blocked`,
        message: parsed.blockerReason ?? `"${updated.title}" was marked as blocked.`,
        linkUrl: '/tasks',
      })
    }

    if (parsed.status === TaskStatus.IN_REVIEW && existing.status !== TaskStatus.IN_REVIEW) {
      await createNotification({
        userId: existing.reporterId,
        type: NotificationType.REVIEW_REQUESTED,
        title: `Review requested on ${updated.taskKey}`,
        message: `"${updated.title}" is ready for review.`,
        linkUrl: '/tasks',
      })
    }

    response.status(200).json({ status: 'ok', data: updated })
  } catch (error) {
    next(error)
  }
})

tasksRouter.delete('/:id', requirePermission('tasks.delete'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.task.findUnique({ where: { id } })
    if (!existing) throw notFound('Task not found.')

    const allowed = await canAccessProject(request.auth!, existing.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    await prisma.task.delete({ where: { id } })
    response.status(200).json({ status: 'ok', message: 'Task deleted.' })
  } catch (error) {
    next(error)
  }
})

tasksRouter.post('/:id/dependencies', requirePermission('tasks.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const parsed = dependencySchema.parse(request.body)

    const [task, target] = await Promise.all([
      prisma.task.findUnique({ where: { id } }),
      prisma.task.findUnique({ where: { id: parsed.dependsOnTaskId } }),
    ])
    if (!task || !target) throw notFound('Task or dependency target not found.')

    const allowed = await canAccessProject(request.auth!, task.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    const createsCycle = await wouldCreateCycle(id, parsed.dependsOnTaskId)
    if (createsCycle) {
      throw conflict('Adding this dependency would create a circular dependency chain.')
    }

    const dep = await prisma.taskDependency.create({
      data: {
        taskId: id,
        dependsOnTaskId: parsed.dependsOnTaskId,
        type: parsed.type,
      },
      include: {
        dependsOnTask: { select: { id: true, taskKey: true, title: true, status: true } },
      },
    })

    response.status(201).json({ status: 'ok', data: dep })
  } catch (error) {
    next(error)
  }
})

tasksRouter.delete(
  '/:id/dependencies/:depId',
  requirePermission('tasks.write'),
  async (request, response, next) => {
    try {
      const id = getParam(request.params.id)
      const depId = getParam(request.params.depId, 'depId')
      const task = await prisma.task.findUnique({ where: { id } })
      if (!task) throw notFound('Task not found.')
      const allowed = await canAccessProject(request.auth!, task.projectId)
      if (!allowed) throw forbidden('You do not have access to this task.')

      await prisma.taskDependency.delete({ where: { id: depId } })
      response.status(200).json({ status: 'ok', message: 'Dependency removed.' })
    } catch (error) {
      next(error)
    }
  },
)

tasksRouter.post('/:id/comments', requirePermission('tasks.read'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const task = await prisma.task.findUnique({ where: { id } })
    if (!task) throw notFound('Task not found.')
    const allowed = await canAccessProject(request.auth!, task.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    const parsed = commentSchema.parse(request.body)
    const comment = await prisma.taskComment.create({
      data: {
        taskId: id,
        authorId: request.auth!.userId,
        body: parsed.body,
      },
      include: {
        author: { select: { id: true, fullName: true, email: true } },
      },
    })

    response.status(201).json({ status: 'ok', data: comment })
  } catch (error) {
    next(error)
  }
})

tasksRouter.post('/:id/reviews', requirePermission('reviews.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const task = await prisma.task.findUnique({ where: { id } })
    if (!task) throw notFound('Task not found.')
    const allowed = await canAccessProject(request.auth!, task.projectId)
    if (!allowed) throw forbidden('You do not have access to this task.')

    const parsed = reviewSchema.parse(request.body)
    const review = await prisma.review.create({
      data: {
        entityType: ReviewEntityType.TASK,
        taskId: id,
        reviewerId: request.auth!.userId,
        decision: parsed.decision,
        comments: parsed.comments ?? null,
        reviewedAt: parsed.decision !== ReviewDecision.PENDING ? new Date() : null,
      },
      include: {
        reviewer: { select: { id: true, fullName: true, email: true } },
      },
    })

    if (task.assigneeId && task.assigneeId !== request.auth!.userId) {
      await createNotification({
        userId: task.assigneeId,
        type: NotificationType.REVIEW_COMPLETED,
        title: `Review ${parsed.decision.replace('_', ' ')} on ${task.taskKey}`,
        message: parsed.comments ?? `${request.auth!.fullName} submitted a review.`,
        linkUrl: '/tasks',
      })
    }

    response.status(201).json({ status: 'ok', data: review })
  } catch (error) {
    next(error)
  }
})
