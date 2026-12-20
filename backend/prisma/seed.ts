import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  PrismaClient,
  ProjectStatus,
  Priority,
  ModuleStatus,
  TaskStatus,
  TaskType,
  DependencyType,
  SkillCategory,
  ProficiencyLevel,
  EvidenceType,
  GitHubActivityType,
  LearningStatus,
  LearningResourceType,
  NotificationType,
} from '../src/generated/prisma/index.js'
import { hashPassword } from '../src/shared/password.js'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is required to run the seed script.')
}

const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

const PERMISSIONS: Array<{ key: string; module: string; description: string }> = [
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
]

const ROLE_DEFINITIONS: Array<{
  name: string
  description: string
  permissions: string[]
}> = [
  {
    name: 'ADMIN',
    description: 'Full platform administration and project visibility',
    permissions: PERMISSIONS.map((p) => p.key),
  },
  {
    name: 'TEAM_LEAD',
    description: 'Manage projects, tasks, reviews, workload, and team coordination',
    permissions: [
      'users.read',
      'projects.read',
      'projects.create',
      'projects.manage',
      'tasks.read',
      'tasks.write',
      'tasks.delete',
      'worklogs.write',
      'evidence.read',
      'evidence.write',
      'github.read',
      'github.manage',
      'knowledge.read',
      'knowledge.manage',
      'reports.read',
      'reviews.write',
    ],
  },
  {
    name: 'DEVELOPER',
    description: 'Deliver tasks, log work, attach evidence, and track GitHub references',
    permissions: [
      'users.read',
      'projects.read',
      'tasks.read',
      'tasks.write',
      'worklogs.write',
      'evidence.read',
      'evidence.write',
      'github.read',
      'github.manage',
      'knowledge.read',
      'reports.read',
    ],
  },
  {
    name: 'TESTER',
    description: 'Review deliverables, file bugs, attach test reports, and verify quality',
    permissions: [
      'users.read',
      'projects.read',
      'tasks.read',
      'tasks.write',
      'worklogs.write',
      'evidence.read',
      'evidence.write',
      'github.read',
      'knowledge.read',
      'reports.read',
      'reviews.write',
    ],
  },
]

function daysFromNow(offset: number): Date {
  const date = new Date()
  date.setUTCHours(12, 0, 0, 0)
  date.setUTCDate(date.getUTCDate() + offset)
  return date
}

function getMondayOfCurrentWeek(): Date {
  const now = new Date()
  const day = now.getUTCDay()
  const diff = now.getUTCDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), diff))
  return monday
}

