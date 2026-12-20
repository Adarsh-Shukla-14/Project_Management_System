import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import { hashPassword } from '../../shared/password.js'
import {
  buildPaginationMeta,
  getParam,
  paginationQuerySchema,
} from '../../shared/pagination.js'
import { conflict, notFound } from '../../shared/http-error.js'
import { authenticate, requirePermission } from '../../middleware/auth.js'
import { recordAudit } from '../../shared/audit.js'
import { ProficiencyLevel } from '../../generated/prisma/index.js'

const createUserSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(200),
  fullName: z.string().trim().min(2).max(120),
  displayName: z.string().trim().max(80).optional(),
  jobTitle: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(1000).optional(),
  experienceYears: z.coerce.number().min(0).max(60).default(0),
  weeklyCapacityHours: z.coerce.number().min(1).max(80).default(40),
  roles: z.array(z.string().trim().min(1)).min(1).default(['DEVELOPER']),
})

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  displayName: z.string().trim().max(80).nullable().optional(),
  jobTitle: z.string().trim().max(120).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  experienceYears: z.coerce.number().min(0).max(60).optional(),
  weeklyCapacityHours: z.coerce.number().min(1).max(80).optional(),
  isActive: z.boolean().optional(),
  roles: z.array(z.string().trim().min(1)).min(1).optional(),
})

const upsertAvailabilitySchema = z.object({
  weekStart: z.coerce.date(),
  availableHours: z.coerce.number().min(0).max(80),
  leaveHours: z.coerce.number().min(0).max(80).default(0),
  notes: z.string().trim().max(500).nullable().optional(),
})

const upsertMemberSkillSchema = z.object({
  skillId: z.string().uuid(),
  proficiency: z.nativeEnum(ProficiencyLevel),
  yearsExperience: z.coerce.number().min(0).max(50).default(0),
  notes: z.string().trim().max(500).nullable().optional(),
})

function normalizeMonday(date: Date): Date {
  const day = date.getUTCDay()
  const diff = date.getUTCDate() - day + (day === 0 ? -6 : 1)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), diff))
}

export const usersRouter = Router()
usersRouter.use(authenticate)

usersRouter.get('/roles', requirePermission('users.read'), async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      orderBy: { name: 'asc' },
    })
    res.status(200).json({
      status: 'ok',
      data: roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        userCount: r._count.userRoles,
        permissions: r.rolePermissions.map((rp) => rp.permission.key),
      })),
    })
  } catch (error) {
    next(error)
  }
})

usersRouter.get('/', requirePermission('users.read'), async (request, response, next) => {
  try {
    const query = paginationQuerySchema.parse(request.query)
    const where = query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' as const } },
            { email: { contains: query.search, mode: 'insensitive' as const } },
            { jobTitle: { contains: query.search, mode: 'insensitive' as const } },
          ],
        }
      : {}

    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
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
          userRoles: { include: { role: true } },
          memberSkills: { include: { skill: true } },
          projectMemberships: {
            include: {
              project: { select: { id: true, code: true, name: true, status: true } },
            },
          },
          availabilities: {
            orderBy: { weekStart: 'desc' },
            take: 1,
          },
        },
      }),
    ])

    response.status(200).json({
      status: 'ok',
      data: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        displayName: u.displayName,
        jobTitle: u.jobTitle,
        bio: u.bio,
        experienceYears: u.experienceYears,
        weeklyCapacityHours: u.weeklyCapacityHours,
        isActive: u.isActive,
        isOwner: u.isOwner,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        roles: u.userRoles.map((ur) => ur.role.name),
        skills: u.memberSkills.map((ms) => ({
          id: ms.id,
          skillId: ms.skillId,
          name: ms.skill.name,
          category: ms.skill.category,
          proficiency: ms.proficiency,
          yearsExperience: ms.yearsExperience,
        })),
        projects: u.projectMemberships.map((pm) => ({
          id: pm.project.id,
          code: pm.project.code,
          name: pm.project.name,
          status: pm.project.status,
          projectRole: pm.projectRole,
          allocationPercent: pm.allocationPercent,
        })),
        latestAvailability: u.availabilities[0] ?? null,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    })
  } catch (error) {
    next(error)
  }
})

