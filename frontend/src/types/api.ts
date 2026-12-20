export interface ApiEnvelope<T> {
  status: 'ok' | 'error'
  data: T
  message?: string
  meta?: {
    page: number
    limit: number
    total: number
    totalPages: number
    pageTotalHours?: number
  }
}

export interface UserSummary {
  id: string
  email: string
  fullName: string
  displayName?: string | null
  jobTitle?: string | null
  bio?: string | null
  experienceYears: number
  weeklyCapacityHours: number
  isActive: boolean
  isOwner: boolean
  lastLoginAt?: string | null
  createdAt: string
  roles: string[]
  permissions?: string[]
  skills?: Array<{
    id: string
    skillId: string
    name: string
    category: string
    proficiency: string
    yearsExperience: number
  }>
  projects?: Array<{
    id: string
    code: string
    name: string
    status: string
    projectRole: string
    allocationPercent: number
  }>
  latestAvailability?: {
    availableHours: number
    leaveHours: number
    weekStart: string
    notes?: string | null
  } | null
}

export interface RoleRecord {
  id: string
  name: string
  description?: string | null
  isSystem: boolean
  userCount: number
  permissions: string[]
}

export interface ProjectRecord {
  id: string
  code: string
  name: string
  description?: string | null
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED'
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  startDate?: string | null
  targetDate?: string | null
  archivedAt?: string | null
  owner: { id: string; fullName: string; email: string }
  memberCount: number
  members: Array<{
    id: string
    userId: string
    projectRole: string
    allocationPercent: number
    user: { id: string; fullName: string; email: string; jobTitle?: string | null }
  }>
  moduleCount: number
  evidenceCount: number
  repositoryCount: number
  stats: {
    totalTasks: number
    doneTasks: number
    blockedTasks: number
    overdueTasks: number
    estimatedHours: number
    actualHours: number
    progressPercent: number
  }
  createdAt: string
  updatedAt: string
}

export interface ModuleRecord {
  id: string
  projectId: string
  project: { id: string; code: string; name: string }
  name: string
  description?: string | null
  status: 'PLANNED' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'ARCHIVED'
  orderIndex: number
  startDate?: string | null
  targetDate?: string | null
  stats: {
    totalTasks: number
    doneTasks: number
    blockedTasks: number
    progressPercent: number
    estimatedHours: number
    actualHours: number
  }
}

export type TaskStatus =
  | 'BACKLOG'
  | 'TODO'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'IN_REVIEW'
  | 'DONE'
  | 'CANCELLED'

export type TaskType =
  | 'FEATURE'
  | 'BUG'
  | 'REFACTOR'
  | 'RESEARCH'
  | 'DOCUMENTATION'
  | 'TESTING'
  | 'DEVOPS'

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface TaskRecord {
  id: string
  projectId: string
  moduleId?: string | null
  parentTaskId?: string | null
  taskKey: string
  title: string
  description?: string | null
  type: TaskType
  status: TaskStatus
  priority: Priority
  assigneeId?: string | null
  dueDate?: string | null
  estimatedHours: number
  actualHours: number
  blockerReason?: string | null
  completedAt?: string | null
  project: { id: string; code: string; name: string }
  module?: { id: string; name: string } | null
  assignee?: { id: string; fullName: string; email: string } | null
  reporter?: { id: string; fullName: string; email: string }
  _count?: {
    subtasks: number
    comments: number
    dependencies: number
    evidence: number
    workLogs: number
  }
}

export interface TaskDetailRecord extends TaskRecord {
  subtasks: Array<{
    id: string
    taskKey: string
    title: string
    status: TaskStatus
    priority: Priority
  }>
  dependencies: Array<{
    id: string
    type: string
    dependsOnTask: { id: string; taskKey: string; title: string; status: TaskStatus }
  }>
  dependents: Array<{
    id: string
    type: string
    task: { id: string; taskKey: string; title: string; status: TaskStatus }
  }>
  comments: Array<{
    id: string
    body: string
    createdAt: string
    author: { id: string; fullName: string; email: string }
  }>
  reviews: Array<{
    id: string
    decision: string
    comments?: string | null
    createdAt: string
    reviewer: { id: string; fullName: string; email: string }
  }>
  evidence: Array<{
    id: string
    title: string
    type: string
    originalName?: string | null
    externalUrl?: string | null
    createdAt: string
  }>
}

export interface WorkloadResponse {
  disclaimer: string
  formula: string
  thresholds: {
    underUtilizedMax: number
    balancedMax: number
    overallocatedThreshold: number
  }
  summary: {
    memberCount: number
    totalAvailableCapacity: number
    totalAssignedEstimatedHours: number
    teamUtilizationPercent: number
    overallocatedCount: number
    underUtilizedCount: number
  }
  members: Array<{
    userId: string
    fullName: string
    email: string
    jobTitle?: string | null
    roles: string[]
    weeklyCapacityHours: number
    leaveHours: number
    availableCapacity: number
    assignedEstimatedHours: number
    actualHoursLogged: number
    remainingEffortHours: number
    capacityUtilizationPercent: number
    indicator: 'UNDER_UTILIZED' | 'BALANCED' | 'NEAR_CAPACITY' | 'OVERALLOCATED'
    activeTaskCount: number
    blockedTaskCount: number
    tasks: Array<{
      id: string
      taskKey: string
      title: string
      status: string
      estimatedHours: number
      project: { id: string; code: string; name: string }
    }>
  }>
}