async function seed() {
  console.log('Seeding Multi-Project Management Platform database...')

  // 1. Permissions & Roles
  const permissionMap = new Map<string, string>()
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: { module: perm.module, description: perm.description },
      create: perm,
    })
    permissionMap.set(perm.key, record.id)
  }

  const roleMap = new Map<string, string>()
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: { description: roleDef.description, isSystem: true },
      create: {
        name: roleDef.name,
        description: roleDef.description,
        isSystem: true,
      },
    })
    roleMap.set(roleDef.name, role.id)

    for (const permKey of roleDef.permissions) {
      const permissionId = permissionMap.get(permKey)
      if (!permissionId) continue
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      })
    }
  }

  // 2. Default demo users (local development only)
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD ?? 'DevPass!2026'
  const passwordHash = await hashPassword(defaultPassword)

  const usersSpec = [
    {
      email: 'admin@platform.local',
      fullName: 'Adarsh Kumar',
      displayName: 'Adarsh',
      jobTitle: 'Platform Owner & Engineer',
      bio: 'Owns platform architecture and backend engineering learning track.',
      experienceYears: 4,
      weeklyCapacityHours: 40,
      isOwner: true,
      roles: ['ADMIN', 'DEVELOPER'],
    },
    {
      email: 'lead@platform.local',
      fullName: 'Priya Nair',
      displayName: 'Priya',
      jobTitle: 'Engineering Team Lead',
      bio: 'Coordinates delivery, architecture reviews, and capacity planning.',
      experienceYears: 7,
      weeklyCapacityHours: 36,
      isOwner: false,
      roles: ['TEAM_LEAD'],
    },
    {
      email: 'dev@platform.local',
      fullName: 'Rohan Verma',
      displayName: 'Rohan',
      jobTitle: 'Full-Stack Developer',
      bio: 'Builds API endpoints, React interfaces, and database integrations.',
      experienceYears: 3,
      weeklyCapacityHours: 40,
      isOwner: false,
      roles: ['DEVELOPER'],
    },
    {
      email: 'qa@platform.local',
      fullName: 'Maya Singh',
      displayName: 'Maya',
      jobTitle: 'QA & Automation Engineer',
      bio: 'Maintains integration test suites, bug triage, and verification evidence.',
      experienceYears: 4,
      weeklyCapacityHours: 32,
      isOwner: false,
      roles: ['TESTER'],
    },
  ]

  const userMap = new Map<string, string>()
  for (const spec of usersSpec) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        fullName: spec.fullName,
        displayName: spec.displayName,
        jobTitle: spec.jobTitle,
        bio: spec.bio,
        experienceYears: spec.experienceYears,
        weeklyCapacityHours: spec.weeklyCapacityHours,
        isOwner: spec.isOwner,
      },
      create: {
        email: spec.email,
        passwordHash,
        fullName: spec.fullName,
        displayName: spec.displayName,
        jobTitle: spec.jobTitle,
        bio: spec.bio,
        experienceYears: spec.experienceYears,
        weeklyCapacityHours: spec.weeklyCapacityHours,
        isOwner: spec.isOwner,
        isActive: true,
      },
    })
    userMap.set(spec.email, user.id)

    for (const roleName of spec.roles) {
      const roleId = roleMap.get(roleName)
      if (!roleId) continue
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId },
      })
    }
  }

  const adminId = userMap.get('admin@platform.local')!
  const leadId = userMap.get('lead@platform.local')!
  const devId = userMap.get('dev@platform.local')!
  const qaId = userMap.get('qa@platform.local')!

  // 3. System Settings (configurable workload thresholds)
  await prisma.systemSetting.upsert({
    where: { key: 'workload.thresholds' },
    update: {},
    create: {
      key: 'workload.thresholds',
      value: {
        underUtilizedMax: 50,
        balancedMax: 85,
        overallocatedThreshold: 100,
      },
      description:
        'Configurable capacity utilization indicator thresholds (%). Never used as productivity scores.',
    },
  })

  await prisma.systemSetting.upsert({
    where: { key: 'platform.preferences' },
    update: {},
    create: {
      key: 'platform.preferences',
      value: {
        organizationName: 'Engineering Operations Platform',
        defaultWeeklyCapacityHours: 40,
        evidenceMaxSizeMb: 10,
      },
      description: 'General workspace defaults and evidence upload policy.',
    },
  })

  // 4. Skills catalog & Member skills
  const skillsSpec: Array<{ name: string; category: SkillCategory; description: string }> = [
    { name: 'TypeScript', category: SkillCategory.BACKEND, description: 'Strict static typing across frontend and backend' },
    { name: 'Node.js & Express', category: SkillCategory.BACKEND, description: 'REST APIs, middleware pipelines, and async I/O' },
    { name: 'PostgreSQL', category: SkillCategory.DATABASE, description: 'Relational modeling, indexing, transactions, and tuning' },
    { name: 'Prisma ORM', category: SkillCategory.DATABASE, description: 'Schema design, migrations, and type-safe queries' },
    { name: 'React', category: SkillCategory.FRONTEND, description: 'Component architecture, hooks, routing, and forms' },
    { name: 'Vitest & Supertest', category: SkillCategory.TESTING, description: 'Unit, component, and API integration testing' },
    { name: 'Docker', category: SkillCategory.DEVOPS, description: 'Containerized local environments and Compose workflows' },
    { name: 'API Security', category: SkillCategory.SECURITY, description: 'Auth, RBAC, validation, headers, and safe file handling' },
  ]

  const skillMap = new Map<string, string>()
  for (const s of skillsSpec) {
    const skill = await prisma.skill.upsert({
      where: { name: s.name },
      update: { category: s.category, description: s.description },
      create: s,
    })
    skillMap.set(s.name, skill.id)
  }

  const memberSkillsSpec = [
    { userId: adminId, skill: 'TypeScript', level: ProficiencyLevel.INTERMEDIATE, years: 2 },
    { userId: adminId, skill: 'Node.js & Express', level: ProficiencyLevel.INTERMEDIATE, years: 1.5 },
    { userId: adminId, skill: 'PostgreSQL', level: ProficiencyLevel.BEGINNER, years: 1 },
    { userId: leadId, skill: 'API Security', level: ProficiencyLevel.EXPERT, years: 6 },
    { userId: leadId, skill: 'PostgreSQL', level: ProficiencyLevel.ADVANCED, years: 5 },
    { userId: devId, skill: 'React', level: ProficiencyLevel.ADVANCED, years: 3 },
    { userId: devId, skill: 'TypeScript', level: ProficiencyLevel.ADVANCED, years: 3 },
    { userId: qaId, skill: 'Vitest & Supertest', level: ProficiencyLevel.ADVANCED, years: 3.5 },
    { userId: qaId, skill: 'Docker', level: ProficiencyLevel.INTERMEDIATE, years: 2 },
  ]

  for (const ms of memberSkillsSpec) {
    const skillId = skillMap.get(ms.skill)!
    await prisma.memberSkill.upsert({
      where: { userId_skillId: { userId: ms.userId, skillId } },
      update: { proficiency: ms.level, yearsExperience: ms.years },
      create: {
        userId: ms.userId,
        skillId,
        proficiency: ms.level,
        yearsExperience: ms.years,
      },
    })
  }

  // 5. Weekly Availability
  const weekStart = getMondayOfCurrentWeek()
  for (const [email, avail] of [
    ['admin@platform.local', { availableHours: 40, leaveHours: 0, notes: 'Full week available' }],
    ['lead@platform.local', { availableHours: 36, leaveHours: 4, notes: 'Half-day planning workshop' }],
    ['dev@platform.local', { availableHours: 40, leaveHours: 0, notes: 'Focused on sprint tasks' }],
    ['qa@platform.local', { availableHours: 32, leaveHours: 8, notes: '1 day PTO on Friday' }],
  ] as const) {
    const userId = userMap.get(email)!
    await prisma.availability.upsert({
      where: { userId_weekStart: { userId, weekStart } },
      update: {
        availableHours: avail.availableHours,
        leaveHours: avail.leaveHours,
        notes: avail.notes,
      },
      create: {
        userId,
        weekStart,
        availableHours: avail.availableHours,
        leaveHours: avail.leaveHours,
        notes: avail.notes,
      },
    })
  }

  // 6. Projects
  const pmsProject = await prisma.project.upsert({
    where: { code: 'PMS-CORE' },
    update: {},
    create: {
      code: 'PMS-CORE',
      name: 'Engineering Operations Platform',
      description: 'Internal multi-project management, workload visibility, evidence tracking, and backend learning hub.',
      status: ProjectStatus.ACTIVE,
      priority: Priority.CRITICAL,
      startDate: daysFromNow(-21),
      targetDate: daysFromNow(30),
      ownerId: adminId,
    },
  })

  const portalProject = await prisma.project.upsert({
    where: { code: 'DEV-PORTAL' },
    update: {},
    create: {
      code: 'DEV-PORTAL',
      name: 'Client Delivery Portal',
      description: 'Customer-facing release notes, deliverable review checklists, and milestone tracker.',
      status: ProjectStatus.ACTIVE,
      priority: Priority.HIGH,
      startDate: daysFromNow(-14),
      targetDate: daysFromNow(45),
      ownerId: leadId,
    },
  })

  // Project Members
  const memberships = [
    { projectId: pmsProject.id, userId: adminId, projectRole: 'OWNER', allocationPercent: 60 },
    { projectId: pmsProject.id, userId: leadId, projectRole: 'LEAD', allocationPercent: 50 },
    { projectId: pmsProject.id, userId: devId, projectRole: 'DEVELOPER', allocationPercent: 70 },
    { projectId: pmsProject.id, userId: qaId, projectRole: 'TESTER', allocationPercent: 60 },
    { projectId: portalProject.id, userId: leadId, projectRole: 'OWNER', allocationPercent: 50 },
    { projectId: portalProject.id, userId: devId, projectRole: 'DEVELOPER', allocationPercent: 30 },
    { projectId: portalProject.id, userId: qaId, projectRole: 'TESTER', allocationPercent: 40 },
    { projectId: portalProject.id, userId: adminId, projectRole: 'OBSERVER', allocationPercent: 20 },
  ]
  for (const m of memberships) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: m.projectId, userId: m.userId } },
      update: {},
      create: m,
    })
  }

  // 7. Modules
  const modAuth = await prisma.module.upsert({
    where: { projectId_name: { projectId: pmsProject.id, name: 'Authentication & RBAC' } },
    update: {},
    create: {
      projectId: pmsProject.id,
      name: 'Authentication & RBAC',
      description: 'Opaque DB sessions, scrypt hashing, roles, and project-level access checks.',
      status: ModuleStatus.COMPLETED,
      orderIndex: 1,
      startDate: daysFromNow(-21),
      targetDate: daysFromNow(-7),
    },
  })

  const modCore = await prisma.module.upsert({
    where: { projectId_name: { projectId: pmsProject.id, name: 'Core Workspaces & Tasks' } },
    update: {},
    create: {
      projectId: pmsProject.id,
      name: 'Core Workspaces & Tasks',
      description: 'Projects, modules, subtasks, dependencies, comments, and blockers.',
      status: ModuleStatus.IN_PROGRESS,
      orderIndex: 2,
      startDate: daysFromNow(-7),
      targetDate: daysFromNow(10),
    },
  })

  const modEvidence = await prisma.module.upsert({
    where: { projectId_name: { projectId: pmsProject.id, name: 'Evidence & Reports' } },
    update: {},
    create: {
      projectId: pmsProject.id,
      name: 'Evidence & Reports',
      description: 'Secure local file uploads, GitHub manual references, and workload analytics.',
      status: ModuleStatus.PLANNED,
      orderIndex: 3,
      startDate: daysFromNow(5),
      targetDate: daysFromNow(25),
    },
  })

  const modPortalUI = await prisma.module.upsert({
    where: { projectId_name: { projectId: portalProject.id, name: 'Release Milestone UI' } },
    update: {},
    create: {
      projectId: portalProject.id,
      name: 'Release Milestone UI',
      description: 'Timeline view and deliverable approval flow for client stakeholders.',
      status: ModuleStatus.IN_PROGRESS,
      orderIndex: 1,
      startDate: daysFromNow(-10),
      targetDate: daysFromNow(14),
    },
  })

  // 8. Tasks
  const t1 = await prisma.task.upsert({
    where: { taskKey: 'PMS-1' },
    update: {},
    create: {
      projectId: pmsProject.id,
      moduleId: modAuth.id,
      taskKey: 'PMS-1',
      title: 'Implement opaque session authentication and scrypt hashing',
      description: 'Use Node crypto.scrypt for password hashes and SHA-256 hashed opaque tokens in PostgreSQL.',
      type: TaskType.FEATURE,
      status: TaskStatus.DONE,
      priority: Priority.CRITICAL,
      assigneeId: adminId,
      reporterId: leadId,
      dueDate: daysFromNow(-8),
      estimatedHours: 8,
      actualHours: 7.5,
      completedAt: daysFromNow(-8),
    },
  })

  const t2 = await prisma.task.upsert({
    where: { taskKey: 'PMS-2' },
    update: {},
    create: {
      projectId: pmsProject.id,
      moduleId: modCore.id,
      taskKey: 'PMS-2',
      title: 'Build task dependency graph and cycle prevention',
      description: 'Allow linking prerequisite tasks while rejecting circular dependency chains.',
      type: TaskType.FEATURE,
      status: TaskStatus.IN_PROGRESS,
      priority: Priority.HIGH,
      assigneeId: devId,
      reporterId: leadId,
      dueDate: daysFromNow(3),
      estimatedHours: 14,
      actualHours: 6,
    },
  })

  const t3 = await prisma.task.upsert({
    where: { taskKey: 'PMS-3' },
    update: {},
    create: {
      projectId: pmsProject.id,
      moduleId: modCore.id,
      taskKey: 'PMS-3',
      title: 'Verify project-level authorization boundaries with Supertest',
      description: 'Ensure non-members receive 403/404 on restricted project tasks and evidence.',
      type: TaskType.TESTING,
      status: TaskStatus.IN_REVIEW,
      priority: Priority.HIGH,
      assigneeId: qaId,
      reporterId: leadId,
      dueDate: daysFromNow(-1),
      estimatedHours: 10,
      actualHours: 8.5,
    },
  })

  const t4 = await prisma.task.upsert({
    where: { taskKey: 'PMS-4' },
    update: {},
    create: {
      projectId: pmsProject.id,
      moduleId: modEvidence.id,
      taskKey: 'PMS-4',
      title: 'Secure local file storage with MIME allowlist and checksum',
      description: 'Store uploads under storage/evidence outside public frontend assets.',
      type: TaskType.DEVOPS,
      status: TaskStatus.BLOCKED,
      priority: Priority.HIGH,
      assigneeId: adminId,
      reporterId: leadId,
      dueDate: daysFromNow(6),
      estimatedHours: 12,
      actualHours: 3,
      blockerReason: 'Awaiting final confirmation on allowed report archive formats.',
    },
  })

  const t5 = await prisma.task.upsert({
    where: { taskKey: 'PORT-1' },
    update: {},
    create: {
      projectId: portalProject.id,
      moduleId: modPortalUI.id,
      taskKey: 'PORT-1',
      title: 'Design responsive release milestone timeline',
      description: 'Include keyboard-accessible status indicators and filter controls.',
      type: TaskType.FEATURE,
      status: TaskStatus.IN_PROGRESS,
      priority: Priority.MEDIUM,
      assigneeId: devId,
      reporterId: leadId,
      dueDate: daysFromNow(5),
      estimatedHours: 16,
      actualHours: 4,
    },
  })

  await prisma.task.upsert({
    where: { taskKey: 'PORT-2' },
    update: {},
    create: {
      projectId: portalProject.id,
      moduleId: modPortalUI.id,
      parentTaskId: t5.id,
      taskKey: 'PORT-2',
      title: 'Add empty and error state views for milestone feed',
      description: 'Subtask covering graceful fallback states when no milestones exist.',
      type: TaskType.FEATURE,
      status: TaskStatus.TODO,
      priority: Priority.LOW,
      assigneeId: devId,
      reporterId: leadId,
      dueDate: daysFromNow(7),
      estimatedHours: 6,
      actualHours: 0,
    },
  })

  await prisma.taskDependency.upsert({
    where: { taskId_dependsOnTaskId: { taskId: t4.id, dependsOnTaskId: t1.id } },
    update: {},
    create: { taskId: t4.id, dependsOnTaskId: t1.id, type: DependencyType.BLOCKS },
  })
  await prisma.taskDependency.upsert({
    where: { taskId_dependsOnTaskId: { taskId: t3.id, dependsOnTaskId: t2.id } },
    update: {},
    create: { taskId: t3.id, dependsOnTaskId: t2.id, type: DependencyType.RELATES_TO },
  })

  // Seed one comment only if empty
  const existingComments = await prisma.taskComment.count({ where: { taskId: t2.id } })
  if (existingComments === 0) {
    await prisma.taskComment.create({
      data: {
        taskId: t2.id,
        authorId: leadId,
        body: 'Make sure we reject self-dependencies and multi-hop cycles before writing to PostgreSQL.',
      },
    })
  }

  // 9. Work Logs & Time Entries (idempotent via count check)
  if ((await prisma.workLog.count()) === 0) {
    await prisma.workLog.createMany({
      data: [
        {
          userId: adminId,
          projectId: pmsProject.id,
          taskId: t1.id,
          workDate: daysFromNow(-2),
          hoursSpent: 4,
          summary: 'Completed scrypt password utility, session hashing, and cookie helpers.',
          progressPercent: 100,
        },
        {
          userId: devId,
          projectId: pmsProject.id,
          taskId: t2.id,
          workDate: daysFromNow(-1),
          hoursSpent: 5.5,
          summary: 'Drafted DFS cycle check for task dependencies and wired Express route.',
          progressPercent: 55,
        },
        {
          userId: qaId,
          projectId: pmsProject.id,
          taskId: t3.id,
          workDate: daysFromNow(-1),
          hoursSpent: 4.5,
          summary: 'Authored Supertest RBAC matrix covering member and non-member access.',
          progressPercent: 85,
        },
        {
          userId: adminId,
          projectId: pmsProject.id,
          taskId: t4.id,
          workDate: daysFromNow(0),
          hoursSpent: 3,
          summary: 'Configured multer disk storage and SHA-256 checksum computation.',
          progressPercent: 40,
          blockers: 'Confirm whether .zip test reports should be permitted.',
        },
      ],
    })
  }

  if ((await prisma.timeEntry.count()) === 0) {
    await prisma.timeEntry.createMany({
      data: [
        {
          userId: devId,
          taskId: t2.id,
          startedAt: daysFromNow(-1),
          endedAt: daysFromNow(-1),
          durationMinutes: 180,
          description: 'Implemented cycle check service and unit tests.',
        },
        {
          userId: qaId,
          taskId: t3.id,
          startedAt: daysFromNow(-1),
          endedAt: daysFromNow(-1),
          durationMinutes: 150,
          description: 'Executed authorization boundary test matrix.',
        },
      ],
    })
  }

  // 10. GitHub Repositories & Manual Reference Activity
  const pmsRepo = await prisma.gitHubRepository.upsert({
    where: { fullName: 'engineering-ops/project-management-platform' },
    update: {},
    create: {
      projectId: pmsProject.id,
      owner: 'engineering-ops',
      name: 'project-management-platform',
      fullName: 'engineering-ops/project-management-platform',
      url: 'https://github.com/engineering-ops/project-management-platform',
      defaultBranch: 'develop',
      description: 'Main monorepo for the Engineering Operations Platform (manual reference mode).',
    },
  })

  await prisma.gitHubActivity.upsert({
    where: {
      repositoryId_type_referenceId: {
        repositoryId: pmsRepo.id,
        type: GitHubActivityType.COMMIT,
        referenceId: 'cec5cbf',
      },
    },
    update: {},
    create: {
      repositoryId: pmsRepo.id,
      taskId: t1.id,
      userId: adminId,
      type: GitHubActivityType.COMMIT,
      referenceId: 'cec5cbf',
      title: 'docs: add architecture and AI development guidelines',
      url: 'https://github.com/engineering-ops/project-management-platform/commit/cec5cbf',
      authorLogin: 'adarsh',
      summary: 'Initial architecture documentation and AGENTS.md rules.',
      status: 'merged',
      occurredAt: daysFromNow(-3),
      isManual: true,
    },
  })

  // 11. External GitHub Reference Evidence (no physical file fabricated)
  if ((await prisma.evidence.count()) === 0) {
    await prisma.evidence.create({
      data: {
        projectId: pmsProject.id,
        taskId: t1.id,
        uploadedById: adminId,
        type: EvidenceType.GITHUB_REF,
        title: 'Architecture & Guidelines Commit Reference',
        description: 'Manual link to baseline repository guidelines commit.',
        externalUrl: 'https://github.com/engineering-ops/project-management-platform/commit/cec5cbf',
      },
    })
  }

  // 12. Shared Knowledge Resources
  if ((await prisma.learningResource.count()) === 0) {
    await prisma.learningResource.createMany({
      data: [
        {
          addedById: leadId,
          title: 'PostgreSQL Indexing & Query Plans',
          type: LearningResourceType.DOCUMENTATION,
          category: SkillCategory.DATABASE,
          url: 'https://www.postgresql.org/docs/16/indexes.html',
          description: 'Official PostgreSQL 16 guide to B-tree, partial, and composite indexes.',
          isPersonal: false,
        },
        {
          addedById: leadId,
          title: 'OWASP Cheat Sheet Series: Authentication',
          type: LearningResourceType.ARTICLE,
          category: SkillCategory.SECURITY,
          url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html',
          description: 'Practical guidelines for password hashing, session storage, and brute-force protection.',
          isPersonal: false,
        },
        {
          addedById: devId,
          title: 'Express 5 Migration & Error Handling Guide',
          type: LearningResourceType.DOCUMENTATION,
          category: SkillCategory.BACKEND,
          url: 'https://expressjs.com/en/guide/error-handling.html',
          description: 'Async promise rejection handling and centralized middleware patterns.',
          isPersonal: false,
        },
      ],
    })
  }

  // 13. Personal Backend Learning Roadmap for Owner (Kept Strictly Separate)
  if ((await prisma.learningRecord.count({ where: { userId: adminId } })) === 0) {
    const roadmap = [
      {
        orderIndex: 1,
        topic: 'HTTP & REST API Fundamentals',
        concept: 'Status codes, idempotency, content negotiation, and RESTful resource modeling',
        status: LearningStatus.COMPLETED,
        hoursSpent: 6,
        progressPercent: 100,
        exercises: 'Design consistent API envelope and error format for /api/projects',
        notes: 'Use 201 for creates, 409 for unique conflicts, 400 for validation failures.',
        skillsAcquired: ['HTTP', 'REST Design'],
        resourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status',
        completedAt: daysFromNow(-12),
      },
      {
        orderIndex: 2,
        topic: 'Node.js Runtime & TypeScript Strict Mode',
        concept: 'Event loop, ESM module resolution, strict null checks, and Zod boundary validation',
        status: LearningStatus.COMPLETED,
        hoursSpent: 8,
        progressPercent: 100,
        exercises: 'Enable noUncheckedIndexedAccess across backend and validate env vars',
        notes: 'Zero unsafe `any` at API boundaries; validate untrusted input with Zod.',
        skillsAcquired: ['Node.js', 'TypeScript', 'Zod'],
        resourceUrl: 'https://www.typescriptlang.org/tsconfig/',
        completedAt: daysFromNow(-8),
      },
      {
        orderIndex: 3,
        topic: 'Relational Schema Design & Normalization',
        concept: '1NF–3NF, foreign keys, composite unique constraints, and cascade policies',
        status: LearningStatus.COMPLETED,
        hoursSpent: 10,
        progressPercent: 100,
        exercises: 'Model multi-project RBAC, tasks, dependencies, and work logs in Prisma',
        notes: 'Use Restrict on audit-critical owner refs and Cascade for owned child rows.',
        skillsAcquired: ['ERD Modeling', 'Prisma'],
        resourceUrl: 'https://www.prisma.io/docs',
        completedAt: daysFromNow(-3),
      },
      {
        orderIndex: 4,
        topic: 'Authentication & Session Security',
        concept: 'scrypt password hashing, opaque SHA-256 session tokens, HttpOnly cookies, and timing-safe checks',
        status: LearningStatus.PRACTICING,
        hoursSpent: 7,
        progressPercent: 75,
        exercises: 'Implement server-side logout revocation and test expired sessions',
        notes: 'Opaque DB sessions eliminate JWT signing secret sprawl and allow instant revocation.',
        skillsAcquired: ['scrypt', 'Session Security'],
        resourceUrl: 'https://cheatsheetseries.owasp.org/',
      },
      {
        orderIndex: 5,
        topic: 'RBAC & Project-Level Authorization',
        concept: 'Role-permission matrices, least privilege, and row-level ownership guards',
        status: LearningStatus.IN_PROGRESS,
        hoursSpent: 5,
        progressPercent: 55,
        exercises: 'Enforce membership checks across projects, tasks, and evidence downloads',
        notes: 'Never rely on frontend menu hiding for security.',
        skillsAcquired: ['RBAC', 'Access Control'],
        resourceUrl: 'https://owasp.org/Top10/',
      },
      {
        orderIndex: 6,
        topic: 'PostgreSQL Transactions & Concurrency',
        concept: 'ACID, Prisma $transaction, isolation levels, and race-condition avoidance',
        status: LearningStatus.IN_PROGRESS,
        hoursSpent: 3,
        progressPercent: 35,
        exercises: 'Wrap task key generation and role assignment updates in transactions',
        notes: 'Next: inspect EXPLAIN ANALYZE on workload aggregation queries.',
        skillsAcquired: ['Transactions'],
        resourceUrl: 'https://www.postgresql.org/docs/16/tutorial-transactions.html',
      },
      {
        orderIndex: 7,
        topic: 'Safe File Uploads & Storage Design',
        concept: 'MIME allowlists, size limits, random storage keys, SHA-256 checksums, path traversal defense',
        status: LearningStatus.NOT_STARTED,
        hoursSpent: 0,
        progressPercent: 0,
        exercises: 'Serve evidence downloads only through authorized streaming endpoints',
        notes: 'Keep uploaded files outside frontend public directories.',
        skillsAcquired: [],
        resourceUrl: 'https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html',
      },
      {
        orderIndex: 8,
        topic: 'Integration Testing with Vitest & Supertest',
        concept: 'Test isolation, auth flow tests, negative/validation cases, and CI readiness',
        status: LearningStatus.NOT_STARTED,
        hoursSpent: 0,
        progressPercent: 0,
        exercises: 'Write full CRUD and authorization tests for every core module',
        notes: '',
        skillsAcquired: [],
        resourceUrl: 'https://vitest.dev/',
      },
    ]

    for (const item of roadmap) {
      await prisma.learningRecord.create({
        data: {
          userId: adminId,
          track: 'Backend Engineering',
          isPersonalRoadmap: true,
          ...item,
        },
      })
    }
  }

  // 14. Notifications
  if ((await prisma.notification.count()) === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: adminId,
          type: NotificationType.BLOCKER_ALERT,
          title: 'Task PMS-4 is blocked',
          message: 'Awaiting final confirmation on allowed report archive formats.',
          linkUrl: '/tasks',
        },
        {
          userId: leadId,
          type: NotificationType.REVIEW_REQUESTED,
          title: 'Review requested on PMS-3',
          message: 'Maya moved PMS-3 (authorization boundary tests) to In Review.',
          linkUrl: '/tasks',
        },
        {
          userId: devId,
          type: NotificationType.TASK_ASSIGNED,
          title: 'Assigned to PMS-2',
          message: 'You were assigned "Build task dependency graph and cycle prevention".',
          linkUrl: '/tasks',
        },
        {
          userId: qaId,
          type: NotificationType.OVERDUE,
          title: 'Task PMS-3 is past due date',
          message: 'PMS-3 was due yesterday and is currently In Review.',
          linkUrl: '/tasks',
        },
      ],
    })
  }

  console.log('Seed completed successfully.')
  console.log('Local demo accounts (password from SEED_DEFAULT_PASSWORD or default local dev password):')
  console.log('  - admin@platform.local (ADMIN, DEVELOPER)')
  console.log('  - lead@platform.local  (TEAM_LEAD)')
  console.log('  - dev@platform.local   (DEVELOPER)')
  console.log('  - qa@platform.local    (TESTER)')
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
