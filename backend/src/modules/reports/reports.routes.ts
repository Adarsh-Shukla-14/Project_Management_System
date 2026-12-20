import { Router } from 'express'
import { prisma } from '../../shared/prisma.js'
import { authenticate, getAccessibleProjectIds, requirePermission } from '../../middleware/auth.js'
import { LearningStatus, ProjectStatus, TaskStatus } from '../../generated/prisma/index.js'

export const reportsRouter = Router()
reportsRouter.use(authenticate)

reportsRouter.get('/overview', requirePermission('reports.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const projectFilter = accessibleIds !== null ? { id: { in: accessibleIds } } : {}
    const taskProjectFilter =
      accessibleIds !== null ? { projectId: { in: accessibleIds } } : {}
    const now = new Date()

    const [
      projects,
      tasks,
      workLogs,
      timeEntries,
      evidenceCount,
      githubActivities,
      myLearning,
      unreadNotifications,
      users,
    ] = await Promise.all([
      prisma.project.findMany({
        where: { ...projectFilter, status: { not: ProjectStatus.ARCHIVED } },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          priority: true,
          tasks: {
            select: {
              id: true,
              status: true,
              estimatedHours: true,
              actualHours: true,
              dueDate: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.task.findMany({
        where: taskProjectFilter,
        select: {
          id: true,
          taskKey: true,
          title: true,
          status: true,
          priority: true,
          estimatedHours: true,
          actualHours: true,
          dueDate: true,
          blockerReason: true,
          project: { select: { id: true, code: true, name: true } },
          assignee: { select: { id: true, fullName: true } },
        },
      }),
      prisma.workLog.findMany({
        where: taskProjectFilter,
        orderBy: { workDate: 'desc' },
        take: 20,
        select: {
          id: true,
          workDate: true,
          hoursSpent: true,
          summary: true,
          user: { select: { id: true, fullName: true } },
          project: { select: { id: true, code: true } },
        },
      }),
      prisma.timeEntry.aggregate({
        where: accessibleIds !== null ? { task: { projectId: { in: accessibleIds } } } : {},
        _sum: { durationMinutes: true },
        _count: { id: true },
      }),
      prisma.evidence.count({ where: taskProjectFilter }),
      prisma.gitHubActivity.groupBy({
        by: ['type'],
        where:
          accessibleIds !== null
            ? { repository: { projectId: { in: accessibleIds } } }
            : {},
        _count: { id: true },
      }),
      prisma.learningRecord.findMany({
        where: { userId: request.auth!.userId },
        select: { status: true, hoursSpent: true, progressPercent: true },
      }),
      prisma.notification.count({
        where: { userId: request.auth!.userId, isRead: false },
      }),
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          fullName: true,
          weeklyCapacityHours: true,
          availabilities: { orderBy: { weekStart: 'desc' }, take: 1 },
          assignedTasks: {
            where: {
              ...taskProjectFilter,
              status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
            },
            select: { estimatedHours: true },
          },
        },
      }),
    ])

    const statusCounts: Record<string, number> = {}
    const priorityCounts: Record<string, number> = {}
    for (const t of tasks) {
      statusCounts[t.status] = (statusCounts[t.status] ?? 0) + 1
      priorityCounts[t.priority] = (priorityCounts[t.priority] ?? 0) + 1
    }

    const overdueTasks = tasks.filter(
      (t) =>
        t.dueDate &&
        t.dueDate < now &&
        t.status !== TaskStatus.DONE &&
        t.status !== TaskStatus.CANCELLED,
    )
    const blockedTasks = tasks.filter((t) => t.status === TaskStatus.BLOCKED)
    const doneTasks = tasks.filter((t) => t.status === TaskStatus.DONE)

    const projectProgress = projects.map((p) => {
      const total = p.tasks.length
      const done = p.tasks.filter((t) => t.status === TaskStatus.DONE).length
      const blocked = p.tasks.filter((t) => t.status === TaskStatus.BLOCKED).length
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        status: p.status,
        priority: p.priority,
        totalTasks: total,
        doneTasks: done,
        blockedTasks: blocked,
        estimatedHours: Math.round(p.tasks.reduce((s, t) => s + t.estimatedHours, 0) * 10) / 10,
        actualHours: Math.round(p.tasks.reduce((s, t) => s + t.actualHours, 0) * 10) / 10,
        progressPercent: total > 0 ? Math.round((done / total) * 100) : 0,
      }
    })

    const workloadSummary = users.map((u) => {
      const avail = u.availabilities[0]
      const capacity = avail
        ? Math.max(0, avail.availableHours - avail.leaveHours)
        : u.weeklyCapacityHours
      const assigned = u.assignedTasks.reduce((s, t) => s + t.estimatedHours, 0)
      return {
        userId: u.id,
        fullName: u.fullName,
        availableCapacity: capacity,
        assignedEstimatedHours: Math.round(assigned * 10) / 10,
        utilizationPercent:
          capacity > 0 ? Math.round((assigned / capacity) * 1000) / 10 : 0,
      }
    })

    const workLogHours = workLogs.reduce((s, l) => s + l.hoursSpent, 0)
    const learningTotalHours = myLearning.reduce((s, r) => s + r.hoursSpent, 0)
    const learningAvgProgress =
      myLearning.length > 0
        ? Math.round(
            myLearning.reduce((s, r) => s + r.progressPercent, 0) / myLearning.length,
          )
        : 0

    response.status(200).json({
      status: 'ok',
      data: {
        kpis: {
          activeProjects: projects.length,
          totalTasks: tasks.length,
          completedTasks: doneTasks.length,
          blockedTasks: blockedTasks.length,
          overdueTasks: overdueTasks.length,
          evidenceRecords: evidenceCount,
          recentWorkLogHours: Math.round(workLogHours * 10) / 10,
          trackedTimeMinutes: timeEntries._sum.durationMinutes ?? 0,
          timeEntryCount: timeEntries._count.id,
          unreadNotifications,
        },
        projectProgress,
        taskDistribution: {
          byStatus: statusCounts,
          byPriority: priorityCounts,
        },
        overdueTasks: overdueTasks.slice(0, 10),
        blockedTasks: blockedTasks.slice(0, 10),
        workloadSummary,
        recentWorkLogs: workLogs.slice(0, 8),
        githubActivitySummary: githubActivities.map((g) => ({
          type: g.type,
          count: g._count.id,
        })),
        personalLearningSummary: {
          note: 'Shown strictly to the signed-in owner and excluded from team performance.',
          totalTopics: myLearning.length,
          completedTopics: myLearning.filter((r) => r.status === LearningStatus.COMPLETED).length,
          totalHours: Math.round(learningTotalHours * 10) / 10,
          overallProgressPercent: learningAvgProgress,
        },
      },
    })
  } catch (error) {
    next(error)
  }
})
