import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, AuditLogRecord, SystemSettingRecord } from '../types/api.ts'
import { useAuth } from '../hooks/useAuth.tsx'
import { useToast } from '../hooks/useToast.tsx'
import {
  Button,
  Card,
  Field,
  PageHeader,
  formatDate,
  inputClass,
} from '../components/ui.tsx'

export function SettingsPage() {
  const { user, refreshUser, hasPermission } = useAuth()
  const { showSuccess, showError } = useToast()

  const [profile, setProfile] = useState({
    fullName: user?.fullName ?? '',
    jobTitle: user?.jobTitle ?? '',
    bio: user?.bio ?? '',
    weeklyCapacityHours: user?.weeklyCapacityHours ?? 40,
  })

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
  })

  const [thresholds, setThresholds] = useState({
    underUtilizedMax: 50,
    balancedMax: 85,
    overallocatedThreshold: 100,
  })

  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([])

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiRequest<ApiEnvelope<SystemSettingRecord[]>>('/api/settings')
      const wt = res.data.find((s) => s.key === 'workload.thresholds')
      if (wt) {
        setThresholds({
          underUtilizedMax: Number(wt.value.underUtilizedMax ?? 50),
          balancedMax: Number(wt.value.balancedMax ?? 85),
          overallocatedThreshold: Number(wt.value.overallocatedThreshold ?? 100),
        })
      }
      if (hasPermission('audit.read')) {
        const auditRes = await apiRequest<ApiEnvelope<AuditLogRecord[]>>('/api/settings/audit-logs')
        setAuditLogs(auditRes.data)
      }
    } catch {
      // ignore if restricted
    }
  }, [hasPermission])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSettings()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadSettings])

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/auth/profile', { method: 'PATCH', body: profile })
      await refreshUser()
      showSuccess('Profile updated.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update profile.')
    }
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/auth/change-password', { method: 'POST', body: pwForm })
      setPwForm({ currentPassword: '', newPassword: '' })
      showSuccess('Password updated.')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update password.')
    }
  }

  const handleSaveThresholds = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await apiRequest('/api/settings/workload-thresholds', {
        method: 'PUT',
        body: thresholds,
      })
      showSuccess('Workload thresholds saved.')
      void loadSettings()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update thresholds.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, account security, workload indicator thresholds, and audit log."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">My Profile</h2>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <Field label="Full Name">
              <input
                className={inputClass}
                value={profile.fullName}
                onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                required
              />
            </Field>
            <Field label="Job Title">
              <input
                className={inputClass}
                value={profile.jobTitle}
                onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })}
              />
            </Field>
            <Field label="Weekly Capacity (hours)">
              <input
                type="number"
                min={1}
                max={80}
                className={inputClass}
                value={profile.weeklyCapacityHours}
                onChange={(e) =>
                  setProfile({ ...profile, weeklyCapacityHours: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Bio">
              <textarea
                className={inputClass}
                rows={2}
                value={profile.bio}
                onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
              />
            </Field>
            <Button type="submit">Save Profile</Button>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Change Password</h2>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <Field label="Current Password">
              <input
                type="password"
                className={inputClass}
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                required
              />
            </Field>
            <Field label="New Password (min 8 chars)">
              <input
                type="password"
                minLength={8}
                className={inputClass}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                required
              />
            </Field>
            <Button type="submit" variant="secondary">
              Update Password
            </Button>
          </form>
        </Card>
      </div>

      {hasPermission('settings.manage') && (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Configurable Workload Thresholds (%)
          </h2>
          <form onSubmit={handleSaveThresholds} className="grid gap-4 sm:grid-cols-4 sm:items-end">
            <Field label="Under-utilized Max %">
              <input
                type="number"
                className={inputClass}
                value={thresholds.underUtilizedMax}
                onChange={(e) =>
                  setThresholds({ ...thresholds, underUtilizedMax: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Balanced Max %">
              <input
                type="number"
                className={inputClass}
                value={thresholds.balancedMax}
                onChange={(e) =>
                  setThresholds({ ...thresholds, balancedMax: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Overallocated Above %">
              <input
                type="number"
                className={inputClass}
                value={thresholds.overallocatedThreshold}
                onChange={(e) =>
                  setThresholds({ ...thresholds, overallocatedThreshold: Number(e.target.value) })
                }
              />
            </Field>
            <Button type="submit">Save Thresholds</Button>
          </form>
        </Card>
      )}

      {hasPermission('audit.read') && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Security & Audit Log</h2>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 px-5 py-2.5">
                <div>
                  <span className="font-mono font-semibold text-indigo-700">{log.action}</span>{' '}
                  <span className="text-slate-600">
                    on {log.entityType} by {log.actor?.fullName ?? 'system'}
                  </span>
                </div>
                <span className="text-slate-400">{formatDate(log.createdAt)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