usersRouter.get('/:id', requirePermission('users.read'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const user = await prisma.user.findUnique({
      where: { id },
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
        userRoles: { include: { role: true } },
        memberSkills: { include: { skill: true } },
        availabilities: { orderBy: { weekStart: 'desc' }, take: 8 },
        projectMemberships: {
          include: {
            project: { select: { id: true, code: true, name: true, status: true } },
          },
        },
      },
    })
    if (!user) throw notFound('User not found.')

    response.status(200).json({
      status: 'ok',
      data: {
        ...user,
        roles: user.userRoles.map((ur) => ur.role.name),
      },
    })
  } catch (error) {
    next(error)
  }
})

usersRouter.post('/', requirePermission('users.manage'), async (request, response, next) => {
  try {
    const parsed = createUserSchema.parse(request.body)
    const email = parsed.email.toLowerCase()

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) throw conflict('A user with this email already exists.')

    const roleRecords = await prisma.role.findMany({
      where: { name: { in: parsed.roles } },
    })
    const passwordHash = await hashPassword(parsed.password)

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: parsed.fullName,
          displayName: parsed.displayName ?? null,
          jobTitle: parsed.jobTitle ?? null,
          bio: parsed.bio ?? null,
          experienceYears: parsed.experienceYears,
          weeklyCapacityHours: parsed.weeklyCapacityHours,
          isActive: true,
        },
      })
      for (const role of roleRecords) {
        await tx.userRole.create({
          data: { userId: created.id, roleId: role.id },
        })
      }
      return created
    })

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      details: { email: user.email, roles: roleRecords.map((r) => r.name) },
      request,
    })

    response.status(201).json({
      status: 'ok',
      data: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roles: roleRecords.map((r) => r.name),
      },
    })
  } catch (error) {
    next(error)
  }
})

usersRouter.patch('/:id', requirePermission('users.manage'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const parsed = updateUserSchema.parse(request.body)

    const existing = await prisma.user.findUnique({ where: { id } })
    if (!existing) throw notFound('User not found.')

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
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
          ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
        },
      })

      if (parsed.roles) {
        const roles = await tx.role.findMany({
          where: { name: { in: parsed.roles } },
        })
        await tx.userRole.deleteMany({ where: { userId: id } })
        for (const role of roles) {
          await tx.userRole.create({ data: { userId: id, roleId: role.id } })
        }
      }
    })

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      details: { updatedFields: Object.keys(parsed) },
      request,
    })

    response.status(200).json({ status: 'ok', message: 'User updated successfully.' })
  } catch (error) {
    next(error)
  }
})

usersRouter.post('/:id/availability', authenticate, async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const canEdit =
      request.auth!.userId === id ||
      request.auth!.roles.includes('ADMIN') ||
      request.auth!.roles.includes('TEAM_LEAD')
    if (!canEdit) {
      response.status(403).json({
        status: 'error',
        message: 'You can only update your own availability.',
      })
      return
    }

    const parsed = upsertAvailabilitySchema.parse(request.body)
    const weekStart = normalizeMonday(parsed.weekStart)

    const availability = await prisma.availability.upsert({
      where: { userId_weekStart: { userId: id, weekStart } },
      update: {
        availableHours: parsed.availableHours,
        leaveHours: parsed.leaveHours,
        notes: parsed.notes ?? null,
      },
      create: {
        userId: id,
        weekStart,
        availableHours: parsed.availableHours,
        leaveHours: parsed.leaveHours,
        notes: parsed.notes ?? null,
      },
    })

    response.status(200).json({ status: 'ok', data: availability })
  } catch (error) {
    next(error)
  }
})

usersRouter.post('/:id/skills', authenticate, async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const canEdit =
      request.auth!.userId === id ||
      request.auth!.roles.includes('ADMIN') ||
      request.auth!.roles.includes('TEAM_LEAD')
    if (!canEdit) {
      response.status(403).json({
        status: 'error',
        message: 'You can only update your own skills.',
      })
      return
    }

    const parsed = upsertMemberSkillSchema.parse(request.body)
    const skill = await prisma.memberSkill.upsert({
      where: { userId_skillId: { userId: id, skillId: parsed.skillId } },
      update: {
        proficiency: parsed.proficiency,
        yearsExperience: parsed.yearsExperience,
        notes: parsed.notes ?? null,
      },
      create: {
        userId: id,
        skillId: parsed.skillId,
        proficiency: parsed.proficiency,
        yearsExperience: parsed.yearsExperience,
        notes: parsed.notes ?? null,
      },
      include: { skill: true },
    })

    response.status(200).json({ status: 'ok', data: skill })
  } catch (error) {
    next(error)
  }
})
