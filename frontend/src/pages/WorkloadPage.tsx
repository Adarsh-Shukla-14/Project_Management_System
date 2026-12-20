import { useCallback, useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, WorkloadResponse } from '../types/api.ts'
import {
  Card,
  ErrorBanner,
  KpiCard,
  LoadingState,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from '../components/ui.tsx'

export function WorkloadPage() {
  const [data, setData] = useState<WorkloadResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<ApiEnvelope<WorkloadResponse>>('/api/workload')
      setData(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workload data.')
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

  if (loading) return <LoadingState label="Calculating team capacity..." />
  if (error || !data) {
    return <ErrorBanner message={error ?? 'No workload data available.'} onRetry={load} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workload & Capacity"
        description="Balance assigned effort against available weekly capacity."
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <div>
          <p className="font-semibold">{data.formula}</p>
          <p className="mt-1 text-indigo-800">{data.disclaimer}</p>
          <p className="mt-1 text-[11px] text-indigo-700">
            Thresholds: Under-utilized &lt; {data.thresholds.underUtilizedMax}% · Balanced{' '}
            {data.thresholds.underUtilizedMax}–{data.thresholds.balancedMax}% · Overallocated &gt;{' '}
            {data.thresholds.overallocatedThreshold}% (configurable in Settings).
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Team Utilization"
          value={`${data.summary.teamUtilizationPercent}%`}
          hint={`${data.summary.totalAssignedEstimatedHours}h / ${data.summary.totalAvailableCapacity}h`}
          tone="indigo"
        />
        <KpiCard
          label="Active Members"
          value={data.summary.memberCount}
          tone="slate"
        />
        <KpiCard
          label="Overallocated"
          value={data.summary.overallocatedCount}
          hint={`> ${data.thresholds.overallocatedThreshold}% capacity`}
          tone={data.summary.overallocatedCount > 0 ? 'rose' : 'emerald'}
        />
        <KpiCard
          label="Available Headroom"
          value={`${Math.max(
            0,
            Math.round(
              (data.summary.totalAvailableCapacity - data.summary.totalAssignedEstimatedHours) * 10,
            ) / 10,
          )}h`}
          tone="emerald"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {data.members.map((m) => {
          const barColor =
            m.indicator === 'OVERALLOCATED'
              ? 'bg-rose-500'
              : m.indicator === 'NEAR_CAPACITY'
                ? 'bg-amber-500'
                : m.indicator === 'UNDER_UTILIZED'
                  ? 'bg-sky-500'
                  : 'bg-emerald-500'
          return (
            <Card key={m.userId} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{m.fullName}</h3>
                  <p className="text-xs text-slate-500">{m.jobTitle ?? m.roles.join(', ')}</p>
                </div>
                <StatusBadge value={m.indicator} />
              </div>

              <div className="mt-4">
                <ProgressBar
                  value={Math.min(100, m.capacityUtilizationPercent)}
                  label={`${m.assignedEstimatedHours}h assigned / ${m.availableCapacity}h available (${m.capacityUtilizationPercent}%)`}
                  color={barColor}
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center text-xs">
                <div>
                  <p className="text-slate-500">Leave</p>
                  <p className="font-semibold text-slate-900">{m.leaveHours}h</p>
                </div>
                <div>
                  <p className="text-slate-500">Logged</p>
                  <p className="font-semibold text-slate-900">{m.actualHoursLogged}h</p>
                </div>
                <div>
                  <p className="text-slate-500">Open Tasks</p>
                  <p className="font-semibold text-slate-900">{m.activeTaskCount}</p>
                </div>
              </div>

              {m.tasks.length > 0 && (
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {m.tasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-slate-700">
                        <strong className="mr-1 font-mono text-indigo-700">{t.taskKey}</strong>
                        {t.title}
                      </span>
                      <span className="shrink-0 font-medium text-slate-600">
                        {t.estimatedHours}h
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
