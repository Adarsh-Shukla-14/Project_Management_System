import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/index.js'
import { hashPassword } from '../src/shared/password.js'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const PERMISSIONS = [
  { key: 'users.read', module: 'users', description: 'View team users' },
  { key: 'users.manage', module: 'users', description: 'Create, edit, and assign roles to users' },
  { key: 'projects.read', module: 'projects', description: 'View accessible projects' },
  { key: 'projects.create', module: 'projects', description: 'Create new projects' },
  { key: 'projects.manage', module: 'projects', description: 'Edit, archive, and manage project members' },
  { key: 'tasks.read', module: 'tasks', description: 'View modules and tasks' },
  { key: 'tasks.write', module: 'tasks', description: 'Create and update modules and tasks' },
  { key: 'tasks.delete', module: 'tasks', description: 'Delete modules and tasks' },
  { key: 'worklogs.write', module: 'worklogs', description: 'Log daily work and time entries' },
  { key: 'evidence.read', module: 'evidence', description: 'View and download authorized evidence' },
  { key: 'evidence.write', module: 'evidence', description: 'Upload and link task evidence' },
  { key: 'github.read', module: 'github', description: 'View GitHub repositories and activity' },
  { key: 'github.manage', module: 'github', description: 'Register repositories and record activity' },
  { key: 'knowledge.read', module: 'knowledge', description: 'View skills and learning resources' },
  { key: 'knowledge.manage', module: 'knowledge', description: 'Manage skill catalog and shared resources' },
  { key: 'reports.read', module: 'reports', description: 'View project and workload analytics' },
  { key: 'reviews.write', module: 'reviews', description: 'Submit code/task/evidence reviews' },
  { key: 'settings.manage', module: 'settings', description: 'Manage platform settings' },
  { key: 'audit.read', module: 'audit', description: 'View system audit logs' },
] as const

const ALL_PERMISSION_KEYS = PERMISSIONS.map((permission) => permission.key)

