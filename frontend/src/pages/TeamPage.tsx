import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Calendar, Plus, Search, Shield } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, RoleRecord, SkillRecord, UserSummary } from '../types/api.ts'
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

export function TeamPage() {
  const { user: currentUser, hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()
  const [members, setMembers] = useState<UserSummary[]>([])
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [availUser, setAvailUser] = useState<UserSummary | null>(null)
  const [skillUser, setSkillUser] = useState<UserSummary | null>(null)

  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    password: '',
    jobTitle: '',
    experienceYears: 2,
    weeklyCapacityHours: 40,
    roles: ['DEVELOPER'],
  })

  const [availForm, setAvailForm] = useState({
    weekStart: new Date().toISOString().slice(0, 10),
    availableHours: 40,
    leaveHours: 0,
    notes: '',
  })

  const [skillForm, setSkillForm] = useState({
    skillId: '',
    proficiency: 'INTERMEDIATE',
    yearsExperience: 1,
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
      const [uRes, rRes, sRes] = await Promise.all([
        apiRequest<ApiEnvelope<UserSummary[]>>(`/api/users${qs}`),
        apiRequest<ApiEnvelope<RoleRecord[]>>('/api/users/roles'),
        apiRequest<ApiEnvelope<SkillRecord[]>>('/api/knowledge/skills'),
      ])
      setMembers(uRes.data)
      setRoles(rRes.data)
      setSkills(sRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load team directory.')
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/users', { method: 'POST', body: newUser })
      showSuccess('Team member created.')
      setCreateOpen(false)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create user.')
    }
  }

  const handleSaveAvailability = async (e: FormEvent) => {
    e.preventDefault()
    if (!availUser) return
    try {
      await apiRequest(`/api/users/${availUser.id}/availability`, {
        method: 'POST',
        body: availForm,
      })
      showSuccess('Availability updated.')
      setAvailUser(null)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update availability.')
    }
  }

  const handleSaveSkill = async (e: FormEvent) => {
    e.preventDefault()
    if (!skillUser || !skillForm.skillId) return
    try {
      await apiRequest(`/api/users/${skillUser.id}/skills`, {
        method: 'POST',
        body: skillForm,
      })
      showSuccess('Member skill updated.')
      setSkillUser(null)
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update skill.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="Engineering directory, RBAC roles, skill profiles, project assignments, and weekly availability."
        actions={
          hasPermission('users.manage') && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Add Member
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="relative max-w-sm">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members..."
            className={`${inputClass} pl-9`}
          />
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading team directory..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {members.map((m) => {
            const canEditSelf =
              currentUser?.id === m.id ||
              currentUser?.roles.includes('ADMIN') ||
              currentUser?.roles.includes('TEAM_LEAD')
            return (
              <Card key={m.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">
                      {m.fullName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{m.fullName}</h3>
                      <p className="text-xs text-slate-500">{m.jobTitle ?? 'Team Member'}</p>
                      <p className="text-[11px] text-slate-400">{m.email}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    {m.roles.map((r) => (
                      <StatusBadge key={r} value={r} />
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center text-xs">
                  <div>
                    <p className="text-slate-500">Experience</p>
                    <p className="font-semibold text-slate-900">{m.experienceYears} yrs</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Base Cap.</p>
                    <p className="font-semibold text-slate-900">{m.weeklyCapacityHours}h/wk</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Leave</p>
                    <p className="font-semibold text-slate-900">
                      {m.latestAvailability?.leaveHours ?? 0}h
                    </p>
                  </div>
                </div>

                {m.skills && m.skills.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-500">Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.skills.map((s) => (
                        <span
                          key={s.id}
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                        >
                          {s.name} · <span className="text-slate-400">{s.proficiency}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {m.projects && m.projects.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-500">Projects</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.projects.map((p) => (
                        <span
                          key={p.id}
                          className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                        >
                          {p.code} ({p.allocationPercent}%)
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {canEditSelf && (
                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setAvailUser(m)
                        setAvailForm({
                          weekStart: new Date().toISOString().slice(0, 10),
                          availableHours: m.latestAvailability?.availableHours ?? m.weeklyCapacityHours,
                          leaveHours: m.latestAvailability?.leaveHours ?? 0,
                          notes: m.latestAvailability?.notes ?? '',
                        })
                      }}
                    >
                      <Calendar className="h-3.5 w-3.5" /> Availability
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSkillUser(m)
                        setSkillForm({
                          skillId: skills[0]?.id ?? '',
                          proficiency: 'INTERMEDIATE',
                          yearsExperience: 1,
                        })
                      }}
                    >
                      Add Skill
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Role Matrix */}
      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Shield className="h-4 w-4 text-indigo-600" /> Roles & Permissions Matrix
        </h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {roles.map((r) => (
            <div key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between">
                <StatusBadge value={r.name} />
                <span className="text-slate-500">{r.userCount} user(s)</span>
              </div>
              <p className="mt-2 text-slate-600">{r.description}</p>
              <p className="mt-2 text-[11px] font-medium text-slate-500">
                {r.permissions.length} permissions granted
              </p>
            </div>
          ))}
        </div>
      </Card>

      {/* Create User Modal */}
      <Modal open={createOpen} title="Add Team Member" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateUser} className="space-y-4">
          <Field label="Full Name">
            <input
              className={inputClass}
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email">
              <input
                type="email"
                className={inputClass}
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                required
              />
            </Field>
            <Field label="Temporary Password">
              <input
                type="password"
                minLength={8}
                className={inputClass}
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                required
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Job Title">
              <input
                className={inputClass}
                value={newUser.jobTitle}
                onChange={(e) => setNewUser({ ...newUser, jobTitle: e.target.value })}
              />
            </Field>
            <Field label="Experience (yrs)">
              <input
                type="number"
                step="0.5"
                min={0}
                className={inputClass}
                value={newUser.experienceYears}
                onChange={(e) =>
                  setNewUser({ ...newUser, experienceYears: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Weekly Cap. (hrs)">
              <input
                type="number"
                min={1}
                max={80}
                className={inputClass}
                value={newUser.weeklyCapacityHours}
                onChange={(e) =>
                  setNewUser({ ...newUser, weeklyCapacityHours: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          <Field label="Role">
            <select
              className={inputClass}
              value={newUser.roles[0]}
              onChange={(e) => setNewUser({ ...newUser, roles: [e.target.value] })}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Member</Button>
          </div>
        </form>
      </Modal>

      {/* Availability Modal */}
      <Modal
        open={Boolean(availUser)}
        title={`Weekly Availability — ${availUser?.fullName ?? ''}`}
        onClose={() => setAvailUser(null)}
      >
        <form onSubmit={handleSaveAvailability} className="space-y-4">
          <Field label="Week of">
            <input
              type="date"
              className={inputClass}
              value={availForm.weekStart}
              onChange={(e) => setAvailForm({ ...availForm, weekStart: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Available Hours">
              <input
                type="number"
                min={0}
                max={80}
                className={inputClass}
                value={availForm.availableHours}
                onChange={(e) =>
                  setAvailForm({ ...availForm, availableHours: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Leave / PTO Hours">
              <input
                type="number"
                min={0}
                max={80}
                className={inputClass}
                value={availForm.leaveHours}
                onChange={(e) =>
                  setAvailForm({ ...availForm, leaveHours: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          <Field label="Notes">
            <input
              className={inputClass}
              value={availForm.notes}
              onChange={(e) => setAvailForm({ ...availForm, notes: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAvailUser(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Availability</Button>
          </div>
        </form>
      </Modal>

      {/* Skill Modal */}
      <Modal
        open={Boolean(skillUser)}
        title={`Add / Update Skill — ${skillUser?.fullName ?? ''}`}
        onClose={() => setSkillUser(null)}
      >
        <form onSubmit={handleSaveSkill} className="space-y-4">
          <Field label="Skill">
            <select
              className={inputClass}
              value={skillForm.skillId}
              onChange={(e) => setSkillForm({ ...skillForm, skillId: e.target.value })}
              required
            >
              {skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Proficiency">
              <select
                className={inputClass}
                value={skillForm.proficiency}
                onChange={(e) => setSkillForm({ ...skillForm, proficiency: e.target.value })}
              >
                {['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Years Experience">
              <input
                type="number"
                step="0.5"
                min={0}
                className={inputClass}
                value={skillForm.yearsExperience}
                onChange={(e) =>
                  setSkillForm({ ...skillForm, yearsExperience: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSkillUser(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Skill</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
