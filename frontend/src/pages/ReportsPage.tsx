import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, ReportsOverview } from '../types/api.ts'
import {
  Button,
  Card,
  ErrorBanner,
  KpiCard,
  LoadingState,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from '../components/ui.tsx'
import { DonutChart, HorizontalBarChart } from '../components/Charts.tsx'

export function ReportsPage() {
  const [data, setData] = useState<ReportsOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<ApiEnvelope<ReportsOverview>>('/api/reports/overview')
      setData(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports.')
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

  const exportCsv = () => {
    if (!data) return
    const header = ['Code', 'Project', 'Status', 'TotalTasks', 'DoneTasks', 'BlockedTasks', 'EstHours', 'ActualHours', 'ProgressPct']
    const rows = data.projectProgress.map((p) => [
      p.code,
      `"${p.name.replaceAll('"', '""')}"`,
      p.status,
      p.totalTasks,
      p.doneTasks,
      p.blockedTasks,
      p.estimatedHours,
      p.actualHours,
      p.progressPercent,
    ])
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'project-progress-report.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <LoadingState label="Generating live reports..." />
  if (error || !data) return <ErrorBanner message={error ?? 'No report data.'} onRetry={load} />

  const priorityColors: Record<string, string> = {
    CRITICAL: '#f43f5e',
    HIGH: '#f97316',
    MEDIUM: '#f59e0b',
    LOW: '#64748b',
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Live operational reporting derived directly from PostgreSQL records."
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Tracked Time" value={`${Math.round((data.kpis.trackedTimeMinutes / 60) * 10) / 10}h`} hint={`${data.kpis.timeEntryCount} entries`} tone="indigo" />
        <KpiCard label="Work Log Hours" value={`${data.kpis.recentWorkLogHours}h`} tone="emerald" />
        <KpiCard label="Evidence Items" value={data.kpis.evidenceRecords} tone="amber" />
        <KpiCard label="GitHub Refs" value={data.githubActivitySummary.reduce((s, g) => s + g.count, 0)} tone="slate" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Tasks by Priority</h2>
          <DonutChart
            data={Object.entries(data.taskDistribution.byPriority).map(([k, v]) => ({
              label: k,
              value: v,
              color: priorityColors[k] ?? '#64748b',
            }))}
            centerLabel="Tasks"
            centerValue={data.kpis.totalTasks}
          />
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Capacity Utilization</h2>
          <HorizontalBarChart
            unit="%"
            maxOverride={120}
            data={data.workloadSummary.map((w) => ({
              label: w.fullName,
              value: w.utilizationPercent,
              color: w.utilizationPercent > 100 ? 'bg-rose-500' : 'bg-indigo-600',
            }))}
          />
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Project Progress Summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tasks</th>
                <th className="px-4 py-3">Est / Actual</th>
                <th className="px-4 py-3 w-48">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.projectProgress.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{p.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                  <td className="px-4 py-3">{p.doneTasks}/{p.totalTasks}</td>
                  <td className="px-4 py-3">{p.estimatedHours}h / {p.actualHours}h</td>
                  <td className="px-4 py-3"><ProgressBar value={p.progressPercent} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
