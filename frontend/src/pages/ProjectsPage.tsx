import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Archive, Pencil, Plus, Search, UserPlus } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, ProjectRecord, UserSummary } from '../types/api.ts'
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
  ProgressBar,
  StatusBadge,
  formatDate,
  inputClass,
} from '../components/ui.tsx'

export function ProjectsPage() {
  const { hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [users, setUsers] = useState<UserSummary[]>([])
  const [search, setSearch] = useState('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProjectRecord | null>(null)
  const [memberProject, setMemberProject] = useState<ProjectRecord | null>(null)

  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    status: 'PLANNING',
    priority: 'MEDIUM',
    startDate: '',
    targetDate: '',
  })

  const [memberForm, setMemberForm] = useState({
    userId: '',
    projectRole: 'DEVELOPER',
    allocationPercent: 50,
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (search.trim()) qs.set('search', search.trim())
      if (includeArchived) qs.set('includeArchived', 'true')
      const [projRes, usersRes] = await Promise.all([
        apiRequest<ApiEnvelope<ProjectRecord[]>>(`/api/projects?${qs.toString()}`),
        apiRequest<ApiEnvelope<UserSummary[]>>('/api/users?limit=100'),
      ])
      setProjects(projRes.data)
      setUsers(usersRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.')
    } finally {
      setLoading(false)
    }
  }, [search, includeArchived])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm({
      code: '',
      name: '',
      description: '',
      status: 'PLANNING',
      priority: 'MEDIUM',
      startDate: '',
      targetDate: '',
    })
    setModalOpen(true)
  }

  const openEdit = (project: ProjectRecord) => {
    setEditing(project)
    setForm({
      code: project.code,
      name: project.name,
      description: project.description ?? '',
      status: project.status,
      priority: project.priority,
      startDate: project.startDate ? project.startDate.slice(0, 10) : '',
      targetDate: project.targetDate ? project.targetDate.slice(0, 10) : '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        ...form,
        startDate: form.startDate || null,
        targetDate: form.targetDate || null,
      }
      if (editing) {
        await apiRequest(`/api/projects/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        })
        showSuccess('Project updated.')
      } else {
        await apiRequest('/api/projects', { method: 'POST', body: payload })
        showSuccess('Project created.')
      }
      setModalOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save project.')
    }
  }

  const handleArchive = async (project: ProjectRecord) => {
    try {
      await apiRequest(`/api/projects/${project.id}/archive`, { method: 'POST' })
      showSuccess(`${project.code} archived.`)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to archive project.')
    }
  }

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault()
    if (!memberProject || !memberForm.userId) return
    try {
      await apiRequest(`/api/projects/${memberProject.id}/members`, {
        method: 'POST',
        body: memberForm,
      })
      showSuccess('Member assignment saved.')
      setMemberProject(null)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to assign member.')
    }
  }

  const handleRemoveMember = async (projectId: string, userId: string) => {
    try {
      await apiRequest(`/api/projects/${projectId}/members/${userId}`, {
        method: 'DELETE',
      })
      showSuccess('Member removed.')
      void load()
      setMemberProject((prev) =>
        prev ? { ...prev, members: prev.members.filter((m) => m.userId !== userId) } : null,
      )
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to remove member.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Manage multiple software projects, schedules, team assignments, and delivery health."
        actions={
          hasPermission('projects.create') && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New Project
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects by name or code..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show archived
          </label>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading projects..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects found"
          description="Create your first project to organize modules, tasks, work logs, and evidence."
          action={
            hasPermission('projects.create') && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create Project
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {projects.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        {p.code}
                      </span>
                      <StatusBadge value={p.status} />
                      <StatusBadge value={p.priority} />
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{p.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {p.description ?? 'No description provided.'}
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <ProgressBar
                    value={p.stats.progressPercent}
                    label={`${p.stats.doneTasks}/${p.stats.totalTasks} tasks done`}
                    color={p.stats.blockedTasks > 0 ? 'bg-amber-500' : 'bg-indigo-600'}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
                  <div>
                    <p className="text-slate-500">Modules</p>
                    <p className="font-bold text-slate-900">{p.moduleCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Members</p>
                    <p className="font-bold text-slate-900">{p.memberCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Effort (Est/Act)</p>
                    <p className="font-bold text-slate-900">
                      {p.stats.estimatedHours}h / {p.stats.actualHours}h
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Owner: {p.owner.fullName}</span>
                  <span>
                    {formatDate(p.startDate)} → {formatDate(p.targetDate)}
                  </span>
                </div>
              </div>

              {hasPermission('projects.manage') && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMemberProject(p)
                      setMemberForm({
                        userId: users[0]?.id ?? '',
                        projectRole: 'DEVELOPER',
                        allocationPercent: 50,
                      })
                    }}
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Members ({p.memberCount})
                  </Button>
                  {p.status !== 'ARCHIVED' && (
                    <Button variant="ghost" size="sm" onClick={() => handleArchive(p)}>
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.code}` : 'Create New Project'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project Code">
              <input
                className={inputClass}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="API-CORE"
                disabled={Boolean(editing)}
                required
              />
            </Field>
            <Field label="Project Name">
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Core Platform API"
                required
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Project objectives and scope"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status">
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                className={inputClass}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start Date">
              <input
                type="date"
                className={inputClass}
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </Field>
            <Field label="Target Date">
              <input
                type="date"
                className={inputClass}
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Project'}</Button>
          </div>
        </form>
      </Modal>

      {/* Members Modal */}
      <Modal
        open={Boolean(memberProject)}
        title={`Project Members — ${memberProject?.code ?? ''}`}
        onClose={() => setMemberProject(null)}
      >
        {memberProject && (
          <div className="space-y-5">
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {memberProject.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{m.user.fullName}</p>
                    <p className="text-slate-500">
                      {m.projectRole} · {m.allocationPercent}% allocation
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveMember(memberProject.id, m.userId)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="space-y-3 border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold text-slate-700">Add or update member</p>
              <Field label="Team member">
                <select
                  className={inputClass}
                  value={memberForm.userId}
                  onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}
                  required
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.email})
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Project role">
                  <select
                    className={inputClass}
                    value={memberForm.projectRole}
                    onChange={(e) => setMemberForm({ ...memberForm, projectRole: e.target.value })}
                  >
                    {['OWNER', 'LEAD', 'DEVELOPER', 'TESTER', 'OBSERVER'].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Allocation (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className={inputClass}
                    value={memberForm.allocationPercent}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, allocationPercent: Number(e.target.value) })
                    }
                  />
                </Field>
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm">
                  Save Assignment
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}
