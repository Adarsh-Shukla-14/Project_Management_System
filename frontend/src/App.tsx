import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth.tsx'
import { ToastProvider } from './hooks/useToast.tsx'
import { Layout } from './components/Layout.tsx'
import { LoadingState } from './components/ui.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { ProjectsPage } from './pages/ProjectsPage.tsx'
import { TeamPage } from './pages/TeamPage.tsx'
import { ModulesPage } from './pages/ModulesPage.tsx'
import { TasksPage } from './pages/TasksPage.tsx'
import { WorkloadPage } from './pages/WorkloadPage.tsx'
import { WorkLogsPage } from './pages/WorkLogsPage.tsx'
import { EvidencePage } from './pages/EvidencePage.tsx'
import { GitHubPage } from './pages/GitHubPage.tsx'
import { KnowledgePage } from './pages/KnowledgePage.tsx'
import { LearningPage } from './pages/LearningPage.tsx'
import { ReportsPage } from './pages/ReportsPage.tsx'
import { NotificationsPage } from './pages/NotificationsPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'

function ProtectedApp() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState label="Initializing workspace..." />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/modules" element={<ModulesPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/workload" element={<WorkloadPage />} />
        <Route path="/work-logs" element={<WorkLogsPage />} />
        <Route path="/evidence" element={<EvidencePage />} />
        <Route path="/github" element={<GitHubPage />} />
        <Route path="/knowledge" element={<KnowledgePage />} />
        <Route path="/learning" element={<LearningPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/*" element={<ProtectedApp />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
