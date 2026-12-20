import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, LearningRecord, LearningResponse } from '../types/api.ts'
import { useToast } from '../hooks/useToast.tsx'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  KpiCard,
  LoadingState,
  Modal,
  PageHeader,
  ProgressBar,
  StatusBadge,
  inputClass,
} from '../components/ui.tsx'

export function LearningPage() {
  const { showSuccess, showError } = useToast()
  const [data, setData] = useState<LearningResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LearningRecord | null>(null)

  const [form, setForm] = useState({
    track: 'Backend Engineering',
    topic: '',
    concept: '',
    status: 'NOT_STARTED',
    hoursSpent: 0,
    progressPercent: 0,
    exercises: '',
    notes: '',
    skillsText: '',
    resourceUrl: '',
    orderIndex: 1,
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<ApiEnvelope<LearningResponse>>('/api/learning')
      setData(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load personal learning roadmap.')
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

  const openCreate = () => {
    setEditing(null)
    setForm({
      track: 'Backend Engineering',
      topic: '',
      concept: '',
      status: 'NOT_STARTED',
      hoursSpent: 0,
      progressPercent: 0,
      exercises: '',
      notes: '',
      skillsText: '',
      resourceUrl: '',
      orderIndex: (data?.records.length ?? 0) + 1,
    })
    setModalOpen(true)
  }

  const openEdit = (r: LearningRecord) => {
    setEditing(r)
    setForm({
      track: r.track,
      topic: r.topic,
      concept: r.concept,
      status: r.status,
      hoursSpent: r.hoursSpent,
      progressPercent: r.progressPercent,
      exercises: r.exercises ?? '',
      notes: r.notes ?? '',
      skillsText: r.skillsAcquired.join(', '),
      resourceUrl: r.resourceUrl ?? '',
      orderIndex: r.orderIndex,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const skillsAcquired = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const payload = {
        track: form.track,
        topic: form.topic,
        concept: form.concept,
        status: form.status,
        hoursSpent: form.hoursSpent,
        progressPercent: form.progressPercent,
        exercises: form.exercises || null,
        notes: form.notes || null,
        skillsAcquired,
        resourceUrl: form.resourceUrl || undefined,
        orderIndex: form.orderIndex,
      }
      if (editing) {
        await apiRequest(`/api/learning/${editing.id}`, { method: 'PATCH', body: payload })
        showSuccess('Learning topic updated.')
      } else {
        await apiRequest('/api/learning', { method: 'POST', body: payload })
        showSuccess('Learning topic added.')
      }
      setModalOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save learning topic.')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/learning/${id}`, { method: 'DELETE' })
      showSuccess('Topic removed.')
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete topic.')
    }
  }

  if (loading) return <LoadingState label="Loading your backend learning roadmap..." />
  if (error || !data) {
    return <ErrorBanner message={error ?? 'No learning data.'} onRetry={load} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Backend Learning Journey"
        description="Dedicated private roadmap covering backend concepts, exercises, notes, study hours, and skills acquired."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Topic
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span>{data.privacyNote}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Overall Progress"
          value={`${data.summary.overallProgressPercent}%`}
          tone="indigo"
        />
        <KpiCard
          label="Topics Completed"
          value={`${data.summary.completedTopics}/${data.summary.totalTopics}`}
          hint={`${data.summary.inProgressTopics} in progress`}
          tone="emerald"
        />
        <KpiCard
          label="Learning Hours"
          value={`${data.summary.totalHours}h`}
          tone="amber"
        />
        <KpiCard
          label="Skills Acquired"
          value={data.summary.skillsAcquired.length}
          tone="slate"
        />
      </div>

      {data.summary.skillsAcquired.length > 0 && (
        <Card className="p-4">
          <p className="mb-2 text-xs font-semibold text-slate-700">Acquired Backend Skills</p>
          <div className="flex flex-wrap gap-1.5">
            {data.summary.skillsAcquired.map((skill) => (
              <span
                key={skill}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
              >
                {skill}
              </span>
            ))}
          </div>
        </Card>
      )}

      {data.records.length === 0 ? (
        <EmptyState
          title="Start your backend roadmap"
          description="Add topics such as PostgreSQL indexing, authentication, transactions, or testing."
          action={<Button onClick={openCreate}>Add First Topic</Button>}
        />
      ) : (
        <div className="space-y-3">
          {data.records.map((rec) => (
            <Card key={rec.id} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                      #{rec.orderIndex}
                    </span>
                    <StatusBadge value={rec.status} />
                    <span className="text-[11px] text-slate-400">{rec.hoursSpent}h logged</span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{rec.topic}</h3>
                  <p className="mt-1 text-xs text-slate-600">{rec.concept}</p>
                  {rec.exercises && (
                    <p className="mt-2 text-xs text-slate-700">
                      <strong>Exercise:</strong> {rec.exercises}
                    </p>
                  )}
                  {rec.notes && (
                    <p className="mt-1 text-xs text-slate-500">
                      <strong>Notes:</strong> {rec.notes}
                    </p>
                  )}
                  <div className="mt-3 max-w-md">
                    <ProgressBar
                      value={rec.progressPercent}
                      color={rec.status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-indigo-600'}
                    />
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {rec.resourceUrl && (
                    <a
                      href={rec.resourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 p-1.5 text-indigo-600 hover:bg-indigo-50"
                      aria-label="Open learning resource"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => openEdit(rec)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(rec.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Learning Topic' : 'Add Learning Topic'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Topic">
                <input
                  className={inputClass}
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                  required
                />
              </Field>
            </div>
            <Field label="Order #">
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.orderIndex}
                onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })}
              />
            </Field>
          </div>
          <Field label="Core Concept">
            <textarea
              className={inputClass}
              rows={2}
              value={form.concept}
              onChange={(e) => setForm({ ...form, concept: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Status">
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {['NOT_STARTED', 'IN_PROGRESS', 'PRACTICING', 'COMPLETED'].map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Hours Spent">
              <input
                type="number"
                step="0.5"
                min={0}
                className={inputClass}
                value={form.hoursSpent}
                onChange={(e) => setForm({ ...form, hoursSpent: Number(e.target.value) })}
              />
            </Field>
            <Field label="Progress (%)">
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={form.progressPercent}
                onChange={(e) => setForm({ ...form, progressPercent: Number(e.target.value) })}
              />
            </Field>
          </div>
          <Field label="Hands-on Exercise">
            <textarea
              className={inputClass}
              rows={2}
              value={form.exercises}
              onChange={(e) => setForm({ ...form, exercises: e.target.value })}
            />
          </Field>
          <Field label="Personal Notes">
            <textarea
              className={inputClass}
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
          <Field label="Skills Acquired (comma separated)">
            <input
              className={inputClass}
              value={form.skillsText}
              onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
              placeholder="PostgreSQL, Indexing, Transactions"
            />
          </Field>
          <Field label="Resource URL (optional)">
            <input
              type="url"
              className={inputClass}
              value={form.resourceUrl}
              onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Add Topic'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
