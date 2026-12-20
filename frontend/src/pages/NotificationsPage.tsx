import { useCallback, useEffect, useState } from 'react'
import { CheckCheck, RefreshCw } from 'lucide-react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, NotificationRecord } from '../types/api.ts'
import { useToast } from '../hooks/useToast.tsx'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatusBadge,
  formatDate,
} from '../components/ui.tsx'

export function NotificationsPage() {
  const { showSuccess, showError } = useToast()
  const [items, setItems] = useState<NotificationRecord[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<
        ApiEnvelope<{ unreadCount: number; notifications: NotificationRecord[] }>
      >('/api/notifications')
      setItems(res.data.notifications)
      setUnreadCount(res.data.unreadCount)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.')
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

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' })
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to mark read.')
    }
  }

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' })
      showSuccess('All notifications marked read.')
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to mark all read.')
    }
  }

  const scanReminders = async () => {
    try {
      const res = await apiRequest<
        ApiEnvelope<{ scannedTasks: number; remindersCreated: number }>
      >('/api/notifications/scan-reminders', { method: 'POST' })
      showSuccess(
        `Scanned ${res.data.scannedTasks} task(s); created ${res.data.remindersCreated} reminder(s).`,
      )
      void load()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to scan reminders.')
    }
  }

  if (loading) return <LoadingState label="Loading notifications..." />
  if (error) return <ErrorBanner message={error} onRetry={load} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={`${unreadCount} unread alert(s) covering assignments, due dates, blockers, and reviews.`}
        actions={
          <>
            <Button variant="secondary" onClick={scanReminders}>
              <RefreshCw className="h-4 w-4" /> Scan Due-Date Reminders
            </Button>
            {unreadCount > 0 && (
              <Button onClick={markAllRead}>
                <CheckCheck className="h-4 w-4" /> Mark All Read
              </Button>
            )}
          </>
        }
      />

      {items.length === 0 ? (
        <EmptyState title="Inbox clear" description="You have no notifications right now." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n.id}
              className={`p-4 ${n.isRead ? 'bg-white' : 'border-indigo-200 bg-indigo-50/40'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={n.type} />
                    <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    <span className="text-[11px] text-slate-400">{formatDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                </div>
                {!n.isRead && (
                  <Button variant="secondary" size="sm" onClick={() => markRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
