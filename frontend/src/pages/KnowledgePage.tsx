import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, Plus } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, LearningResourceRecord, SkillRecord } from '../types/api.ts'
import { useAuth } from '../hooks/useAuth.tsx'
import { useToast } from '../hooks/useToast.tsx'
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  LoadingState,
  Modal,
  PageHeader,
  StatusBadge,
  inputClass,
} from '../components/ui.tsx'

export function KnowledgePage() {
  const { hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [resources, setResources] = useState<LearningResourceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [skillModal, setSkillModal] = useState(false)
  const [resModal, setResModal] = useState(false)

  const [skillForm, setSkillForm] = useState({ name: '', category: 'BACKEND', description: '' })
  const [resForm, setResForm] = useState({
    title: '',
    type: 'DOCUMENTATION',
    category: 'BACKEND',
    url: '',
    description: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [sRes, rRes] = await Promise.all([
        apiRequest<ApiEnvelope<SkillRecord[]>>('/api/knowledge/skills'),
        apiRequest<ApiEnvelope<LearningResourceRecord[]>>('/api/knowledge/resources'),
      ])
      setSkills(sRes.data)
      setResources(rRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load knowledge hub.')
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

  const handleAddSkill = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/knowledge/skills', { method: 'POST', body: skillForm })
      showSuccess('Skill added to directory.')
      setSkillModal(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add skill.')
    }
  }

  const handleAddResource = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/knowledge/resources', {
        method: 'POST',
        body: { ...resForm, url: resForm.url || undefined },
      })
      showSuccess('Learning resource added.')
      setResModal(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add resource.')
    }
  }

  if (loading) return <LoadingState label="Loading knowledge hub..." />
  if (error) return <ErrorBanner message={error} onRetry={load} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge & Skills"
        description="Shared engineering skill directory and curated technical resources."
        actions={
          <>
            {hasPermission('knowledge.manage') && (
              <Button variant="secondary" onClick={() => setSkillModal(true)}>
                <Plus className="h-4 w-4" /> Add Skill
              </Button>
            )}
            <Button onClick={() => setResModal(true)}>
              <Plus className="h-4 w-4" /> Add Resource
            </Button>
          </>
        }
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Skill Directory ({skills.length})</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((skill) => (
            <Card key={skill.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{skill.name}</h3>
                <StatusBadge value={skill.category} />
              </div>
              <p className="mt-1 text-xs text-slate-500">{skill.description ?? 'No description.'}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {skill.memberSkills.length === 0 ? (
                  <span className="text-[11px] text-slate-400">No members listed yet</span>
                ) : (
                  skill.memberSkills.map((ms) => (
                    <span
                      key={ms.id}
                      className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                    >
                      {ms.user.fullName} · {ms.proficiency}
                    </span>
                  ))
                )}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">
          Shared Learning Resources ({resources.length})
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {resources.map((res) => (
            <Card key={res.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex gap-1.5">
                    <StatusBadge value={res.category} />
                    <StatusBadge value={res.type} />
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{res.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{res.description ?? ''}</p>
                </div>
                {res.url && (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-indigo-600 hover:bg-indigo-50"
                    aria-label="Open resource"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Modal open={skillModal} title="Add Skill" onClose={() => setSkillModal(false)}>
        <form onSubmit={handleAddSkill} className="space-y-4">
          <Field label="Name">
            <input
              className={inputClass}
              value={skillForm.name}
              onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
              required
            />
          </Field>
          <Field label="Category">
            <select
              className={inputClass}
              value={skillForm.category}
              onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })}
            >
              {['BACKEND', 'FRONTEND', 'DATABASE', 'DEVOPS', 'TESTING', 'ARCHITECTURE', 'SECURITY', 'TOOLING', 'OTHER'].map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={2}
              value={skillForm.description}
              onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSkillModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Skill</Button>
          </div>
        </form>
      </Modal>

      <Modal open={resModal} title="Add Learning Resource" onClose={() => setResModal(false)}>
        <form onSubmit={handleAddResource} className="space-y-4">
          <Field label="Title">
            <input
              className={inputClass}
              value={resForm.title}
              onChange={(e) => setResForm({ ...resForm, title: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <select
                className={inputClass}
                value={resForm.type}
                onChange={(e) => setResForm({ ...resForm, type: e.target.value })}
              >
                {['DOCUMENTATION', 'COURSE', 'BOOK', 'VIDEO', 'ARTICLE', 'EXERCISE', 'PROJECT'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Category">
              <select
                className={inputClass}
                value={resForm.category}
                onChange={(e) => setResForm({ ...resForm, category: e.target.value })}
              >
                {['BACKEND', 'FRONTEND', 'DATABASE', 'DEVOPS', 'TESTING', 'ARCHITECTURE', 'SECURITY'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ),
                )}
              </select>
            </Field>
          </div>
          <Field label="URL">
            <input
              type="url"
              className={inputClass}
              value={resForm.url}
              onChange={(e) => setResForm({ ...resForm, url: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <textarea
              className={inputClass}
              rows={2}
              value={resForm.description}
              onChange={(e) => setResForm({ ...resForm, description: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Resource</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
