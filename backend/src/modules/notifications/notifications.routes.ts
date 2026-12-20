import { Router } from 'express'
import { prisma } from '../../shared/prisma.js'
import { getParam } from '../../shared/pagination.js'
import { forbidden, notFound } from '../../shared/http-error.js'
import { authenticate } from '../../middleware/auth.js'
import { NotificationType, TaskStatus } from '../../generated/prisma/index.js'

export const notificationsRouter = Router()
notificationsRouter.use(authenticate)

notificationsRouter.get('/', async (request, response, next) => {
  try {
    const unreadOnly = request.query.unreadOnly === 'true'
    const [items, unreadCount] = await prisma.$transaction([
      prisma.notification.findMany({
        where: {
          userId: request.auth!.userId,
          ...(unreadOnly ? { isRead: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.notification.count({
        where: { userId: request.auth!.userId, isRead: false },
      }),
    ])

    response.status(200).json({
      status: 'ok',
      data: {
        unreadCount,
        notifications: items,
      },
    })
  } catch (error) {
    next(error)
  }
})

notificationsRouter.patch('/:id/read', async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.notification.findUnique({ where: { id } })
    if (!existing) throw notFound('Notification not found.')
    if (existing.userId !== request.auth!.userId) {
      throw forbidden('Cannot modify another user notification.')
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    })
    response.status(200).json({ status: 'ok', data: updated })
  } catch (error) {
    next(error)
  }
})

notificationsRouter.post('/read-all', async (request, response, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { userId: request.auth!.userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    })
    response.status(200).json({
      status: 'ok',
      data: { updatedCount: result.count },
    })
  } catch (error) {
    next(error)
  }
})

notificationsRouter.post('/scan-reminders', async (request, response, next) => {
  try {
    const now = new Date()
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 3600 * 1000)
    const myTasks = await prisma.task.findMany({
      where: {
        assigneeId: request.auth!.userId,
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        dueDate: { lte: inThreeDays },
      },
      select: { id: true, taskKey: true, title: true, dueDate: true, status: true },
    })

    let createdCount = 0
    for (const task of myTasks) {
      if (!task.dueDate) continue
      const isOverdue = task.dueDate < now
      const type = isOverdue ? NotificationType.OVERDUE : NotificationType.DUE_SOON
      const title = isOverdue
        ? `Overdue: ${task.taskKey}`
        : `Due soon: ${task.taskKey}`

      const duplicate = await prisma.notification.findFirst({
        where: {
          userId: request.auth!.userId,
          type,
          title,
          createdAt: { gte: new Date(now.getTime() - 24 * 3600 * 1000) },
        },
      })
      if (!duplicate) {
        await prisma.notification.create({
          data: {
            userId: request.auth!.userId,
            type,
            title,
            message: isOverdue
              ? `"${task.title}" passed its due date.`
              : `"${task.title}" is due within 3 days.`,
            linkUrl: '/tasks',
          },
        })
        createdCount += 1
      }
    }

    response.status(200).json({
      status: 'ok',
      data: { scannedTasks: myTasks.length, remindersCreated: createdCount },
    })
  } catch (error) {
    next(error)
  }
})