export interface WorkLogRecord {
  id: string
  workDate: string
  hoursSpent: number
  summary: string
  progressPercent?: number | null
  blockers?: string | null
  user: { id: string; fullName: string; email: string }
  project: { id: string; code: string; name: string }
  task?: { id: string; taskKey: string; title: string } | null
}

export interface TimeEntryRecord {
  id: string
  startedAt: string
  durationMinutes: number
  description?: string | null
  user: { id: string; fullName: string; email: string }
  task: {
    id: string
    taskKey: string
    title: string
    project: { id: string; code: string; name: string }
  }
}

export interface EvidenceRecord {
  id: string
  projectId: string
  taskId?: string | null
  type: 'SCREENSHOT' | 'DOCUMENT' | 'TEST_REPORT' | 'DELIVERABLE' | 'GITHUB_REF' | 'OTHER'
  title: string
  description?: string | null
  originalName?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  checksumSha256?: string | null
  externalUrl?: string | null
  hasFile: boolean
  createdAt: string
  project: { id: string; code: string; name: string }
  task?: { id: string; taskKey: string; title: string } | null
  uploadedBy: { id: string; fullName: string; email: string }
}

export interface GitHubStatus {
  mode: string
  liveSyncAvailable: boolean
  message: string
}

export interface GitHubRepoRecord {
  id: string
  projectId: string
  owner: string
  name: string
  fullName: string
  url: string
  defaultBranch: string
  description?: string | null
  project: { id: string; code: string; name: string }
  _count: { activities: number }
}

export interface GitHubActivityRecord {
  id: string
  repositoryId: string
  type: 'COMMIT' | 'PULL_REQUEST' | 'REVIEW' | 'ISSUE' | 'RELEASE'
  referenceId: string
  title: string
  url?: string | null
  authorLogin?: string | null
  summary?: string | null
  status?: string | null
  occurredAt: string
  isManual: boolean
  repository: {
    id: string
    fullName: string
    project: { id: string; code: string; name: string }
  }
  task?: { id: string; taskKey: string; title: string } | null
}

export interface SkillRecord {
  id: string
  name: string
  category: string
  description?: string | null
  memberSkills: Array<{
    id: string
    proficiency: string
    yearsExperience: number
    user: { id: string; fullName: string; jobTitle?: string | null }
  }>
}

export interface LearningResourceRecord {
  id: string
  title: string
  type: string
  category: string
  url?: string | null
  description?: string | null
  addedBy?: { id: string; fullName: string } | null
}

export interface LearningRecord {
  id: string
  track: string
  topic: string
  concept: string
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'PRACTICING' | 'COMPLETED'
  hoursSpent: number
  progressPercent: number
  exercises?: string | null
  notes?: string | null
  skillsAcquired: string[]
  resourceUrl?: string | null
  orderIndex: number
  completedAt?: string | null
}

export interface LearningResponse {
  privacyNote: string
  summary: {
    totalTopics: number
    completedTopics: number
    inProgressTopics: number
    notStartedTopics: number
    totalHours: number
    overallProgressPercent: number
    skillsAcquired: string[]
  }
  records: LearningRecord[]
}

export interface ReportsOverview {
  kpis: {
    activeProjects: number
    totalTasks: number
    completedTasks: number
    blockedTasks: number
    overdueTasks: number
    evidenceRecords: number
    recentWorkLogHours: number
    trackedTimeMinutes: number
    timeEntryCount: number
    unreadNotifications: number
  }
  projectProgress: Array<{
    id: string
    code: string
    name: string
    status: string
    priority: string
    totalTasks: number
    doneTasks: number
    blockedTasks: number
    estimatedHours: number
    actualHours: number
    progressPercent: number
  }>
  taskDistribution: {
    byStatus: Record<string, number>
    byPriority: Record<string, number>
  }
  overdueTasks: Array<{
    id: string
    taskKey: string
    title: string
    status: string
    priority: string
    dueDate: string
    project: { id: string; code: string; name: string }
    assignee?: { id: string; fullName: string } | null
  }>
  blockedTasks: Array<{
    id: string
    taskKey: string
    title: string
    blockerReason?: string | null
    project: { id: string; code: string; name: string }
    assignee?: { id: string; fullName: string } | null
  }>
  workloadSummary: Array<{
    userId: string
    fullName: string
    availableCapacity: number
    assignedEstimatedHours: number
    utilizationPercent: number
  }>
  recentWorkLogs: Array<{
    id: string
    workDate: string
    hoursSpent: number
    summary: string
    user: { id: string; fullName: string }
    project: { id: string; code: string }
  }>
  githubActivitySummary: Array<{ type: string; count: number }>
  personalLearningSummary: {
    note: string
    totalTopics: number
    completedTopics: number
    totalHours: number
    overallProgressPercent: number
  }
}

export interface NotificationRecord {
  id: string
  type: string
  title: string
  message: string
  linkUrl?: string | null
  isRead: boolean
  createdAt: string
}

export interface AssistantInsights {
  mode: string
  disclaimer: string
  projectSummaries: string[]
  risks: Array<{ severity: 'HIGH' | 'MEDIUM' | 'LOW'; title: string; detail: string }>
  workloadRecommendations: string[]
}

export interface SystemSettingRecord {
  key: string
  value: Record<string, unknown>
  description?: string | null
  updatedAt: string
}

export interface AuditLogRecord {
  id: string
  action: string
  entityType: string
  entityId?: string | null
  ipAddress?: string | null
  createdAt: string
  actor?: { id: string; fullName: string; email: string } | null
}
