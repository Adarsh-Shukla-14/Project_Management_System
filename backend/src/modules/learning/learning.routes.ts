import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import { getParam } from '../../shared/pagination.js'
import { forbidden, notFound } from '../../shared/http-error.js'
import { authenticate } from '../../middleware/auth.js'
import { LearningStatus } from '../../generated/prisma/index.js'

const createLearningSchema = z.object({
  track: z.string().trim().min(2).max(120).default('Backend Engineering'),
  topic: z.string().trim().min(2).max(180),
  concept: z.string().trim().min(2).max(400),
  status: z.nativeEnum(LearningStatus).default(LearningStatus.NOT_STARTED),
  hoursSpent: z.coerce.number().min(0).max(500).default(0),
  progressPercent: z.coerce.number().int().min(0).max(100).default(0),
  exercises: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(4000).optional(),
  skillsAcquired: z.array(z.string().trim().min(1).max(60)).default([]),
  resourceUrl: z.string().trim().url().max(500).optional(),
  orderIndex: z.coerce.number().int().min(0).default(0),
})

const updateLearningSchema = z.object({
  track: z.string().trim().min(2).max(120).optional(),
  topic: z.string().trim().min(2).max(180).optional(),
  concept: z.string().trim().min(2).max(400).optional(),
  status: z.nativeEnum(LearningStatus).optional(),
  hoursSpent: z.coerce.number().min(0).max(500).optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
  exercises: z.string().trim().max(2000).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  skillsAcquired: z.array(z.string().trim().min(1).max(60)).optional(),
  resourceUrl: z.string().trim().url().max(500).nullable().optional(),
  orderIndex: z.coerce.number().int().min(0).optional(),
})

/**
 * Personal Backend Learning Journey API.
 * Strictly scoped to request.auth.userId and intentionally separate
 * from team performance metrics.
 */
export const learningRouter = Router()
learningRouter.use(authenticate)

learningRouter.get('/', async (request, response, next) => {
  try {
    const records = await prisma.learningRecord.findMany({
      where: { userId: request.auth!.userId },
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    })

    const totalTopics = records.length
    const completedTopics = records.filter((r) => r.status === LearningStatus.COMPLETED).length
    const inProgressTopics = records.filter(
      (r) => r.status === LearningStatus.IN_PROGRESS || r.status === LearningStatus.PRACTICING,
    ).length
    const totalHours = records.reduce((s, r) => s + r.hoursSpent, 0)
    const overallProgressPercent =
      totalTopics > 0
        ? Math.round(records.reduce((s, r) => s + r.progressPercent, 0) / totalTopics)
        : 0
    const skillsSet = new Set<string>()
    for (const r of records) {
      for (const skill of r.skillsAcquired) {
        skillsSet.add(skill)
      }
    }

    response.status(200).json({
      status: 'ok',
      data: {
        privacyNote:
          'Personal learning records belong strictly to you and are never included in employee work performance metrics.',
        summary: {
          totalTopics,
          completedTopics,
          inProgressTopics,
          notStartedTopics: totalTopics - completedTopics - inProgressTopics,
          totalHours: Math.round(totalHours * 10) / 10,
          overallProgressPercent,
          skillsAcquired: Array.from(skillsSet),
        },
        records,
      },
    })
  } catch (error) {
    next(error)
  }
})

learningRouter.post('/', async (request, response, next) => {
  try {
    const parsed = createLearningSchema.parse(request.body)
    const progressPercent =
      parsed.status === LearningStatus.COMPLETED ? 100 : parsed.progressPercent

    const record = await prisma.learningRecord.create({
      data: {
        userId: request.auth!.userId,
        track: parsed.track,
        topic: parsed.topic,
        concept: parsed.concept,
        status: parsed.status,
        hoursSpent: parsed.hoursSpent,
        progressPercent,
        exercises: parsed.exercises ?? null,
        notes: parsed.notes ?? null,
        skillsAcquired: parsed.skillsAcquired,
        resourceUrl: parsed.resourceUrl ?? null,
        isPersonalRoadmap: true,
        orderIndex: parsed.orderIndex,
        completedAt: parsed.status === LearningStatus.COMPLETED ? new Date() : null,
      },
    })

    response.status(201).json({ status: 'ok', data: record })
  } catch (error) {
    next(error)
  }
})

learningRouter.patch('/:id', async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.learningRecord.findUnique({ where: { id } })
    if (!existing) throw notFound('Learning record not found.')
    if (existing.userId !== request.auth!.userId) {
      throw forbidden('Personal learning records can only be edited by their owner.')
    }

    const parsed = updateLearningSchema.parse(request.body)
    const nextStatus = parsed.status ?? existing.status
    const nextProgress =
      nextStatus === LearningStatus.COMPLETED
        ? 100
        : parsed.progressPercent ?? existing.progressPercent

    const updated = await prisma.learningRecord.update({
      where: { id },
      data: {
        ...(parsed.track !== undefined ? { track: parsed.track } : {}),
        ...(parsed.topic !== undefined ? { topic: parsed.topic } : {}),
        ...(parsed.concept !== undefined ? { concept: parsed.concept } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.hoursSpent !== undefined ? { hoursSpent: parsed.hoursSpent } : {}),
        progressPercent: nextProgress,
        ...(parsed.exercises !== undefined ? { exercises: parsed.exercises } : {}),
        ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
        ...(parsed.skillsAcquired !== undefined ? { skillsAcquired: parsed.skillsAcquired } : {}),
        ...(parsed.resourceUrl !== undefined ? { resourceUrl: parsed.resourceUrl } : {}),
        ...(parsed.orderIndex !== undefined ? { orderIndex: parsed.orderIndex } : {}),
        completedAt:
          nextStatus === LearningStatus.COMPLETED
            ? existing.completedAt ?? new Date()
            : null,
      },
    })

    response.status(200).json({ status: 'ok', data: updated })
  } catch (error) {
    next(error)
  }
})

learningRouter.delete('/:id', async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const existing = await prisma.learningRecord.findUnique({ where: { id } })
    if (!existing) throw notFound('Learning record not found.')
    if (existing.userId !== request.auth!.userId) {
      throw forbidden('Personal learning records can only be deleted by their owner.')
    }

    await prisma.learningRecord.delete({ where: { id } })
    response.status(200).json({ status: 'ok', message: 'Learning topic removed.' })
  } catch (error) {
    next(error)
  }
})