const ROLE_DEFINITIONS = [
  {
    name: 'ADMIN',
    description: 'Full platform administration and project visibility',
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    name: 'TEAM_LEAD',
    description: 'Manage projects, tasks, reviews, workload, and team coordination',
    permissions: [
      'users.read', 'projects.read', 'projects.create', 'projects.manage',
      'tasks.read', 'tasks.write', 'tasks.delete', 'worklogs.write',
      'evidence.read', 'evidence.write', 'github.read', 'github.manage',
      'knowledge.read', 'knowledge.manage', 'reports.read', 'reviews.write',
    ],
  },
  {
    name: 'DEVELOPER',
    description: 'Deliver tasks, log work, attach evidence, and track GitHub references',
    permissions: [
      'users.read', 'projects.read', 'tasks.read', 'tasks.write',
      'worklogs.write', 'evidence.read', 'evidence.write',
      'github.read', 'github.manage', 'knowledge.read', 'reports.read',
    ],
  },
  {
    name: 'TESTER',
    description: 'Review deliverables, file bugs, attach test reports, and verify quality',
    permissions: [
      'users.read', 'projects.read', 'tasks.read', 'tasks.write',
      'worklogs.write', 'evidence.read', 'evidence.write',
      'github.read', 'knowledge.read', 'reports.read', 'reviews.write',
    ],
  },
] as const

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Required environment setting is missing: ${name}`)
  return value
}

function validatePassword(password: string): void {
  if (password.length < 12) {
    throw new Error('Administrator password must contain at least 12 characters.')
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw new Error('Password must include lowercase, uppercase, number, and symbol characters.')
  }
}

async function main(): Promise<void> {
  if (process.env.BOOTSTRAP_TARGET !== 'hosted') {
    throw new Error('Refusing to run: BOOTSTRAP_TARGET must explicitly equal hosted.')
  }

  const connectionString = requiredEnvironment('DATABASE_URL')
  const expectedHost = requiredEnvironment('BOOTSTRAP_EXPECTED_DB_HOST')
  const password = requiredEnvironment('BOOTSTRAP_ADMIN_PASSWORD')

  const databaseUrl = new URL(connectionString)

  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('The supplied database URL is not a PostgreSQL connection URL.')
  }

  if (!databaseUrl.hostname.endsWith('.neon.tech') ||
      databaseUrl.hostname !== expectedHost) {
    throw new Error('Database hostname verification failed. No database changes were made.')
  }

  if (['localhost', '127.0.0.1', '::1', 'host.docker.internal'].includes(databaseUrl.hostname)) {
    throw new Error('Local database connections are prohibited by this utility.')
  }

  validatePassword(password)

  const terminal = createInterface({ input: stdin, output: stdout })

  try {
    console.log('\nHOSTED ADMINISTRATOR BOOTSTRAP')
    console.log('Verified database provider: Neon PostgreSQL')
    console.log('Verified database hostname:', databaseUrl.hostname)
    console.log('The existing development seed will NOT be executed.\n')

    const email = (await terminal.question('Administrator email: ')).trim().toLowerCase()
    const fullName = (await terminal.question('Administrator full name: ')).trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('A valid administrator email address is required.')
    }

    if (fullName.length < 2 || fullName.length > 100) {
      throw new Error('Administrator full name must contain 2–100 characters.')
    }

    const confirmation = await terminal.question(
      '\nType CREATE HOSTED ADMIN to authorize these database changes: ',
    )

    if (confirmation !== 'CREATE HOSTED ADMIN') {
      throw new Error('Confirmation did not match. No database changes were made.')
    }

    const adapter = new PrismaPg({ connectionString })
    const prisma = new PrismaClient({ adapter })

    try {
      await prisma.$transaction(async (tx) => {
        const existingUser = await tx.user.findUnique({ where: { email } })
        if (existingUser) {
          throw new Error('This email already exists. No account was overwritten.')
        }

        const permissionMap = new Map<string, string>()

        for (const permission of PERMISSIONS) {
          const record = await tx.permission.upsert({
            where: { key: permission.key },
            update: {
              module: permission.module,
              description: permission.description,
            },
            create: { ...permission },
          })
          permissionMap.set(permission.key, record.id)
        }

        const roleMap = new Map<string, string>()

        for (const roleDefinition of ROLE_DEFINITIONS) {
          const role = await tx.role.upsert({
            where: { name: roleDefinition.name },
            update: {
              description: roleDefinition.description,
              isSystem: true,
            },
            create: {
              name: roleDefinition.name,
              description: roleDefinition.description,
              isSystem: true,
            },
          })

          roleMap.set(roleDefinition.name, role.id)

          for (const permissionKey of roleDefinition.permissions) {
            const permissionId = permissionMap.get(permissionKey)
            if (!permissionId) {
              throw new Error(`Missing permission definition: ${permissionKey}`)
            }

            await tx.rolePermission.upsert({
              where: {
                roleId_permissionId: {
                  roleId: role.id,
                  permissionId,
                },
              },
              update: {},
              create: { roleId: role.id, permissionId },
            })
          }
        }

        const adminRoleId = roleMap.get('ADMIN')
        if (!adminRoleId) throw new Error('ADMIN role initialization failed.')

        const passwordHash = await hashPassword(password)

        const user = await tx.user.create({
          data: {
            email,
            fullName,
            passwordHash,
            isActive: true,
            isOwner: true,
          },
        })

        await tx.userRole.create({
          data: {
            userId: user.id,
            roleId: adminRoleId,
          },
        })
      }, { maxWait: 10000, timeout: 30000 })
    } finally {
      await prisma.$disconnect()
    }

    console.log('\nHosted administrator created successfully.')
    console.log('Email:', email)
    console.log('Role: ADMIN')
    console.log('Owner status: true')
    console.log('No development demo data was seeded.')
  } finally {
    terminal.close()
    process.env.BOOTSTRAP_ADMIN_PASSWORD = ''
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error'
  console.error('\nBootstrap stopped:', message)
  process.exitCode = 1
})
