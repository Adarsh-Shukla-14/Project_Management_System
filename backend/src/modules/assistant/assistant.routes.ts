import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import { authenticate, getAccessibleProjectIds, requirePermission } from '../../middleware/auth.js'
import { ProjectStatus, TaskStatus } from '../../generated/prisma/index.js'

const breakdownSchema = z.object({
  goal: z.string().trim().min(4).max(500),
})

/**
 * Deterministic rule-based assistant fallback.
 * Does NOT call external AI providers and clearly discloses its mode.
 */
export const assistantRouter = Router()
assistantRouter.use(authenticate)

assistantRouter.get('/insights', requirePermission('reports.read'), async (request, response, next) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    const now = new Date()

    const [projects, tasks, users] = await Promise.all([
      prisma.project.findMany({
        where: {
          status: { not: ProjectStatus.ARCHIVED },
          ...(accessibleIds !== null ? { id: { in: accessibleIds } } : {}),
        },
        include: {
          tasks: {
            select: { status: true, dueDate: true, priority: true, estimatedHours: true },
          },
        },
      }),
      prisma.task.findMany({
        where: {
          status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
          ...(accessibleIds !== null ? { projectId: { in: accessibleIds } } : {}),
        },
        select: {
          taskKey: true,
          title: true,
          status: true,
          priority: true,
          dueDate: true,
          blockerReason: true,
          assigneeId: true,
          estimatedHours: true,
        },
      }),
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          fullName: true,
          weeklyCapacityHours: true,
          assignedTasks: {
            where: {
              status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
              ...(accessibleIds !== null ? { projectId: { in: accessibleIds } } : {}),
            },
            select: { estimatedHours: true },
          },
        },
      }),
    ])

    const risks: Array<{ severity: 'HIGH' | 'MEDIUM' | 'LOW'; title: string; detail: string }> = []

    const overdue = tasks.filter((t) => t.dueDate && t.dueDate < now)
    if (overdue.length > 0) {
      risks.push({
        severity: 'HIGH',
        title: `${overdue.length} overdue active task(s)`,
        detail: overdue
          .slice(0, 3)
          .map((t) => `${t.taskKey}: ${t.title}`)
          .join('; '),
      })
    }

    const blocked = tasks.filter((t) => t.status === TaskStatus.BLOCKED)
    if (blocked.length > 0) {
      risks.push({
        severity: 'HIGH',
        title: `${blocked.length} blocked task(s) need attention`,
        detail: blocked
          .map((t) => `${t.taskKey} (${t.blockerReason ?? 'no blocker note'})`)
          .join('; '),
      })
    }

    const unassigned = tasks.filter((t) => !t.assigneeId)
    if (unassigned.length > 0) {
      risks.push({
        severity: 'MEDIUM',
        title: `${unassigned.length} unassigned open task(s)`,
        detail: 'Assign an owner to avoid silent schedule drift.',
      })
    }

    const memberLoads = users.map((u) => {
      const assigned = u.assignedTasks.reduce((s, t) => s + t.estimatedHours, 0)
      const util =
        u.weeklyCapacityHours > 0 ? Math.round((assigned / u.weeklyCapacityHours) * 100) : 0
      return { fullName: u.fullName, assigned, capacity: u.weeklyCapacityHours, util }
    })

    const overloaded = memberLoads.filter((m) => m.util > 100)
    const underUtilized = memberLoads.filter((m) => m.util < 60)
    const workloadRecommendations: string[] = []

    if (overloaded.length > 0) {
      for (const m of overloaded) {
        workloadRecommendations.push(
          `${m.fullName} is at ${m.util}% estimated capacity (${m.assigned}h / ${m.capacity}h). Consider rebalancing or re-estimating tasks.`,
        )
      }
      if (underUtilized.length > 0) {
        workloadRecommendations.push(
          `Available capacity exists with: ${underUtilized
            .map((u) => `${u.fullName} (${u.util}%)`)
            .join(', ')}.`,
        )
      }
    } else {
      workloadRecommendations.push(
        'No team member currently exceeds 100% estimated weekly capacity.',
      )
    }

    const summaries = projects.map((p) => {
      const total = p.tasks.length
      const done = p.tasks.filter((t) => t.status === TaskStatus.DONE).length
      const pct = total > 0 ? Math.round((done / total) * 100) : 0
      const pBlocked = p.tasks.filter((t) => t.status === TaskStatus.BLOCKED).length
      return `${p.code} (${p.name}): ${pct}% complete (${done}/${total} tasks done${
        pBlocked > 0 ? `, ${pBlocked} blocked` : ''
      }).`
    })

    response.status(200).json({
      status: 'ok',
      data: {
        mode: 'rule-based-fallback',
        disclaimer:
          'Generated deterministically from live database records (no external AI API configured). Human review is required before taking action.',
        projectSummaries: summaries,
        risks,
        workloadRecommendations,
      },
    })
  } catch (error) {
    next(error)
  }
})

assistantRouter.post('/breakdown', authenticate, (request, response, next) => {
  try {
    const parsed = breakdownSchema.parse(request.body)
    const goal = parsed.goal
    const lower = goal.toLowerCase()

    const suggestions = [
      {
        phase: 'Discovery & Spec',
        title: `Define acceptance criteria and API contract for: ${goal}`,
        type: 'DOCUMENTATION',
        estimatedHours: 2,
      },
      {
        phase: 'Database',
        title: 'Review Prisma schema impact, constraints, and migration plan',
        type: 'FEATURE',
        estimatedHours: 3,
      },
      {
        phase: 'Backend',
        title: 'Implement Zod validation, service logic, and authorized route handler',
        type: 'FEATURE',
        estimatedHours: 6,
      },
      {
        phase: 'Frontend',
        title: 'Build responsive UI view with loading, empty, error, and success states',
        type: 'FEATURE',
        estimatedHours: 5,
      },
      {
        phase: 'Testing & Evidence',
        title: 'Write unit/integration tests and attach verification evidence',
        type: 'TESTING',
        estimatedHours: 3,
      },
    ]

    if (lower.includes('auth') || lower.includes('security') || lower.includes('upload')) {
      suggestions.push({
        phase: 'Security Review',
        title: 'Audit authorization boundaries, input sanitization, and negative test cases',
        type: 'TESTING',
        estimatedHours: 3,
      })
    }

    response.status(200).json({
      status: 'ok',
      data: {
        mode: 'rule-based-fallback',
        goal,
        suggestions,
      },
    })
  } catch (error) {
    next(error)
  }
})
