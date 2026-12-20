import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  GraduationCap,
  Paperclip,
  Sparkles,
} from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, AssistantInsights, ReportsOverview } from '../types/api.ts'
import {
  Card,
  ErrorBanner,
  KpiCard,
  LoadingState,
  PageHeader,
  ProgressBar,
  StatusBadge,
  formatDate,
} from '../components/ui.tsx'
import { DonutChart, HorizontalBarChart } from '../components/Charts.tsx'

const STATUS_COLORS: Record<string, string> = {
  DONE: '#10b981',
  IN_PROGRESS: '#6366f1',
  IN_REVIEW: '#8b5cf6',
  TODO: '#94a3b8',
  BACKLOG: '#cbd5e1',
  BLOCKED: '#f43f5e',
  CANCELLED: '#64748b',
}

export function DashboardPage() {
  const [overview, setOverview] = useState<ReportsOverview | null>(null)
  const [insights, setInsights] = useState<AssistantInsights | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [repRes, aiRes] = await Promise.all([
        apiRequest<ApiEnvelope<ReportsOverview>>('/api/reports/overview'),
        apiRequest<ApiEnvelope<AssistantInsights>>('/api/assistant/insights'),
      ])
      setOverview(repRes.data)
      setInsights(aiRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  if (loading) return <LoadingState label="Loading live operations overview..." />
  if (error || !overview) {
    return <ErrorBanner message={error ?? 'No dashboard data available.'} onRetry={load} />
  }

  const donutData = Object.entries(overview.taskDistribution.byStatus).map(
    ([status, count]) => ({
      label: status.replaceAll('_', ' '),
      value: count,
      color: STATUS_COLORS[status] ?? '#64748b',
    }),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live operational snapshot across projects, tasks, capacity, and engineering evidence."
        actions={
          <>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Manage tasks <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/work-logs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Log work
            </Link>
          </>
        }
      />

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Active Projects"
          value={overview.kpis.activeProjects}
          hint={`${overview.projectProgress.length} accessible`}
          icon={<FolderKanban className="h-5 w-5" />}
          tone="indigo"
        />
        <KpiCard
          label="Tasks Completed"
          value={`${overview.kpis.completedTasks}/${overview.kpis.totalTasks}`}
          hint={`${
            overview.kpis.totalTasks > 0
              ? Math.round((overview.kpis.completedTasks / overview.kpis.totalTasks) * 100)
              : 0
          }% overall`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="emerald"
        />
        <KpiCard
          label="Blocked / Overdue"
          value={`${overview.kpis.blockedTasks} / ${overview.kpis.overdueTasks}`}
          hint="Needs attention"
          icon={<AlertOctagon className="h-5 w-5" />}
          tone={overview.kpis.blockedTasks + overview.kpis.overdueTasks > 0 ? 'rose' : 'slate'}
        />
        <KpiCard
          label="Recent Log Hours"
          value={`${overview.kpis.recentWorkLogHours}h`}
          hint={`${overview.kpis.timeEntryCount} time entries`}
          icon={<Clock className="h-5 w-5" />}
          tone="amber"
        />
        <KpiCard
          label="Evidence Records"
          value={overview.kpis.evidenceRecords}
          hint="Authorized artifacts"
          icon={<Paperclip className="h-5 w-5" />}
          tone="slate"
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Task Status Distribution</h2>
          <DonutChart
            data={donutData}
            centerValue={overview.kpis.totalTasks}
            centerLabel="Total tasks"
          />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Project Delivery Progress</h2>
            <Link to="/projects" className="text-xs font-medium text-indigo-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-4">
            {overview.projectProgress.map((p) => (
              <div key={p.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">
                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                      {p.code}
                    </span>
                    {p.name}
                  </span>
                  <span className="text-slate-500">
                    {p.doneTasks}/{p.totalTasks} done
                  </span>
                </div>
                <ProgressBar
                  value={p.progressPercent}
                  color={p.blockedTasks > 0 ? 'bg-amber-500' : 'bg-indigo-600'}
                />
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Insights & Workload */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Operations Insights & Risk Radar
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              {insights?.mode ?? 'rule-based-fallback'}
            </span>
          </div>
          {insights && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">{insights.disclaimer}</p>
              {insights.risks.length > 0 ? (
                <div className="space-y-2">
                  {insights.risks.map((risk, idx) => (
                    <div
                      key={`${risk.title}-${idx}`}
                      className="rounded-lg border border-rose-100 bg-rose-50/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-rose-900">{risk.title}</span>
                        <StatusBadge value={risk.severity} />
                      </div>
                      <p className="mt-1 text-rose-800">{risk.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
                  No immediate delivery risks detected from live task data.
                </p>
              )}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Capacity Recommendations
                </p>
                <ul className="list-inside list-disc space-y-1 text-xs text-slate-600">
                  {insights.workloadRecommendations.map((rec) => (
                    <li key={rec}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Team Capacity Snapshot</h2>
              <Link to="/workload" className="text-xs font-medium text-indigo-600 hover:underline">
                Details
              </Link>
            </div>
            <HorizontalBarChart
              unit="%"
              maxOverride={120}
              data={overview.workloadSummary.map((w) => ({
                label: w.fullName,
                value: w.utilizationPercent,
                subtitle: `${w.assignedEstimatedHours}h/${w.availableCapacity}h`,
                color:
                  w.utilizationPercent > 100
                    ? 'bg-rose-500'
                    : w.utilizationPercent > 85
                      ? 'bg-amber-500'
                      : 'bg-emerald-500',
              }))}
            />
          </div>

          <div className="mt-6 rounded-lg border border-indigo-100 bg-indigo-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                <GraduationCap className="h-4 w-4 text-indigo-600" />
                My Backend Learning
              </span>
              <Link to="/learning" className="text-[11px] font-semibold text-indigo-700 hover:underline">
                Open
              </Link>
            </div>
            <p className="mt-1 text-xs text-indigo-800">
              {overview.personalLearningSummary.completedTopics}/
              {overview.personalLearningSummary.totalTopics} topics ·{' '}
              {overview.personalLearningSummary.totalHours}h logged (private)
            </p>
            <div className="mt-2">
              <ProgressBar
                value={overview.personalLearningSummary.overallProgressPercent}
                color="bg-indigo-600"
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Overdue & Blocked Tasks</h2>
          {overview.overdueTasks.length === 0 && overview.blockedTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">All tasks are on schedule.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {overview.blockedTasks.map((t) => (
                <div key={`b-${t.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      <span className="mr-1.5 font-mono text-slate-500">{t.taskKey}</span>
                      {t.title}
                    </p>
                    <p className="truncate text-rose-600">{t.blockerReason ?? 'Blocked'}</p>
                  </div>
                  <StatusBadge value="BLOCKED" />
                </div>
              ))}
              {overview.overdueTasks.map((t) => (
                <div key={`o-${t.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      <span className="mr-1.5 font-mono text-slate-500">{t.taskKey}</span>
                      {t.title}
                    </p>
                    <p className="text-slate-500">Due {formatDate(t.dueDate)}</p>
                  </div>
                  <StatusBadge value="OVERDUE" />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Work Logs</h2>
            <Link to="/work-logs" className="text-xs font-medium text-indigo-600 hover:underline">
              View all
            </Link>
          </div>
          {overview.recentWorkLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No work logs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {overview.recentWorkLogs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {log.user.fullName}{' '}
                      <span className="font-normal text-slate-400">· {log.project.code}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-slate-600">{log.summary}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold text-slate-900">{log.hoursSpent}h</p>
                    <p className="text-[10px] text-slate-400">{formatDate(log.workDate)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
