import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import App from './App'

describe('OpsForge Frontend Application', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/me') {
          return Promise.resolve({
            ok: false,
            status: 401,
            json: () => Promise.resolve({ status: 'error', message: 'Unauthorized' }),
          })
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ status: 'ok', data: {} }),
        })
      }),
    )
  })

  it('redirects unauthenticated visitors to the sign-in screen', async () => {
    render(<App />)

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to workspace/i }),
      ).toBeInTheDocument()
    })

    expect(screen.getByText(/OpsForge/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('renders the authenticated dashboard shell with all 14 navigation links', async () => {
    window.history.pushState({}, '', '/')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/me') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  user: {
                    id: 'u-1',
                    email: 'admin@platform.local',
                    fullName: 'Adarsh Kumar',
                    experienceYears: 4,
                    weeklyCapacityHours: 40,
                    isActive: true,
                    isOwner: true,
                    createdAt: new Date().toISOString(),
                    roles: ['ADMIN'],
                    permissions: ['projects.read', 'reports.read'],
                  },
                },
              }),
          })
        }
        if (url.startsWith('/api/notifications')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: { unreadCount: 2, notifications: [] },
              }),
          })
        }
        if (url === '/api/reports/overview') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  kpis: {
                    activeProjects: 2,
                    totalTasks: 6,
                    completedTasks: 2,
                    blockedTasks: 1,
                    overdueTasks: 1,
                    evidenceRecords: 1,
                    recentWorkLogHours: 17,
                    trackedTimeMinutes: 330,
                    timeEntryCount: 2,
                    unreadNotifications: 2,
                  },
                  projectProgress: [],
                  taskDistribution: { byStatus: { DONE: 2, TODO: 4 }, byPriority: { HIGH: 3 } },
                  overdueTasks: [],
                  blockedTasks: [],
                  workloadSummary: [],
                  recentWorkLogs: [],
                  githubActivitySummary: [],
                  personalLearningSummary: {
                    note: 'Private',
                    totalTopics: 8,
                    completedTopics: 3,
                    totalHours: 39,
                    overallProgressPercent: 58,
                  },
                },
              }),
          })
        }
        if (url === '/api/assistant/insights') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  mode: 'rule-based-fallback',
                  disclaimer: 'Deterministic insights.',
                  projectSummaries: [],
                  risks: [],
                  workloadRecommendations: ['Balanced capacity.'],
                },
              }),
          })
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ status: 'ok', data: [] }),
        })
      }),
    )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    })

    const nav = screen.getByRole('navigation', { name: 'Main Navigation' })
    for (const label of [
      'Dashboard',
      'Projects',
      'Team',
      'Modules',
      'Tasks',
      'Workload',
      'Work Logs',
      'Evidence',
      'GitHub Activity',
      'Knowledge',
      'My Learning',
      'Reports',
      'Notifications',
      'Settings',
    ]) {
      expect(within(nav).getByRole('link', { name: new RegExp(label, 'i') })).toBeInTheDocument()
    }
  })

  it('displays KPI values from the live reports payload', async () => {
    window.history.pushState({}, '', '/')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/me') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  user: {
                    id: 'u-1',
                    email: 'admin@platform.local',
                    fullName: 'Adarsh Kumar',
                    experienceYears: 4,
                    weeklyCapacityHours: 40,
                    isActive: true,
                    isOwner: true,
                    createdAt: new Date().toISOString(),
                    roles: ['ADMIN'],
                    permissions: ['projects.read', 'reports.read'],
                  },
                },
              }),
          })
        }
        if (url === '/api/reports/overview') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  kpis: {
                    activeProjects: 4,
                    totalTasks: 12,
                    completedTasks: 9,
                    blockedTasks: 0,
                    overdueTasks: 0,
                    evidenceRecords: 5,
                    recentWorkLogHours: 24.5,
                    trackedTimeMinutes: 180,
                    timeEntryCount: 3,
                    unreadNotifications: 0,
                  },
                  projectProgress: [],
                  taskDistribution: { byStatus: { DONE: 9, TODO: 3 }, byPriority: {} },
                  overdueTasks: [],
                  blockedTasks: [],
                  workloadSummary: [],
                  recentWorkLogs: [],
                  githubActivitySummary: [],
                  personalLearningSummary: {
                    note: 'Private',
                    totalTopics: 8,
                    completedTopics: 4,
                    totalHours: 40,
                    overallProgressPercent: 60,
                  },
                },
              }),
          })
        }
        if (url === '/api/assistant/insights') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                status: 'ok',
                data: {
                  mode: 'rule-based-fallback',
                  disclaimer: 'Rule-based fallback.',
                  projectSummaries: [],
                  risks: [],
                  workloadRecommendations: [],
                },
              }),
          })
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ status: 'ok', data: { unreadCount: 0, notifications: [] } }),
        })
      }),
    )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('9/12')).toBeInTheDocument()
      expect(screen.getByText('24.5h')).toBeInTheDocument()
      expect(screen.getByText(/rule-based-fallback/i)).toBeInTheDocument()
    })
  })
})
