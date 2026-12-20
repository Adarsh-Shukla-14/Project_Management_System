import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, ModuleRecord, ProjectRecord } from '../types/api.ts'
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

export function ModulesPage() {
  const { hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [modules, setModules] = useState<ModuleRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [projectFilter, setProjectFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ModuleRecord | null>(null)

  const [form, setForm] = useState({
    projectId: '',
    name: '',
    description: '',
    status: 'PLANNED',
    orderIndex: 0,
    targetDate: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = projectFilter ? `?projectId=${projectFilter}` : ''
      const [mRes, pRes] = await Promise.all([
        apiRequest<ApiEnvelope<ModuleRecord[]>>(`/api/modules${qs}`),
        apiRequest<ApiEnvelope<ProjectRecord[]>>('/api/projects'),
      ])
      setModules(mRes.data)
      setProjects(pRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load modules.')
    } finally {
      setLoading(false)
    }
  }, [projectFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm({
      projectId: projectFilter || projects[0]?.id || '',
      name: '',
      description: '',
      status: 'PLANNED',
      orderIndex: modules.length + 1,
      targetDate: '',
    })
    setModalOpen(true)
  }

  const openEdit = (m: ModuleRecord) => {
    setEditing(m)
    setForm({
      projectId: m.projectId,
      name: m.name,
      description: m.description ?? '',
      status: m.status,
      orderIndex: m.orderIndex,
      targetDate: m.targetDate ? m.targetDate.slice(0, 10) : '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const payload = { ...form, targetDate: form.targetDate || null }
      if (editing) {
        await apiRequest(`/api/modules/${editing.id}`, { method: 'PATCH', body: payload })
        showSuccess('Module updated.')
      } else {
        await apiRequest('/api/modules', { method: 'POST', body: payload })
        showSuccess('Module created.')
      }
      setModalOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save module.')
    }
  }

  const handleDelete = async (m: ModuleRecord) => {
    try {
      await apiRequest(`/api/modules/${m.id}`, { method: 'DELETE' })
      showSuccess('Module deleted.')
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete module.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modules"
        description="Break each project into structured functional modules and monitor task completion."
        actions={
          hasPermission('tasks.write') && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New Module
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="max-w-xs">
          <select
            className={inputClass}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading modules..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : modules.length === 0 ? (
        <EmptyState
          title="No modules found"
          description="Create a module to group related tasks within a project."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <Card key={m.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {m.project.code}
                  </span>
                  <StatusBadge value={m.status} />
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-900">{m.name}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                  {m.description ?? 'No description.'}
                </p>
                <div className="mt-4">
                  <ProgressBar
                    value={m.stats.progressPercent}
                    label={`${m.stats.doneTasks}/${m.stats.totalTasks} tasks`}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Effort: {m.stats.estimatedHours}h / {m.stats.actualHours}h
                  </span>
                  <span>Target: {formatDate(m.targetDate)}</span>
                </div>
              </div>

              {(hasPermission('tasks.write') || hasPermission('tasks.delete')) && (
                <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                  {hasPermission('tasks.write') && (
                    <Button variant="secondary" size="sm" onClick={() => openEdit(m)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                  )}
                  {hasPermission('tasks.delete') && (
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(m)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Module' : 'Create Module'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Project">
            <select
              className={inputClass}
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              disabled={Boolean(editing)}
              required
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Module Name">
            <input
              className={inputClass}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </Field>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Status">
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {['PLANNED', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'ARCHIVED'].map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Order">
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.orderIndex}
                onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })}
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
