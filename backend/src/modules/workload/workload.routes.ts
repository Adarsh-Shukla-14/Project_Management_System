import { Router } from 'express'
import { prisma } from '../../shared/prisma.js'
import { authenticate, getAccessibleProjectIds, requirePermission } from '../../middleware/auth.js'
import { TaskStatus } from '../../generated/prisma/index.js'

interface WorkloadThresholds {
  underUtilizedMax: number
  balancedMax: number
  overallocatedThreshold: number
}

const DEFAULT_THRESHOLDS: WorkloadThresholds = {
  underUtilizedMax: 50,
  balancedMax: 85,
  overallocatedThreshold: 100,
}

function getMondayOfCurrentWeek(): Date {
  const now = new Date()
  const day = now.getUTCDay()
  const diff = now.getUTCDate() - day + (day === 0 ? -6 : 1)
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), diff))
}

function classifyUtilization(
  percent: number,
  thresholds: WorkloadThresholds,
): 'UNDER_UTILIZED' | 'BALANCED' | 'NEAR_CAPACITY' | 'OVERALLOCATED' {
  if (percent > thresholds.overallocatedThreshold) return 'OVERALLOCATED'
  if (percent > thresholds.balancedMax) return 'NEAR_CAPACITY'
  if (percent < thresholds.underUtilizedMax) return 'UNDER_UTILIZED'
  return 'BALANCED'
}

export const workloadRouter = Router()
workloadRouter.use(authenticate)

workloadRouter.get('/', requirePermission('reports.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'workload.thresholds' },
    })

    let thresholds = DEFAULT_THRESHOLDS
    if (setting && typeof setting.value === 'object' && setting.value !== null && !Array.isArray(setting.value)) {
      const val = setting.value as Record<string, unknown>
      thresholds = {
        underUtilizedMax:
          typeof val.underUtilizedMax === 'number' ? val.underUtilizedMax : DEFAULT_THRESHOLDS.underUtilizedMax,
        balancedMax:
          typeof val.balancedMax === 'number' ? val.balancedMax : DEFAULT_THRESHOLDS.balancedMax,
        overallocatedThreshold:
          typeof val.overallocatedThreshold === 'number'
            ? val.overallocatedThreshold
            : DEFAULT_THRESHOLDS.overallocatedThreshold,
      }
    }

    const weekStart = getMondayOfCurrentWeek()
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        jobTitle: true,
        weeklyCapacityHours: true,
        userRoles: { include: { role: true } },
        availabilities: {
          where: { weekStart: { lte: weekStart } },
          orderBy: { weekStart: 'desc' },
          take: 1,
        },
        assignedTasks: {
          where: {
            status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
            ...(accessibleIds !== null ? { projectId: { in: accessibleIds } } : {}),
          },
          select: {
            id: true,
            taskKey: true,
            title: true,
            status: true,
            priority: true,
            estimatedHours: true,
            actualHours: true,
            dueDate: true,
            project: { select: { id: true, code: true, name: true } },
          },
        },
      },
    })

    const members = users.map((u) => {
      const latestAvail = u.availabilities[0]
      const rawAvailable = latestAvail ? latestAvail.availableHours : u.weeklyCapacityHours
      const leaveHours = latestAvail ? latestAvail.leaveHours : 0
      const availableCapacity = Math.max(0, rawAvailable - leaveHours)

      const assignedEstimatedHours = u.assignedTasks.reduce(
        (sum, t) => sum + t.estimatedHours,
        0,
      )
      const actualHoursLogged = u.assignedTasks.reduce(
        (sum, t) => sum + t.actualHours,
        0,
      )
      const remainingEffortHours = u.assignedTasks.reduce(
        (sum, t) => sum + Math.max(0, t.estimatedHours - t.actualHours),
        0,
      )
      // Formula specified by platform requirements:
      // Capacity utilization = Assigned estimated effort / Available capacity * 100
      const capacityUtilizationPercent =
        availableCapacity > 0
          ? Math.round((assignedEstimatedHours / availableCapacity) * 1000) / 10
          : assignedEstimatedHours > 0
            ? 100
            : 0

      return {
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        jobTitle: u.jobTitle,
        roles: u.userRoles.map((ur) => ur.role.name),
        weeklyCapacityHours: u.weeklyCapacityHours,
        leaveHours,
        availableCapacity,
        assignedEstimatedHours: Math.round(assignedEstimatedHours * 10) / 10,
        actualHoursLogged: Math.round(actualHoursLogged * 10) / 10,
        remainingEffortHours: Math.round(remainingEffortHours * 10) / 10,
        capacityUtilizationPercent,
        indicator: classifyUtilization(capacityUtilizationPercent, thresholds),
        activeTaskCount: u.assignedTasks.length,
        blockedTaskCount: u.assignedTasks.filter((t) => t.status === TaskStatus.BLOCKED).length,
        tasks: u.assignedTasks,
      }
    })

    const totalCapacity = members.reduce((s, m) => s + m.availableCapacity, 0)
    const totalAssigned = members.reduce((s, m) => s + m.assignedEstimatedHours, 0)

    response.status(200).json({
      status: 'ok',
      data: {
        disclaimer:
          'Capacity utilization measures assigned estimated effort versus available hours for planning only. It is never an individual productivity score.',
        formula: 'Capacity utilization = (Assigned estimated effort / Available capacity) × 100',
        thresholds,
        summary: {
          memberCount: members.length,
          totalAvailableCapacity: Math.round(totalCapacity * 10) / 10,
          totalAssignedEstimatedHours: Math.round(totalAssigned * 10) / 10,
          teamUtilizationPercent:
            totalCapacity > 0 ? Math.round((totalAssigned / totalCapacity) * 1000) / 10 : 0,
          overallocatedCount: members.filter((m) => m.indicator === 'OVERALLOCATED').length,
          underUtilizedCount: members.filter((m) => m.indicator === 'UNDER_UTILIZED').length,
        },
        members,
      },
    })
  } catch (error) {
    next(error)
  }
})
