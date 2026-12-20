import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, GitBranch, Info, Plus } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type {
  ApiEnvelope,
  GitHubActivityRecord,
  GitHubRepoRecord,
  GitHubStatus,
  ProjectRecord,
  TaskRecord,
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

export function GitHubPage() {
  const { hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [status, setStatus] = useState<GitHubStatus | null>(null)
  const [repos, setRepos] = useState<GitHubRepoRecord[]>([])
  const [activities, setActivities] = useState<GitHubActivityRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [repoModal, setRepoModal] = useState(false)
  const [activityModal, setActivityModal] = useState(false)

  const [repoForm, setRepoForm] = useState({
    projectId: '',
    owner: '',
    name: '',
    url: '',
    defaultBranch: 'main',
    description: '',
  })

  const [actForm, setActForm] = useState({
    repositoryId: '',
    taskId: '',
    type: 'COMMIT',
    referenceId: '',
    title: '',
    url: '',
    authorLogin: '',
    status: 'open',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [sRes, rRes, aRes, pRes, tRes] = await Promise.all([
        apiRequest<ApiEnvelope<GitHubStatus>>('/api/github/status'),
        apiRequest<ApiEnvelope<GitHubRepoRecord[]>>('/api/github/repositories'),
        apiRequest<ApiEnvelope<GitHubActivityRecord[]>>('/api/github/activities'),
        apiRequest<ApiEnvelope<ProjectRecord[]>>('/api/projects'),
        apiRequest<ApiEnvelope<TaskRecord[]>>('/api/tasks?limit=100'),
      ])
      setStatus(sRes.data)
      setRepos(rRes.data)
      setActivities(aRes.data)
      setProjects(pRes.data)
      setTasks(tRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load GitHub data.')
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

  const handleSaveRepo = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/github/repositories', { method: 'POST', body: repoForm })
      showSuccess('Repository registered.')
      setRepoModal(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to register repository.')
    }
  }

  const handleSaveActivity = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/github/activities', {
        method: 'POST',
        body: {
          ...actForm,
          taskId: actForm.taskId || null,
          url: actForm.url || undefined,
        },
      })
      showSuccess('Activity reference recorded.')
      setActivityModal(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to record activity.')
    }
  }

  if (loading) return <LoadingState label="Loading GitHub references..." />
  if (error) return <ErrorBanner message={error} onRetry={load} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="GitHub Activity"
        description="Register project repositories and link commits, pull requests, and reviews to tasks."
        actions={
          hasPermission('github.manage') && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setRepoForm({
                    projectId: projects[0]?.id ?? '',
                    owner: '',
                    name: '',
                    url: '',
                    defaultBranch: 'main',
                    description: '',
                  })
                  setRepoModal(true)
                }}
              >
                <Plus className="h-4 w-4" /> Register Repo
              </Button>
              <Button
                onClick={() => {
                  setActForm({
                    repositoryId: repos[0]?.id ?? '',
                    taskId: '',
                    type: 'COMMIT',
                    referenceId: '',
                    title: '',
                    url: '',
                    authorLogin: '',
                    status: 'merged',
                  })
                  setActivityModal(true)
                }}
                disabled={repos.length === 0}
              >
                <Plus className="h-4 w-4" /> Record Reference
              </Button>
            </>
          )
        }
      />

      {status && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Integration Mode: {status.mode}</p>
            <p className="mt-0.5">{status.message}</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {repos.map((repo) => (
          <Card key={repo.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-indigo-600" />
                <h3 className="font-mono text-sm font-bold text-slate-900">{repo.fullName}</h3>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold">
                {repo.project.code}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {repo.description ?? 'No description.'}
            </p>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>
                Branch: <code className="font-mono">{repo.defaultBranch}</code> ·{' '}
                {repo._count.activities} reference(s)
              </span>
              <a
                href={repo.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
              >
                Open <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Recorded Activity References</h2>
        </div>
        {activities.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No activity references yet"
              description="Record a commit SHA, pull request, or review link manually."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {activities.map((act) => (
              <div key={act.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={act.type} />
                    <span className="font-mono font-semibold text-slate-700">
                      {act.referenceId}
                    </span>
                    <span className="font-semibold text-slate-900">{act.title}</span>
                    {act.isManual && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                        manual
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {act.repository.fullName}
                    {act.task ? ` · Linked to ${act.task.taskKey}` : ''}
                    {act.authorLogin ? ` · by ${act.authorLogin}` : ''} ·{' '}
                    {formatDate(act.occurredAt)}
                  </p>
                </div>
                {act.url && (
                  <a
                    href={act.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 font-medium text-indigo-600 hover:underline"
                  >
                    View
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={repoModal} title="Register GitHub Repository" onClose={() => setRepoModal(false)}>
        <form onSubmit={handleSaveRepo} className="space-y-4">
          <Field label="Project">
            <select
              className={inputClass}
              value={repoForm.projectId}
              onChange={(e) => setRepoForm({ ...repoForm, projectId: e.target.value })}
              required
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Owner / Org">
              <input
                className={inputClass}
                value={repoForm.owner}
                onChange={(e) => setRepoForm({ ...repoForm, owner: e.target.value })}
                required
              />
            </Field>
            <Field label="Repository Name">
              <input
                className={inputClass}
                value={repoForm.name}
                onChange={(e) => setRepoForm({ ...repoForm, name: e.target.value })}
                required
              />
            </Field>
          </div>
          <Field label="Repository URL">
            <input
              type="url"
              className={inputClass}
              value={repoForm.url}
              onChange={(e) => setRepoForm({ ...repoForm, url: e.target.value })}
              placeholder="https://github.com/org/repo"
              required
            />
          </Field>
          <Field label="Default Branch">
            <input
              className={inputClass}
              value={repoForm.defaultBranch}
              onChange={(e) => setRepoForm({ ...repoForm, defaultBranch: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRepoModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Register</Button>
          </div>
        </form>
      </Modal>

      <Modal open={activityModal} title="Record GitHub Reference" onClose={() => setActivityModal(false)}>
        <form onSubmit={handleSaveActivity} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Repository">
              <select
                className={inputClass}
                value={actForm.repositoryId}
                onChange={(e) => setActForm({ ...actForm, repositoryId: e.target.value })}
                required
              >
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Type">
              <select
                className={inputClass}
                value={actForm.type}
                onChange={(e) => setActForm({ ...actForm, type: e.target.value })}
              >
                {['COMMIT', 'PULL_REQUEST', 'REVIEW', 'ISSUE', 'RELEASE'].map((t) => (
                  <option key={t} value={t}>
                    {t.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ref ID (SHA / PR#)">
              <input
                className={inputClass}
                value={actForm.referenceId}
                onChange={(e) => setActForm({ ...actForm, referenceId: e.target.value })}
                placeholder="abc1234 or #42"
                required
              />
            </Field>
            <Field label="Linked Task (optional)">
              <select
                className={inputClass}
                value={actForm.taskId}
                onChange={(e) => setActForm({ ...actForm, taskId: e.target.value })}
              >
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.taskKey} — {t.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Title">
            <input
              className={inputClass}
              value={actForm.title}
              onChange={(e) => setActForm({ ...actForm, title: e.target.value })}
              required
            />
          </Field>
          <Field label="URL (optional)">
            <input
              type="url"
              className={inputClass}
              value={actForm.url}
              onChange={(e) => setActForm({ ...actForm, url: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setActivityModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Record Reference</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
