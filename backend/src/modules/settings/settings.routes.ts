import { Router } from 'express'
import { z } from 'zod'
import { Prisma } from '../../generated/prisma/index.js'
import { prisma } from '../../shared/prisma.js'
import { authenticate, requirePermission } from '../../middleware/auth.js'
import { recordAudit } from '../../shared/audit.js'

const updateThresholdsSchema = z.object({
  underUtilizedMax: z.coerce.number().int().min(10).max(80),
  balancedMax: z.coerce.number().int().min(40).max(120),
  overallocatedThreshold: z.coerce.number().int().min(80).max(200),
})

const updatePreferencesSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  defaultWeeklyCapacityHours: z.coerce.number().min(1).max(80),
  evidenceMaxSizeMb: z.coerce.number().int().min(1).max(50),
})

export const settingsRouter = Router()
settingsRouter.use(authenticate)

settingsRouter.get('/', async (_req, res, next) => {
  try {
    const settings = await prisma.systemSetting.findMany({
      orderBy: { key: 'asc' },
    })
    res.status(200).json({ status: 'ok', data: settings })
  } catch (error) {
    next(error)
  }
})

settingsRouter.put(
  '/workload-thresholds',
  requirePermission('settings.manage'),
  async (request, response, next) => {
    try {
      const parsed = updateThresholdsSchema.parse(request.body)
      const setting = await prisma.systemSetting.upsert({
        where: { key: 'workload.thresholds' },
        update: { value: parsed as unknown as Prisma.InputJsonValue },
        create: {
          key: 'workload.thresholds',
          value: parsed as unknown as Prisma.InputJsonValue,
          description: 'Configurable capacity utilization indicator thresholds (%).',
        },
      })
      await recordAudit({
        actorId: request.auth!.userId,
        action: 'SETTINGS_UPDATED',
        entityType: 'SystemSetting',
        entityId: 'workload.thresholds',
        details: parsed,
        request,
      })
      response.status(200).json({ status: 'ok', data: setting })
    } catch (error) {
      next(error)
    }
  },
)

settingsRouter.put(
  '/preferences',
  requirePermission('settings.manage'),
  async (request, response, next) => {
    try {
      const parsed = updatePreferencesSchema.parse(request.body)
      const setting = await prisma.systemSetting.upsert({
        where: { key: 'platform.preferences' },
        update: { value: parsed as unknown as Prisma.InputJsonValue },
        create: {
          key: 'platform.preferences',
          value: parsed as unknown as Prisma.InputJsonValue,
          description: 'General workspace defaults and evidence upload policy.',
        },
      })
      await recordAudit({
        actorId: request.auth!.userId,
        action: 'SETTINGS_UPDATED',
        entityType: 'SystemSetting',
        entityId: 'platform.preferences',
        details: parsed,
        request,
      })
      response.status(200).json({ status: 'ok', data: setting })
    } catch (error) {
      next(error)
    }
  },
)

settingsRouter.get('/audit-logs', requirePermission('audit.read'), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    res.status(200).json({ status: 'ok', data: logs })
  } catch (error) {
    next(error)
  }
})
