import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type {
  ApiEnvelope,
  ProjectRecord,
  TaskRecord,
  TimeEntryRecord,
  WorkLogRecord,
} from '../types/api.ts'
import { useAuth } from '../hooks/useAuth.tsx'
import { useToast } from '../hooks/useToast.tsx'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  LoadingState,
  Modal,
  PageHeader,
  formatDate,
  inputClass,
} from '../components/ui.tsx'

export function WorkLogsPage() {
  const { user } = useAuth()
  const { showSuccess, showError } = useToast()
  const [tab, setTab] = useState<'logs' | 'time'>('logs')
  const [logs, setLogs] = useState<WorkLogRecord[]>([])
  const [entries, setEntries] = useState<TimeEntryRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [timeModalOpen, setTimeModalOpen] = useState(false)

  const [logForm, setLogForm] = useState({
    projectId: '',
    taskId: '',
    workDate: new Date().toISOString().slice(0, 10),
    hoursSpent: 2,
    summary: '',
    progressPercent: 50,
    blockers: '',
  })

  const [timeForm, setTimeForm] = useState({
    taskId: '',
    startedAt: new Date().toISOString().slice(0, 10),
    durationMinutes: 60,
    description: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [lRes, eRes, pRes, tRes] = await Promise.all([
        apiRequest<ApiEnvelope<WorkLogRecord[]>>('/api/work-logs?limit=100'),
        apiRequest<ApiEnvelope<TimeEntryRecord[]>>('/api/work-logs/time-entries'),
        apiRequest<ApiEnvelope<ProjectRecord[]>>('/api/projects'),
        apiRequest<ApiEnvelope<TaskRecord[]>>('/api/tasks?limit=100'),
      ])
      setLogs(lRes.data)
      setEntries(eRes.data)
      setProjects(pRes.data)
      setTasks(tRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load work logs.')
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

  const handleCreateLog = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/work-logs', {
        method: 'POST',
        body: {
          ...logForm,
          taskId: logForm.taskId || null,
          blockers: logForm.blockers || null,
        },
      })
      showSuccess('Work log saved.')
      setLogModalOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save work log.')
    }
  }

  const handleCreateTime = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/work-logs/time-entries', {
        method: 'POST',
        body: timeForm,
      })
      showSuccess('Time entry saved.')
      setTimeModalOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save time entry.')
    }
  }

  const handleDeleteLog = async (id: string) => {
    try {
      await apiRequest(`/api/work-logs/${id}`, { method: 'DELETE' })
      showSuccess('Work log removed.')
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to remove work log.')
    }
  }

  const filteredTasks = tasks.filter((t) => !logForm.projectId || t.projectId === logForm.projectId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Work Logs & Time Tracking"
        description="Record daily engineering summaries, task-linked hours, progress, and blockers."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setTimeForm({
                  taskId: tasks[0]?.id ?? '',
                  startedAt: new Date().toISOString().slice(0, 10),
                  durationMinutes: 60,
                  description: '',
                })
                setTimeModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Time Entry
            </Button>
            <Button
              onClick={() => {
                setLogForm({
                  projectId: projects[0]?.id ?? '',
                  taskId: '',
                  workDate: new Date().toISOString().slice(0, 10),
                  hoursSpent: 2,
                  summary: '',
                  progressPercent: 50,
                  blockers: '',
                })
                setLogModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Log Daily Work
            </Button>
          </>
        }
      />

      <div className="flex gap-2">
        <Button variant={tab === 'logs' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('logs')}>
          Daily Work Logs ({logs.length})
        </Button>
        <Button variant={tab === 'time' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('time')}>
          Time Entries ({entries.length})
        </Button>
      </div>

      {loading ? (
        <LoadingState label="Loading work logs..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : tab === 'logs' ? (
        logs.length === 0 ? (
          <EmptyState title="No work logs yet" description="Log your first daily engineering summary." />
        ) : (
          <div className="space-y-3">
            {logs.map((log) => (
              <Card key={log.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900">{log.user.fullName}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                        {log.project.code}
                      </span>
                      {log.task && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700">
                          {log.task.taskKey}
                        </span>
                      )}
                      <span className="text-slate-400">{formatDate(log.workDate)}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">{log.summary}</p>
                    {log.blockers && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        Blocker: {log.blockers}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">{log.hoursSpent}h</p>
                      {log.progressPercent !== null && log.progressPercent !== undefined && (
                        <p className="text-[11px] text-slate-500">{log.progressPercent}%</p>
                      )}
                    </div>
                    {(log.user.id === user?.id || user?.roles.includes('ADMIN')) && (
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteLog(log.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : entries.length === 0 ? (
        <EmptyState title="No time entries" description="Add a focused time entry linked to a task." />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(entry.startedAt)}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{entry.user.fullName}</td>
                  <td className="px-4 py-3 font-mono text-indigo-700">{entry.task.taskKey}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.description ?? '—'}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{entry.durationMinutes} min</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={logModalOpen} title="Log Daily Work" onClose={() => setLogModalOpen(false)}>
        <form onSubmit={handleCreateLog} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Project">
              <select
                className={inputClass}
                value={logForm.projectId}
                onChange={(e) => setLogForm({ ...logForm, projectId: e.target.value, taskId: '' })}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linked Task (optional)">
              <select
                className={inputClass}
                value={logForm.taskId}
                onChange={(e) => setLogForm({ ...logForm, taskId: e.target.value })}
              >
                <option value="">None</option>
                {filteredTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.taskKey} — {t.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Work Date">
              <input
                type="date"
                className={inputClass}
                value={logForm.workDate}
                onChange={(e) => setLogForm({ ...logForm, workDate: e.target.value })}
                required
              />
            </Field>
            <Field label="Hours Spent">
              <input
                type="number"
                step="0.25"
                min={0.25}
                max={24}
                className={inputClass}
                value={logForm.hoursSpent}
                onChange={(e) => setLogForm({ ...logForm, hoursSpent: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Progress (%)">
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={logForm.progressPercent}
                onChange={(e) =>
                  setLogForm({ ...logForm, progressPercent: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          <Field label="Summary">
            <textarea
              className={inputClass}
              rows={3}
              value={logForm.summary}
              onChange={(e) => setLogForm({ ...logForm, summary: e.target.value })}
              required
            />
          </Field>
          <Field label="Blockers (optional)">
            <input
              className={inputClass}
              value={logForm.blockers}
              onChange={(e) => setLogForm({ ...logForm, blockers: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLogModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Work Log</Button>
          </div>
        </form>
      </Modal>

      <Modal open={timeModalOpen} title="Add Time Entry" onClose={() => setTimeModalOpen(false)}>
        <form onSubmit={handleCreateTime} className="space-y-4">
          <Field label="Task">
            <select
              className={inputClass}
              value={timeForm.taskId}
              onChange={(e) => setTimeForm({ ...timeForm, taskId: e.target.value })}
              required
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.taskKey} — {t.title}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date">
              <input
                type="date"
                className={inputClass}
                value={timeForm.startedAt}
                onChange={(e) => setTimeForm({ ...timeForm, startedAt: e.target.value })}
                required
              />
            </Field>
            <Field label="Duration (minutes)">
              <input
                type="number"
                min={1}
                max={1440}
                className={inputClass}
                value={timeForm.durationMinutes}
                onChange={(e) =>
                  setTimeForm({ ...timeForm, durationMinutes: Number(e.target.value) })
                }
                required
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={2}
              value={timeForm.description}
              onChange={(e) => setTimeForm({ ...timeForm, description: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTimeModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
