import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../../shared/password.js'
import {
  clearSessionCookie,
  extractSessionToken,
  setSessionCookie,
} from '../../shared/cookies.js'
import { badRequest, conflict, forbidden, unauthorized } from '../../shared/http-error.js'
import { authenticate } from '../../middleware/auth.js'
import { recordAudit } from '../../shared/audit.js'
import { env } from '../../config/env.js'

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(200),
})

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  displayName: z.string().trim().max(80).nullable().optional(),
  jobTitle: z.string().trim().max(120).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  experienceYears: z.coerce.number().min(0).max(60).optional(),
  weeklyCapacityHours: z.coerce.number().min(1).max(80).optional(),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
})

const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(200),
  fullName: z.string().trim().min(2).max(120),
  jobTitle: z.string().trim().max(120).optional(),
})

async function buildSafeUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      displayName: true,
      jobTitle: true,
      bio: true,
      experienceYears: true,
      weeklyCapacityHours: true,
      isActive: true,
      isOwner: true,
      lastLoginAt: true,
      createdAt: true,
      userRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
    },
  })
  if (!user) return null
  const roles = new Set<string>()
  const permissions = new Set<string>()
  for (const ur of user.userRoles) {
    roles.add(ur.role.name)
    for (const rp of ur.role.rolePermissions) {
      permissions.add(rp.permission.key)
    }
  }
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    displayName: user.displayName,
    jobTitle: user.jobTitle,
    bio: user.bio,
    experienceYears: user.experienceYears,
    weeklyCapacityHours: user.weeklyCapacityHours,
    isActive: user.isActive,
    isOwner: user.isOwner,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles: Array.from(roles),
    permissions: Array.from(permissions),
  }
}

export const authRouter = Router()

authRouter.post('/login', async (request, response, next) => {
  try {
    const parsed = loginSchema.parse(request.body)
    const email = parsed.email.toLowerCase()

    const user = await prisma.user.findUnique({ where: { email } })
    if (!user || !user.isActive) {
      throw unauthorized('Invalid email or password.')
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash)
    if (!valid) {
      throw unauthorized('Invalid email or password.')
    }

    const rawToken = generateSessionToken()
    const tokenHash = hashSessionToken(rawToken)
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 3600 * 1000)

    await prisma.$transaction([
      prisma.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
          userAgent: request.headers['user-agent']?.slice(0, 500) ?? null,
          ipAddress: request.ip ?? null,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
    ])

    setSessionCookie(response, rawToken, expiresAt)
    await recordAudit({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      request,
    })

    const safeUser = await buildSafeUser(user.id)
    response.status(200).json({
      status: 'ok',
      data: {
        user: safeUser,
        expiresAt: expiresAt.toISOString(),
      },
    })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/register', async (request, response, next) => {
  try {
    if (!env.ALLOW_PUBLIC_REGISTRATION) {
      throw forbidden('Public registration is disabled.')
    }

    const parsed = registerSchema.parse(request.body)
    const email = parsed.email.toLowerCase()

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw conflict('An account with this email already exists.')
    }

    const developerRole = await prisma.role.findUnique({
      where: { name: 'DEVELOPER' },
    })
    if (!developerRole) {
      throw badRequest('Default role is not configured. Run database seed first.')
    }

    const passwordHash = await hashPassword(parsed.password)
    const rawToken = generateSessionToken()
    const tokenHash = hashSessionToken(rawToken)
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 3600 * 1000)

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: parsed.fullName,
          jobTitle: parsed.jobTitle ?? null,
          isActive: true,
        },
      })
      await tx.userRole.create({
        data: {
          userId: created.id,
          roleId: developerRole.id,
        },
      })
      await tx.session.create({
        data: {
          userId: created.id,
          tokenHash,
          expiresAt,
          userAgent: request.headers['user-agent']?.slice(0, 500) ?? null,
          ipAddress: request.ip ?? null,
        },
      })
      return created
    })

    setSessionCookie(response, rawToken, expiresAt)
    await recordAudit({
      actorId: user.id,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      request,
    })

    const safeUser = await buildSafeUser(user.id)
    response.status(201).json({
      status: 'ok',
      data: {
        user: safeUser,
        expiresAt: expiresAt.toISOString(),
      },
    })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/logout', async (request, response, next) => {
  try {
    const rawToken = extractSessionToken(request)
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken)
      const session = await prisma.session.findUnique({ where: { tokenHash } })
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined)
        await recordAudit({
          actorId: session.userId,
          action: 'AUTH_LOGOUT',
          entityType: 'User',
          entityId: session.userId,
          request,
        })
      }
    }
    clearSessionCookie(response)
    response.status(200).json({ status: 'ok', message: 'Signed out successfully.' })
  } catch (error) {
    next(error)
  }
})

authRouter.get('/me', authenticate, async (request, response, next) => {
  try {
    const safeUser = await buildSafeUser(request.auth!.userId)
    if (!safeUser) {
      throw unauthorized()
    }
    response.status(200).json({ status: 'ok', data: { user: safeUser } })
  } catch (error) {
    next(error)
  }
})

authRouter.patch('/profile', authenticate, async (request, response, next) => {
  try {
    const parsed = updateProfileSchema.parse(request.body)
    await prisma.user.update({
      where: { id: request.auth!.userId },
      data: {
        ...(parsed.fullName !== undefined ? { fullName: parsed.fullName } : {}),
        ...(parsed.displayName !== undefined ? { displayName: parsed.displayName } : {}),
        ...(parsed.jobTitle !== undefined ? { jobTitle: parsed.jobTitle } : {}),
        ...(parsed.bio !== undefined ? { bio: parsed.bio } : {}),
        ...(parsed.experienceYears !== undefined
          ? { experienceYears: parsed.experienceYears }
          : {}),
        ...(parsed.weeklyCapacityHours !== undefined
          ? { weeklyCapacityHours: parsed.weeklyCapacityHours }
          : {}),
      },
    })
    const safeUser = await buildSafeUser(request.auth!.userId)
    response.status(200).json({ status: 'ok', data: { user: safeUser } })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/change-password', authenticate, async (request, response, next) => {
  try {
    const parsed = changePasswordSchema.parse(request.body)
    const user = await prisma.user.findUnique({ where: { id: request.auth!.userId } })
    if (!user) throw unauthorized()

    const valid = await verifyPassword(parsed.currentPassword, user.passwordHash)
    if (!valid) {
      throw badRequest('Current password is incorrect.')
    }

    const newHash = await hashPassword(parsed.newPassword)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      // Revoke all other sessions
      prisma.session.deleteMany({
        where: { userId: user.id, id: { not: request.auth!.sessionId } },
      }),
    ])

    await recordAudit({
      actorId: user.id,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      request,
    })

    response.status(200).json({
      status: 'ok',
      message: 'Password updated successfully.',
    })
  } catch (error) {
    next(error)
  }
})
