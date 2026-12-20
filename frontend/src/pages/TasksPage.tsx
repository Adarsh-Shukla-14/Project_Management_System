import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Link2,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type {
  ApiEnvelope,
  ModuleRecord,
  ProjectRecord,
  TaskDetailRecord,
  TaskRecord,
  TaskStatus,
  UserSummary,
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
  StatusBadge,
  formatDate,
  inputClass,
} from '../components/ui.tsx'

const STATUSES: TaskStatus[] = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'BLOCKED',
  'IN_REVIEW',
  'DONE',
  'CANCELLED',
]

export function TasksPage() {
  const { hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()

  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [modules, setModules] = useState<ModuleRecord[]>([])
  const [users, setUsers] = useState<UserSummary[]>([])

  const [search, setSearch] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [overdueOnly, setOverdueOnly] = useState(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [detailTask, setDetailTask] = useState<TaskDetailRecord | null>(null)
  const [commentBody, setCommentBody] = useState('')
  const [depTargetId, setDepTargetId] = useState('')
  const [reviewDecision, setReviewDecision] = useState('APPROVED')
  const [reviewComment, setReviewComment] = useState('')

  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [breakdownGoal, setBreakdownGoal] = useState('')
  const [breakdownItems, setBreakdownItems] = useState<
    Array<{ phase: string; title: string; type: string; estimatedHours: number }>
  >([])

  const [form, setForm] = useState({
    projectId: '',
    moduleId: '',
    title: '',
    description: '',
    type: 'FEATURE',
    status: 'TODO',
    priority: 'MEDIUM',
    assigneeId: '',
    dueDate: '',
    estimatedHours: 4,
    blockerReason: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ limit: '100' })
      if (search.trim()) qs.set('search', search.trim())
      if (projectFilter) qs.set('projectId', projectFilter)
      if (statusFilter) qs.set('status', statusFilter)
      if (overdueOnly) qs.set('overdueOnly', 'true')

      const [tRes, pRes, mRes, uRes] = await Promise.all([
        apiRequest<ApiEnvelope<TaskRecord[]>>(`/api/tasks?${qs.toString()}`),
        apiRequest<ApiEnvelope<ProjectRecord[]>>('/api/projects'),
        apiRequest<ApiEnvelope<ModuleRecord[]>>('/api/modules'),
        apiRequest<ApiEnvelope<UserSummary[]>>('/api/users?limit=100'),
      ])
      setTasks(tRes.data)
      setProjects(pRes.data)
      setModules(mRes.data)
      setUsers(uRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.')
    } finally {
      setLoading(false)
    }
  }, [search, projectFilter, statusFilter, overdueOnly])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const openDetail = async (taskId: string) => {
    try {
      const res = await apiRequest<ApiEnvelope<TaskDetailRecord>>(`/api/tasks/${taskId}`)
      setDetailTask(res.data)
      setDepTargetId(tasks.find((t) => t.id !== taskId)?.id ?? '')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load task details.')
    }
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: {
          ...form,
          moduleId: form.moduleId || null,
          assigneeId: form.assigneeId || null,
          dueDate: form.dueDate || null,
          blockerReason: form.blockerReason || null,
        },
      })
      showSuccess('Task created.')
      setCreateOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create task.')
    }
  }

  const handleQuickStatus = async (taskId: string, status: TaskStatus) => {
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: 'PATCH', body: { status } })
      showSuccess(`Task moved to ${status.replaceAll('_', ' ')}.`)
      void load()
      if (detailTask?.id === taskId) void openDetail(taskId)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update status.')
    }
  }

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault()
    if (!detailTask || !commentBody.trim()) return
    try {
      await apiRequest(`/api/tasks/${detailTask.id}/comments`, {
        method: 'POST',
        body: { body: commentBody.trim() },
      })
      setCommentBody('')
      showSuccess('Comment added.')
      void openDetail(detailTask.id)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add comment.')
    }
  }

  const handleAddDependency = async () => {
    if (!detailTask || !depTargetId) return
    try {
      await apiRequest(`/api/tasks/${detailTask.id}/dependencies`, {
        method: 'POST',
        body: { dependsOnTaskId: depTargetId, type: 'BLOCKS' },
      })
      showSuccess('Dependency linked.')
      void openDetail(detailTask.id)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add dependency.')
    }
  }

  const handleAddReview = async (e: FormEvent) => {
    e.preventDefault()
    if (!detailTask) return
    try {
      await apiRequest(`/api/tasks/${detailTask.id}/reviews`, {
        method: 'POST',
        body: { decision: reviewDecision, comments: reviewComment || undefined },
      })
      setReviewComment('')
      showSuccess('Review recorded.')
      void openDetail(detailTask.id)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to submit review.')
    }
  }

  const handleDeleteTask = async (taskId: string) => {
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE' })
      showSuccess('Task deleted.')
      setDetailTask(null)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete task.')
    }
  }

  const handleBreakdown = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const res = await apiRequest<
        ApiEnvelope<{
          suggestions: Array<{
            phase: string
            title: string
            type: string
            estimatedHours: number
          }>
        }>
      >('/api/assistant/breakdown', {
        method: 'POST',
        body: { goal: breakdownGoal },
      })
      setBreakdownItems(res.data.suggestions)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to generate breakdown.')
    }
  }

  const projectModules = modules.filter((m) => !form.projectId || m.projectId === form.projectId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description="Track deliverables, subtasks, cycle-checked dependencies, blockers, comments, and reviews."
        actions={
          <>
            <Button variant="secondary" onClick={() => setBreakdownOpen(true)}>
              <Sparkles className="h-4 w-4 text-indigo-600" /> Breakdown Assistant
            </Button>
            {hasPermission('tasks.write') && (
              <Button
                onClick={() => {
                  setForm({
                    projectId: projectFilter || projects[0]?.id || '',
                    moduleId: '',
                    title: '',
                    description: '',
                    type: 'FEATURE',
                    status: 'TODO',
                    priority: 'MEDIUM',
                    assigneeId: '',
                    dueDate: '',
                    estimatedHours: 4,
                    blockerReason: '',
                  })
                  setCreateOpen(true)
                }}
              >
                <Plus className="h-4 w-4" /> New Task
              </Button>
            )}
          </>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search key or title..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <select
            className={`${inputClass} w-auto min-w-[160px]`}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code}
              </option>
            ))}
          </select>
          <select
            className={`${inputClass} w-auto min-w-[150px]`}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            Overdue only
          </label>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading tasks..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : tasks.length === 0 ? (
        <EmptyState title="No tasks match filters" description="Create a new task or adjust filters." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Key</th>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Effort</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr
                    key={t.id}
                    className="cursor-pointer transition hover:bg-slate-50"
                    onClick={() => openDetail(t.id)}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                      {t.taskKey}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{t.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {t.project.code}
                        {t.module ? ` · ${t.module.name}` : ''}
                        {t._count?.comments ? ` · ${t._count.comments} comment(s)` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={t.status}
                        onChange={(e) => handleQuickStatus(t.id, e.target.value as TaskStatus)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium"
                        aria-label={`Change status for ${t.taskKey}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s.replaceAll('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {t.assignee?.fullName ?? <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatDate(t.dueDate)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                      {t.actualHours}h / {t.estimatedHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Task Modal */}
      <Modal open={createOpen} title="Create Task" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Project">
              <select
                className={inputClass}
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value, moduleId: '' })}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Module (optional)">
              <select
                className={inputClass}
                value={form.moduleId}
                onChange={(e) => setForm({ ...form, moduleId: e.target.value })}
              >
                <option value="">None</option>
                {projectModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Title">
            <input
              className={inputClass}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </Field>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Type">
              <select
                className={inputClass}
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                {['FEATURE', 'BUG', 'REFACTOR', 'RESEARCH', 'DOCUMENTATION', 'TESTING', 'DEVOPS'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Priority">
              <select
                className={inputClass}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Est. Hours">
              <input
                type="number"
                min={0}
                step="0.5"
                className={inputClass}
                value={form.estimatedHours}
                onChange={(e) => setForm({ ...form, estimatedHours: Number(e.target.value) })}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Assignee">
              <select
                className={inputClass}
                value={form.assigneeId}
                onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Due Date">
              <input
                type="date"
                className={inputClass}
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Task</Button>
          </div>
        </form>
      </Modal>

      {/* Task Detail Modal */}
      <Modal
        open={Boolean(detailTask)}
        title={detailTask ? `${detailTask.taskKey} — ${detailTask.title}` : ''}
        onClose={() => setDetailTask(null)}
        maxWidth="max-w-3xl"
      >
        {detailTask && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge value={detailTask.status} />
                <StatusBadge value={detailTask.priority} />
                <StatusBadge value={detailTask.type} />
              </div>
              {hasPermission('tasks.delete') && (
                <Button variant="ghost" size="sm" onClick={() => handleDeleteTask(detailTask.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" /> Delete
                </Button>
              )}
            </div>

            <p className="text-sm text-slate-700">
              {detailTask.description ?? 'No description provided.'}
            </p>
            {detailTask.blockerReason && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
                <strong>Blocker:</strong> {detailTask.blockerReason}
              </div>
            )}

            <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Project</p>
                <p className="font-semibold">{detailTask.project.code}</p>
              </div>
              <div>
                <p className="text-slate-500">Assignee</p>
                <p className="font-semibold">{detailTask.assignee?.fullName ?? 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-slate-500">Due Date</p>
                <p className="font-semibold">{formatDate(detailTask.dueDate)}</p>
              </div>
              <div>
                <p className="text-slate-500">Effort</p>
                <p className="font-semibold">
                  {detailTask.actualHours}h / {detailTask.estimatedHours}h
                </p>
              </div>
            </div>

            {/* Dependencies */}
            <div className="border-t border-slate-200 pt-4">
              <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-900">
                <Link2 className="h-4 w-4 text-indigo-600" /> Dependencies
              </h3>
              <div className="mb-2 space-y-1">
                {detailTask.dependencies.length === 0 ? (
                  <p className="text-slate-400">No prerequisites linked.</p>
                ) : (
                  detailTask.dependencies.map((d) => (
                    <div key={d.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span>
                        <strong>{d.dependsOnTask.taskKey}</strong> — {d.dependsOnTask.title}
                      </span>
                      <StatusBadge value={d.dependsOnTask.status} />
                    </div>
                  ))
                )}
              </div>
              {hasPermission('tasks.write') && (
                <div className="flex gap-2">
                  <select
                    className={inputClass}
                    value={depTargetId}
                    onChange={(e) => setDepTargetId(e.target.value)}
                  >
                    {tasks
                      .filter((t) => t.id !== detailTask.id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.taskKey} — {t.title}
                        </option>
                      ))}
                  </select>
                  <Button variant="secondary" size="sm" onClick={handleAddDependency}>
                    Link
                  </Button>
                </div>
              )}
            </div>

            {/* Reviews */}
            {hasPermission('reviews.write') && (
              <form onSubmit={handleAddReview} className="border-t border-slate-200 pt-4">
                <h3 className="mb-2 font-semibold text-slate-900">Submit Review</h3>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    className={`${inputClass} sm:w-44`}
                    value={reviewDecision}
                    onChange={(e) => setReviewDecision(e.target.value)}
                  >
                    <option value="APPROVED">Approved</option>
                    <option value="CHANGES_REQUESTED">Changes Requested</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                  <input
                    className={inputClass}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Optional review feedback..."
                  />
                  <Button type="submit" size="sm">
                    Submit
                  </Button>
                </div>
                {detailTask.reviews.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {detailTask.reviews.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                        <span>
                          <strong>{r.reviewer.fullName}</strong>: {r.comments ?? 'No note'}
                        </span>
                        <StatusBadge value={r.decision} />
                      </div>
                    ))}
                  </div>
                )}
              </form>
            )}

            {/* Comments */}
            <div className="border-t border-slate-200 pt-4">
              <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-900">
                <MessageSquare className="h-4 w-4 text-indigo-600" /> Comments ({detailTask.comments.length})
              </h3>
              <div className="mb-3 max-h-40 space-y-2 overflow-y-auto">
                {detailTask.comments.map((c) => (
                  <div key={c.id} className="rounded-lg bg-slate-50 p-2.5">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">{c.author.fullName}</span>
                      <span>{formatDate(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-700">{c.body}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  className={inputClass}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write a comment..."
                />
                <Button type="submit" size="sm">
                  Post
                </Button>
              </form>
            </div>
          </div>
        )}
      </Modal>

      {/* Rule-Based Breakdown Assistant */}
      <Modal
        open={breakdownOpen}
        title="Rule-Based Task Breakdown Assistant"
        onClose={() => setBreakdownOpen(false)}
      >
        <p className="mb-3 text-xs text-slate-500">
          Deterministic fallback template (no external AI API configured). Use as a planning
          starting point and review before creating tasks.
        </p>
        <form onSubmit={handleBreakdown} className="flex gap-2">
          <input
            className={inputClass}
            value={breakdownGoal}
            onChange={(e) => setBreakdownGoal(e.target.value)}
            placeholder="e.g. Add webhook retry queue with auth verification"
            required
          />
          <Button type="submit" size="sm">
            Suggest
          </Button>
        </form>
        {breakdownItems.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {breakdownItems.map((item) => (
              <div key={item.title} className="flex items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-indigo-600">
                    {item.phase}
                  </span>
                  <p className="font-medium text-slate-900">{item.title}</p>
                </div>
                <span className="shrink-0 font-semibold text-slate-600">
                  ~{item.estimatedHours}h
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
