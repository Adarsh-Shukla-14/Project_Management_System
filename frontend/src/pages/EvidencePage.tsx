import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, EvidenceRecord, ProjectRecord, TaskRecord } from '../types/api.ts'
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

export function EvidencePage() {
  const { user, hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [items, setItems] = useState<EvidenceRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const [form, setForm] = useState({
    projectId: '',
    taskId: '',
    type: 'DOCUMENT',
    title: '',
    description: '',
    externalUrl: '',
  })
  const [file, setFile] = useState<File | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [eRes, pRes, tRes] = await Promise.all([
        apiRequest<ApiEnvelope<EvidenceRecord[]>>('/api/evidence'),
        apiRequest<ApiEnvelope<ProjectRecord[]>>('/api/projects'),
        apiRequest<ApiEnvelope<TaskRecord[]>>('/api/tasks?limit=100'),
      ])
      setItems(eRes.data)
      setProjects(pRes.data)
      setTasks(tRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load evidence records.')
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const fd = new FormData()
      fd.append('projectId', form.projectId)
      if (form.taskId) fd.append('taskId', form.taskId)
      fd.append('type', form.type)
      fd.append('title', form.title)
      if (form.description) fd.append('description', form.description)
      if (form.externalUrl) fd.append('externalUrl', form.externalUrl)
      if (file) fd.append('file', file)

      await apiRequest('/api/evidence', { method: 'POST', body: fd })
      showSuccess('Evidence attached securely.')
      setModalOpen(false)
      setFile(null)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to upload evidence.')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/evidence/${id}`, { method: 'DELETE' })
      showSuccess('Evidence deleted.')
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete evidence.')
    }
  }

  const filteredTasks = tasks.filter((t) => !form.projectId || t.projectId === form.projectId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evidence Management"
        description="Attach transparent task-linked screenshots, test reports, deliverables, and GitHub references. Files are stored outside public web directories and served only via authorized endpoints."
        actions={
          hasPermission('evidence.write') && (
            <Button
              onClick={() => {
                setForm({
                  projectId: projects[0]?.id ?? '',
                  taskId: '',
                  type: 'DOCUMENT',
                  title: '',
                  description: '',
                  externalUrl: '',
                })
                setFile(null)
                setModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Attach Evidence
            </Button>
          )
        }
      />

      {loading ? (
        <LoadingState label="Loading evidence records..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No evidence attached"
          description="Upload a test report, screenshot, document, or link a GitHub reference."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge value={item.type} />
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                      {item.project.code}
                    </span>
                    {item.task && (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700">
                        {item.task.taskKey}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.description ?? 'No description.'}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                <p>
                  Uploaded by <strong>{item.uploadedBy.fullName}</strong> on{' '}
                  {formatDate(item.createdAt)}
                </p>
                {item.originalName && (
                  <p>
                    File: <code className="font-mono">{item.originalName}</code> (
                    {item.sizeBytes ? `${Math.round(item.sizeBytes / 1024)} KB` : '—'})
                  </p>
                )}
                {item.checksumSha256 && (
                  <p className="truncate font-mono text-[10px] text-slate-400">
                    SHA-256: {item.checksumSha256}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {item.hasFile && (
                  <a
                    href={`/api/evidence/${item.id}/download`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                )}
                {item.externalUrl && (
                  <a
                    href={item.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open Link
                  </a>
                )}
                {(item.uploadedBy.id === user?.id || user?.roles.includes('ADMIN')) && (
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Attach Task Evidence" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Project">
              <select
                className={inputClass}
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value, taskId: '' })}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Task (optional)">
              <select
                className={inputClass}
                value={form.taskId}
                onChange={(e) => setForm({ ...form, taskId: e.target.value })}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <select
                className={inputClass}
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                {['SCREENSHOT', 'DOCUMENT', 'TEST_REPORT', 'DELIVERABLE', 'GITHUB_REF', 'OTHER'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t.replaceAll('_', ' ')}
                    </option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Title">
              <input
                className={inputClass}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label="Upload File (PNG, JPG, WEBP, PDF, TXT, MD, CSV, JSON, LOG)">
            <input
              type="file"
              className={inputClass}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="OR External / GitHub URL">
            <input
              type="url"
              className={inputClass}
              value={form.externalUrl}
              onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
              placeholder="https://github.com/..."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Evidence</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
