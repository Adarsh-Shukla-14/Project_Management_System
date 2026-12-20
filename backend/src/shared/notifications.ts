import type { NotificationType } from '../generated/prisma/index.js'
import { prisma } from './prisma.js'

interface CreateNotificationInput {
  userId: string
  type: NotificationType
  title: string
  message: string
  linkUrl?: string
}

export async function createNotification(
  input: CreateNotificationInput,
): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        linkUrl: input.linkUrl ?? null,
      },
    })
  } catch (error) {
    console.error('Failed to create notification:', error)
  }
}
