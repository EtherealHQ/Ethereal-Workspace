export type WorkspaceRole =
  | "owner"
  | "admin"
  | "project_manager"
  | "developer"
  | "qa"
  | "viewer"

export interface SentEmailRecord {
  id: string
  workspace_id: string
  to: string
  subject: string
  body_text: string
  event_type: string
  provider: string
  status: string
  sent_at: string
}

export interface UserDto {
  id: string
  email: string
  full_name: string
  avatar_url?: string | null
  is_sandbox: boolean
  must_change_password?: boolean
  created_at: string
}

export interface WorkspaceSummaryDto {
  id: string
  name: string
  slug: string
  icon: string
  role: WorkspaceRole
  is_sandbox: boolean
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: UserDto
  active_workspace: WorkspaceSummaryDto
  workspaces: WorkspaceSummaryDto[]
}

export interface CustomRole {
  id: string
  workspace_id: string
  slug: string
  name: string
  description: string
  permissions: string[]
  is_system: boolean
  created_at: string
}

export const SOD_PERMISSIONS = [
  { key: "team.manage", label: "Manage Team & Provision Accounts", group: "Identity & SoD" },
  { key: "roles.manage", label: "Create & Edit Custom Roles (SoD)", group: "Identity & SoD" },
  { key: "branding.manage", label: "Manage White-Label Branding & Logos", group: "Administration" },
  { key: "projects.manage", label: "Create & Archive Projects", group: "Delivery" },
  { key: "sprints.manage", label: "Start, Edit & Complete Sprints", group: "Delivery" },
  { key: "issues.write", label: "Create, Edit & Move Kanban Issues", group: "Execution" },
  { key: "issues.assign", label: "Assign Issues to Teammates", group: "Execution" },
  { key: "issues.approve", label: "Approve & Verify In Review -> Done (SoD)", group: "Quality & SoD" },
  { key: "docs.write", label: "Create & Edit Team Wiki Docs", group: "Knowledge" },
  { key: "notifications.send", label: "Send Workspace Emails & Mentions", group: "Communication" },
  { key: "vault.read", label: "View Confidential Files & Internal Secrets", group: "Security & Vault" },
  { key: "vault.manage", label: "Upload Confidential Files & Manage Secrets", group: "Security & Vault" },
] as const

export interface MemberView {
  membership_id: string
  workspace_id: string
  user_id: string
  email: string
  full_name: string
  avatar_url?: string | null
  role: WorkspaceRole
  custom_role_id?: string | null
  custom_role_name?: string | null
  permissions?: string[]
  joined_at: string
}

export type ProjectStatus = "active" | "paused" | "completed" | "archived"
export type CycleStatus = "planned" | "active" | "completed"
export type IssueType = "epic" | "story" | "task" | "bug"
export type TaskStatus = "backlog" | "todo" | "in_progress" | "in_review" | "done"
export type TaskPriority = "urgent" | "high" | "medium" | "low"
export type ShortcutCategory =
  | "website"
  | "repo"
  | "cloud"
  | "design"
  | "docs"
  | "analytics"
  | "custom"

export interface Shortcut {
  id: string
  workspace_id: string
  project_id?: string | null
  title: string
  url: string
  category: ShortcutCategory
  description?: string | null
  is_pinned: boolean
  created_by: string
  created_at: string
  updated_at: string
}

export type StorageFolder = "covers" | "media" | "files" | "private"

export interface StorageAsset {
  id: string
  workspace_id: string
  folder: StorageFolder | string
  visibility: "public" | "private" | string
  file_name: string
  storage_path: string
  public_url?: string | null
  mime_type: string
  size_bytes: number
  uploaded_by: string
  uploaded_by_name: string
  created_at: string
}

export interface VaultSecretView {
  id: string
  workspace_id: string
  title: string
  category: string
  masked_value: string
  notes?: string | null
  created_by: string
  created_by_name: string
  created_at: string
  updated_at: string
}

export interface Cycle {
  id: string
  workspace_id: string
  project_id: string
  name: string
  start_date: string
  end_date: string
  status: CycleStatus
  created_at: string
}

export interface Project {
  id: string
  workspace_id: string
  key: string
  name: string
  description: string
  status: ProjectStatus
  icon: string
  color: string
  lead_id?: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export interface Label {
  id: string
  workspace_id: string
  name: string
  color: string
  created_at: string
}

export interface Task {
  id: string
  workspace_id: string
  project_id: string
  cycle_id?: string | null
  identifier: string
  title: string
  description_md: string
  issue_type: IssueType
  story_points?: number | null
  status: TaskStatus
  priority: TaskPriority
  position: number
  assignee_id?: string | null
  assignee_name?: string | null
  reporter_id: string
  label_ids: string[]
  due_date?: string | null
  completed_at?: string | null
  created_at: string
  updated_at: string
}

export interface Subtask {
  id: string
  task_id: string
  title: string
  is_completed: boolean
  position: number
  created_at: string
}

export interface Comment {
  id: string
  task_id: string
  author_id: string
  author_name: string
  body_md: string
  created_at: string
}

export interface TaskDetailView {
  task: Task
  subtasks: Subtask[]
  comments: Comment[]
  labels: Label[]
}

export interface ActivityItem {
  id: string
  workspace_id: string
  actor_id: string
  actor_name: string
  action: string
  target_type: string
  target_id: string
  target_title: string
  created_at: string
}

export interface DashboardSummary {
  kpis: {
    active_projects: number
    tasks_in_progress: number
    completed_this_week: number
    total_tasks: number
  }
  my_tasks: Task[]
  upcoming_deadlines: Task[]
  recent_activity: ActivityItem[]
}

export type DocStatus = "draft" | "published" | "archived"

export interface DocumentItem {
  id: string
  workspace_id: string
  parent_id?: string | null
  project_id?: string | null
  title: string
  icon: string
  cover_url?: string | null
  content_md: string
  status: DocStatus
  tags: string[]
  is_favorite: boolean
  position: number
  version: number
  created_by: string
  updated_by: string
  created_at: string
  updated_at: string
}

export interface DocTreeNode {
  id: string
  parent_id?: string | null
  project_id?: string | null
  title: string
  icon: string
  status: DocStatus
  is_favorite: boolean
  position: number
  updated_at: string
  children: DocTreeNode[]
}

export interface BreadcrumbItem {
  id: string
  title: string
  icon: string
}

export interface DocDetailView {
  document: DocumentItem
  breadcrumbs: BreadcrumbItem[]
  children: BreadcrumbItem[]
}

export interface DocTemplate {
  id: string
  name: string
  description: string
  icon: string
  content_md: string
}

export interface InstanceBranding {
  app_name: string
  tagline: string
  login_logo_url?: string | null
  console_logo_url?: string | null
  default_theme: string
  sandbox_enabled: boolean
  mcp_enabled?: boolean
  setup_completed: boolean
  updated_at: string
}

export interface UnifiedSearchResult {
  query: string
  projects: Project[]
  tasks: Task[]
  docs: Array<{
    id: string
    title: string
    icon: string
    snippet: string
  }>
}
