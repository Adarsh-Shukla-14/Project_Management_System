import type { Request } from 'express'
import { Prisma } from '../generated/prisma/index.js'
import { prisma } from './prisma.js'

interface AuditParams {
  actorId?: string | null
  action: string
  entityType: string
  entityId?: string | null
  details?: Record<string, unknown>
  request?: Request
}

export async function recordAudit(params: AuditParams): Promise<void> {
  try {
    const ipAddress = params.request?.ip ?? null
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: params.details
          ? (params.details as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        ipAddress,
      },
    })
  } catch (error) {
    // Do not break user flows if audit write fails, but log loudly.
    console.error('Failed to record audit log:', error)
  }
}
