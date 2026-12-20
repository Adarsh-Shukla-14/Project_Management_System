import type { RequestHandler } from 'express'
import { prisma } from '../shared/prisma.js'
import { extractSessionToken } from '../shared/cookies.js'
import { hashSessionToken } from '../shared/password.js'
import { forbidden, unauthorized } from '../shared/http-error.js'

export interface AuthContext {
  userId: string
  sessionId: string
  email: string
  fullName: string
  isOwner: boolean
  roles: string[]
  permissions: string[]
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext
  }
}

export const authenticate: RequestHandler = async (request, _response, next) => {
  try {
    const rawToken = extractSessionToken(request)
    if (!rawToken) {
      next(unauthorized('Authentication is required.'))
      return
    }

    const tokenHash = hashSessionToken(rawToken)
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: {
              include: {
                role: {
                  include: {
                    rolePermissions: {
                      include: {
                        permission: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined)
      }
      next(unauthorized('Session has expired or is invalid.'))
      return
    }

    if (!session.user.isActive) {
      next(unauthorized('This user account is deactivated.'))
      return
    }

    const roles = new Set<string>()
    const permissions = new Set<string>()

    for (const userRole of session.user.userRoles) {
      roles.add(userRole.role.name)
      for (const rp of userRole.role.rolePermissions) {
        permissions.add(rp.permission.key)
      }
    }

    request.auth = {
      userId: session.user.id,
      sessionId: session.id,
      email: session.user.email,
      fullName: session.user.fullName,
      isOwner: session.user.isOwner,
      roles: Array.from(roles),
      permissions: Array.from(permissions),
    }

    next()
  } catch (error) {
    next(error)
  }
}

export function isAdmin(auth: AuthContext): boolean {
  return auth.roles.includes('ADMIN')
}

export function hasPermission(auth: AuthContext, permissionKey: string): boolean {
  return isAdmin(auth) || auth.permissions.includes(permissionKey)
}

export function requirePermission(permissionKey: string): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      next(unauthorized())
      return
    }
    if (!hasPermission(request.auth, permissionKey)) {
      next(forbidden(`Missing required permission: ${permissionKey}`))
      return
    }
    next()
  }
}

export function requireRole(...allowedRoles: string[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      next(unauthorized())
      return
    }
    const matches = request.auth.roles.some((role) => allowedRoles.includes(role))
    if (!matches) {
      next(forbidden('You do not have the required role for this action.'))
      return
    }
    next()
  }
}

export async function canAccessProject(
  auth: AuthContext,
  projectId: string,
): Promise<boolean> {
  if (isAdmin(auth)) {
    return true
  }
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      ownerId: true,
      members: {
        where: { userId: auth.userId },
        select: { id: true },
      },
    },
  })
  if (!project) {
    return false
  }
  return project.ownerId === auth.userId || project.members.length > 0
}

export async function getAccessibleProjectIds(auth: AuthContext): Promise<string[] | null> {
  if (isAdmin(auth)) {
    return null // null means unrestricted (all projects)
  }
  const memberships = await prisma.project.findMany({
    where: {
      OR: [
        { ownerId: auth.userId },
        { members: { some: { userId: auth.userId } } },
      ],
    },
    select: { id: true },
  })
  return memberships.map((m) => m.id)
}
