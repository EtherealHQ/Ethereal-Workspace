import { useMemo, useRef, useState, type FormEvent } from "react"
import { flushSync } from "react-dom"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertOctagon,
  ArrowLeft,
  BarChart3,
  Bookmark,
  Bug,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Circle,
  CircleDashed,
  Clock,
  Columns3,
  Eye,
  GanttChart,
  GripVertical,
  Layers,
  Play,
  Plus,
  Search,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Table2,
  Zap,
} from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { ShortcutsBar } from "@/components/shortcuts/ShortcutsBar"
import { apiRequest } from "@/lib/api"
import type {
  Cycle,
  IssueType,
  Label,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
} from "@/lib/types"
import { TaskDetailDrawer } from "@/components/projects/TaskDetailDrawer"

type ProjectTab = "board" | "backlog" | "timeline" | "list" | "summary"

const COLUMNS: Array<{
  id: TaskStatus
  label: string
  icon: typeof Circle
  accentClass: string
}> = [
  { id: "backlog", label: "Backlog", icon: CircleDashed, accentClass: "text-muted-foreground" },
  { id: "todo", label: "To Do", icon: Circle, accentClass: "text-foreground" },
  { id: "in_progress", label: "In Progress", icon: Clock, accentClass: "text-amber-500" },
  { id: "in_review", label: "In Review", icon: Eye, accentClass: "text-primary" },
  { id: "done", label: "Done", icon: CheckCircle2, accentClass: "text-emerald-500" },
]

function IssueTypeIcon({ type, showLabel = false }: { type: IssueType; showLabel?: boolean }) {
  switch (type) {
    case "epic":
      return (
        <span
          title="Epic"
          className="inline-flex items-center gap-1 text-purple-500"
        >
          <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showLabel && <span className="text-[11px] font-medium">Epic</span>}
        </span>
      )
    case "story":
      return (
        <span
          title="Story"
          className="inline-flex items-center gap-1 text-emerald-500"
        >
          <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showLabel && <span className="text-[11px] font-medium">Story</span>}
        </span>
      )
    case "bug":
      return (
        <span
          title="Bug"
          className="inline-flex items-center gap-1 text-destructive"
        >
          <Bug className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showLabel && <span className="text-[11px] font-medium">Bug</span>}
        </span>
      )
    default:
      return (
        <span
          title="Task"
          className="inline-flex items-center gap-1 text-primary"
        >
          <CheckSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showLabel && <span className="text-[11px] font-medium">Task</span>}
        </span>
      )
  }
}

function PriorityIcon({ priority }: { priority: TaskPriority }) {
  switch (priority) {
    case "urgent":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive">
          <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Urgent</span>
        </span>
      )
    case "high":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-500">
          <SignalHigh className="h-3.5 w-3.5" aria-hidden="true" />
          <span>High</span>
        </span>
      )
    case "medium":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <SignalMedium className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Med</span>
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground/75">
          <SignalLow className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Low</span>
        </span>
      )
  }
}

function getInitials(name?: string | null): string {
  if (!name) return "?"
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [swimlaneBy, setSwimlaneBy] = useState<"none" | "assignee" | "priority" | "type">("none")
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [confirmCompleteSprint, setConfirmCompleteSprint] = useState<{ id: string; name: string } | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)

  const [activeTab, setActiveTab] = useState<ProjectTab>("board")
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all")
  const [labelFilter, setLabelFilter] = useState<string>("all")
  const [boardScope, setBoardScope] = useState<"active_sprint" | "all">("all")
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})

  // Quick Issue Creator
  const [addingColumn, setAddingColumn] = useState<TaskStatus | null>(null)
  const [newTaskTitle, setNewTaskTitle] = useState("")
  const [newTaskType, setNewTaskType] = useState<IssueType>("story")
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>("medium")
  const [newTaskPoints, setNewTaskPoints] = useState("3")

  // Create Sprint Form
  const [showSprintForm, setShowSprintForm] = useState(false)
  const [sprintName, setSprintName] = useState("")
  const [sprintStart, setSprintStart] = useState("2026-12-26")
  const [sprintEnd, setSprintEnd] = useState("2027-01-09")

  const toggleSelectTask = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const runBulkStatus = async (status: TaskStatus) => {
    if (selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedIds.map((id) =>
          apiRequest(`/tasks/${id}/move`, {
            method: "PATCH",
            body: JSON.stringify({ status, position: 100 }),
          }),
        ),
      )
      toast({
        title: `Moved ${selectedIds.length} issues`,
        description: `Status updated to ${status.replace("_", " ")}.`,
        variant: "success",
      })
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
    } finally {
      setBulkBusy(false)
    }
  }

  const runBulkPriority = async (priority: TaskPriority) => {
    if (selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedIds.map((id) =>
          apiRequest(`/tasks/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ priority }),
          }),
        ),
      )
      toast({
        title: `Updated ${selectedIds.length} issues`,
        description: `Priority set to ${priority}.`,
        variant: "success",
      })
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
    } finally {
      setBulkBusy(false)
    }
  }

  const runBulkDelete = async () => {
    if (selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedIds.map((id) => apiRequest(`/tasks/${id}`, { method: "DELETE" })),
      )
      toast({
        title: `Deleted ${selectedIds.length} issues`,
        description: "Selected issues were permanently removed.",
        variant: "success",
      })
      setSelectedIds([])
      setConfirmBulkDelete(false)
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    } finally {
      setBulkBusy(false)
    }
  }

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiRequest<Project>(`/projects/${projectId}`),
    enabled: Boolean(projectId),
  })

  const { data: tasks, isLoading: tasksLoading } = useQuery({
    queryKey: ["project-tasks", projectId],
    queryFn: () => apiRequest<Task[]>(`/tasks?project_id=${projectId}`),
    enabled: Boolean(projectId),
  })

  const { data: cycles } = useQuery({
    queryKey: ["project-cycles", projectId],
    queryFn: () => apiRequest<Cycle[]>(`/projects/${projectId}/cycles`),
    enabled: Boolean(projectId),
  })

  const { data: labels } = useQuery({
    queryKey: ["labels"],
    queryFn: () => apiRequest<Label[]>("/labels"),
  })

  const activeSprint = useMemo(
    () => (cycles || []).find((c) => c.status === "active") || null,
    [cycles],
  )

  const selectTaskWithTransition = (nextTaskId: string | null) => {
    if (nextTaskId === selectedTaskId) return
    const prevTaskId = selectedTaskId
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> }
    }

    if (typeof doc.startViewTransition !== "function") {
      setSelectedTaskId(nextTaskId)
      return
    }

    const sourceCard = !prevTaskId && nextTaskId ? cardRefs.current[nextTaskId] : null
    if (sourceCard) {
      sourceCard.style.viewTransitionName = "active-issue-panel"
    }

    const transition = doc.startViewTransition(() => {
      if (sourceCard) sourceCard.style.viewTransitionName = ""
      flushSync(() => setSelectedTaskId(nextTaskId))
      if (prevTaskId && !nextTaskId) {
        const destCard = cardRefs.current[prevTaskId]
        if (destCard) destCard.style.viewTransitionName = "active-issue-panel"
      }
    })

    transition.finished.finally(() => {
      if (prevTaskId) {
        const destCard = cardRefs.current[prevTaskId]
        if (destCard) destCard.style.viewTransitionName = ""
      }
      if (nextTaskId) {
        const card = cardRefs.current[nextTaskId]
        if (card) card.style.viewTransitionName = ""
      }
    })
  }

  const createTaskMutation = useMutation({
    mutationFn: (payload: {
      title: string
      status: TaskStatus
      issue_type: IssueType
      priority: TaskPriority
      story_points?: number
      cycle_id?: string
    }) =>
      apiRequest<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({
          project_id: projectId,
          ...payload,
          assignee_id: user?.id,
          assignee_name: user?.full_name,
        }),
      }),
    onSuccess: () => {
      setNewTaskTitle("")
      setAddingColumn(null)
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    },
  })

  const moveTaskMutation = useMutation({
    mutationFn: ({
      taskId,
      status,
      position,
    }: {
      taskId: string
      status: TaskStatus
      position: number
    }) =>
      apiRequest<Task>(`/tasks/${taskId}/move`, {
        method: "PATCH",
        body: JSON.stringify({ status, position }),
      }),
    onMutate: async ({ taskId, status, position }) => {
      await queryClient.cancelQueries({ queryKey: ["project-tasks", projectId] })
      const previous = queryClient.getQueryData<Task[]>(["project-tasks", projectId])
      if (previous) {
        queryClient.setQueryData<Task[]>(
          ["project-tasks", projectId],
          previous.map((t) => (t.id === taskId ? { ...t, status, position } : t)),
        )
      }
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(["project-tasks", projectId], ctx.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    },
  })

  const assignSprintMutation = useMutation({
    mutationFn: ({ taskId, cycleId }: { taskId: string; cycleId: string | null }) =>
      apiRequest<Task>(`/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ cycle_id: cycleId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
    },
  })

  const createSprintMutation = useMutation({
    mutationFn: () =>
      apiRequest<Cycle>(`/projects/${projectId}/cycles`, {
        method: "POST",
        body: JSON.stringify({
          name: sprintName,
          start_date: sprintStart,
          end_date: sprintEnd,
          status: "planned",
        }),
      }),
    onSuccess: () => {
      setSprintName("")
      setShowSprintForm(false)
      queryClient.invalidateQueries({ queryKey: ["project-cycles", projectId] })
    },
  })

  const updateSprintMutation = useMutation({
    mutationFn: ({
      cycleId,
      status,
    }: {
      cycleId: string
      status: "planned" | "active" | "completed"
    }) =>
      apiRequest<Cycle>(`/projects/${projectId}/cycles/${cycleId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-cycles", projectId] })
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
    },
  })

  const assignees = useMemo(() => {
    const names = new Set<string>()
    for (const t of tasks || []) {
      if (t.assignee_name) names.add(t.assignee_name)
    }
    return Array.from(names)
  }, [tasks])

  const filteredTasks = useMemo(() => {
    const list = tasks || []
    const q = search.trim().toLowerCase()
    return list.filter((t) => {
      if (activeTab === "board" && boardScope === "active_sprint" && activeSprint) {
        if (t.cycle_id !== activeSprint.id) return false
      }
      if (typeFilter !== "all" && t.issue_type !== typeFilter) return false
      if (assigneeFilter !== "all" && t.assignee_name !== assigneeFilter) return false
      if (labelFilter !== "all" && !t.label_ids.includes(labelFilter)) return false
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.identifier.toLowerCase().includes(q) &&
        !(t.assignee_name || "").toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [tasks, search, typeFilter, assigneeFilter, labelFilter, activeTab, boardScope, activeSprint])

  const labelById = useMemo(() => {
    const map = new Map<string, Label>()
    for (const l of labels || []) map.set(l.id, l)
    return map
  }, [labels])

  const cycleById = useMemo(() => {
    const map = new Map<string, Cycle>()
    for (const c of cycles || []) map.set(c.id, c)
    return map
  }, [cycles])

  const allTasks = tasks || []
  const totalPoints = allTasks.reduce((sum, t) => sum + (t.story_points || 0), 0)
  const donePoints = allTasks
    .filter((t) => t.status === "done")
    .reduce((sum, t) => sum + (t.story_points || 0), 0)
  const progressPct = totalPoints > 0 ? Math.round((donePoints / totalPoints) * 100) : 0

  const swimlaneGroups = useMemo(() => {
    if (swimlaneBy === "none") return null
    const map = new Map<string, Task[]>()
    for (const t of filteredTasks) {
      const key =
        swimlaneBy === "assignee"
          ? t.assignee_name || "Unassigned"
          : swimlaneBy === "priority"
            ? t.priority.toUpperCase()
            : t.issue_type.toUpperCase()
      const list = map.get(key) || []
      list.push(t)
      map.set(key, list)
    }
    return Array.from(map.entries())
  }, [filteredTasks, swimlaneBy])

  const handleQuickCreate = (e: FormEvent, status: TaskStatus) => {
    e.preventDefault()
    if (!newTaskTitle.trim()) return
    const pts = Number(newTaskPoints)
    createTaskMutation.mutate({
      title: newTaskTitle.trim(),
      status,
      issue_type: newTaskType,
      priority: newTaskPriority,
      story_points: Number.isNaN(pts) ? undefined : pts,
      cycle_id: activeSprint?.id,
    })
  }

  const handleDropOnColumn = (targetStatus: TaskStatus) => {
    setDragOverColumn(null)
    if (!draggedTaskId) return
    const colTasks = filteredTasks.filter((t) => t.status === targetStatus)
    const nextPos = (colTasks.length + 1) * 1000
    moveTaskMutation.mutate({ taskId: draggedTaskId, status: targetStatus, position: nextPos })
    setDraggedTaskId(null)
  }

  if (!projectId) return null

  return (
    <div className="space-y-4">
      {/* Jira Project Header + Native Jira Navigation Tabs */}
      <div className="space-y-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/projects"
              aria-label="Back to projects"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  {projectLoading ? "Loading project..." : project?.name || "Project"}
                </h1>
                {project && <Badge variant="outline">{project.key}</Badge>}
                {activeSprint && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                    {activeSprint.name}
                  </span>
                )}
                <span className="font-mono text-[11px] text-muted-foreground">
                  {donePoints}/{totalPoints} pts ({progressPct}%)
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSprint && activeTab === "board" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 text-xs"
                onClick={() =>
                  setConfirmCompleteSprint({ id: activeSprint.id, name: activeSprint.name })
                }
              >
                Complete Sprint
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="h-9 gap-1.5"
              onClick={() => {
                setActiveTab("board")
                setAddingColumn("todo")
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Issue</span>
            </Button>
          </div>
        </div>

        {/* Jira Project Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Project views"
          className="flex flex-wrap items-center gap-1"
        >
          {(
            [
              { id: "summary", label: "Summary", icon: BarChart3 },
              { id: "board", label: "Active Board", icon: Columns3 },
              { id: "backlog", label: "Backlog & Sprints", icon: Layers },
              { id: "timeline", label: "Timeline", icon: GanttChart },
              { id: "list", label: "Issues List", icon: Table2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Jira-Style Project Shortcuts Strip */}
      {projectId && <ShortcutsBar projectId={projectId} mode="strip" />}

      {/* Jira Filter Bar (Avatar Filter + Issue Type + Search + Scope) */}
      {(activeTab === "board" || activeTab === "list") && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-card-foreground">
          <div className="flex min-w-44 flex-1 items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issues..."
              aria-label="Search issues"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>

          {/* Jira Assignee Avatar Filter Strip */}
          {assignees.length > 0 && (
            <div className="flex items-center gap-1" aria-label="Filter by assignee">
              {assignees.map((name) => {
                const active = assigneeFilter === name
                return (
                  <button
                    key={name}
                    type="button"
                    title={`Filter by ${name}`}
                    onClick={() => setAssigneeFilter(active ? "all" : name)}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-semibold transition-all ${
                      active
                        ? "border-primary bg-primary text-primary-foreground ring-2 ring-primary/30"
                        : "border-border bg-muted text-foreground hover:border-ring"
                    }`}
                  >
                    {getInitials(name)}
                  </button>
                )
              })}
            </div>
          )}

          {activeTab === "board" && activeSprint && (
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setBoardScope("active_sprint")}
                className={`rounded-md px-2 py-1 font-medium ${
                  boardScope === "active_sprint"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Sprint Only
              </button>
              <button
                type="button"
                onClick={() => setBoardScope("all")}
                className={`rounded-md px-2 py-1 font-medium ${
                  boardScope === "all"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All Issues
              </button>
            </div>
          )}

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by issue type"
            className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
          >
            <option value="all">All Types</option>
            <option value="epic">Epic</option>
            <option value="story">Story</option>
            <option value="task">Task</option>
            <option value="bug">Bug</option>
          </select>

          {activeTab === "board" && (
            <select
              value={swimlaneBy}
              onChange={(e) =>
                setSwimlaneBy(e.target.value as "none" | "assignee" | "priority" | "type")
              }
              aria-label="Group board by swimlanes"
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
            >
              <option value="none">Swimlanes: None</option>
              <option value="assignee">Group by Assignee</option>
              <option value="priority">Group by Priority</option>
              <option value="type">Group by Issue Type</option>
            </select>
          )}

          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            aria-label="Filter by label"
            className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
          >
            <option value="all">All Labels</option>
            {labels?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Main Content + Non-Blocking Docked Side-Peek Inspector */}
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          {tasksLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-80 rounded-2xl" />
              ))}
            </div>
          ) : activeTab === "board" && swimlaneGroups ? (
            /* 1B. JIRA SWIMLANE GROUPED BOARD */
            <div className="space-y-4 pb-4">
              {swimlaneGroups.length === 0 ? (
                <p className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  No issues match your current filters.
                </p>
              ) : (
                swimlaneGroups.map(([groupLabel, groupTasks]) => (
                  <section
                    key={groupLabel}
                    className="rounded-2xl border border-border bg-card/50 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                          {groupLabel}
                        </h3>
                        <Badge variant="outline">{groupTasks.length} issues</Badge>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {groupTasks.reduce((s, t) => s + (t.story_points || 0), 0)} pts
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 lg:grid-cols-5">
                      {COLUMNS.map((col) => {
                        const laneColTasks = groupTasks.filter((t) => t.status === col.id)
                        return (
                          <div
                            key={col.id}
                            className="min-h-[110px] rounded-xl border border-border bg-background/70 p-2"
                          >
                            <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="font-medium">{col.label}</span>
                              <span>{laneColTasks.length}</span>
                            </div>
                            <div className="space-y-1.5">
                              {laneColTasks.map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => selectTaskWithTransition(t.id)}
                                  className="block w-full rounded-lg border border-border bg-card p-2 text-left text-xs transition-colors hover:border-primary"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                                      <IssueTypeIcon type={t.issue_type} />
                                      {t.identifier}
                                    </span>
                                    <PriorityIcon priority={t.priority} />
                                  </div>
                                  <p className="mt-1 line-clamp-2 font-medium text-foreground">
                                    {t.title}
                                  </p>
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          ) : activeTab === "board" ? (
            /* 1. JIRA ACTIVE SPRINT KANBAN BOARD */
            <div className="flex gap-3 overflow-x-auto pb-4">
              {COLUMNS.map((col) => {
                const StatusIcon = col.icon
                const colTasks = filteredTasks.filter((t) => t.status === col.id)
                const colPoints = colTasks.reduce((s, t) => s + (t.story_points || 0), 0)
                const isOver = dragOverColumn === col.id
                return (
                  <section
                    key={col.id}
                    aria-label={`${col.label} column`}
                    onDragOver={(e) => {
                      e.preventDefault()
                      if (dragOverColumn !== col.id) setDragOverColumn(col.id)
                    }}
                    onDragLeave={() => {
                      if (dragOverColumn === col.id) setDragOverColumn(null)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      handleDropOnColumn(col.id)
                    }}
                    className={`flex min-h-[28rem] min-w-[255px] flex-1 flex-col rounded-2xl border p-2.5 transition-colors ${
                      isOver
                        ? "border-primary bg-muted/70"
                        : "border-border bg-muted/25 text-card-foreground"
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between px-1.5 py-0.5">
                      <div className="flex items-center gap-1.5">
                        <StatusIcon className={`h-4 w-4 ${col.accentClass}`} aria-hidden="true" />
                        <h2 className="text-xs font-semibold text-foreground">{col.label}</h2>
                        <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                          {colTasks.length}
                        </span>
                        {colPoints > 0 && (
                          <span className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {colPoints}p
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddingColumn(col.id)}
                        aria-label={`Add issue to ${col.label}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {addingColumn === col.id && (
                      <form
                        onSubmit={(e) => handleQuickCreate(e, col.id)}
                        className="mb-2.5 space-y-2 rounded-xl border border-border bg-card p-2.5 shadow-sm"
                      >
                        <Input
                          autoFocus
                          required
                          value={newTaskTitle}
                          onChange={(e) => setNewTaskTitle(e.target.value)}
                          placeholder="What needs to be done?"
                          aria-label="New issue summary"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={newTaskType}
                            onChange={(e) => setNewTaskType(e.target.value as IssueType)}
                            aria-label="Issue type"
                            className="h-7 rounded-lg border border-border bg-background px-1.5 text-[11px] text-foreground"
                          >
                            <option value="story">Story</option>
                            <option value="task">Task</option>
                            <option value="bug">Bug</option>
                            <option value="epic">Epic</option>
                          </select>
                          <select
                            value={newTaskPriority}
                            onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                            aria-label="Issue priority"
                            className="h-7 rounded-lg border border-border bg-background px-1.5 text-[11px] text-foreground"
                          >
                            <option value="urgent">Urgent</option>
                            <option value="high">High</option>
                            <option value="medium">Med</option>
                            <option value="low">Low</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={newTaskPoints}
                            onChange={(e) => setNewTaskPoints(e.target.value)}
                            placeholder="Pts"
                            aria-label="Story points"
                            className="h-7 rounded-lg border border-border bg-background px-2 text-[11px] text-foreground"
                          />
                        </div>
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setAddingColumn(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={createTaskMutation.isPending}
                          >
                            Create
                          </Button>
                        </div>
                      </form>
                    )}

                    <div className="flex flex-1 flex-col gap-2">
                      {colTasks.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border/80 px-3 py-8 text-center text-xs text-muted-foreground">
                          Drop issue here
                        </div>
                      ) : (
                        colTasks.map((task) => {
                          const isSelected = selectedTaskId === task.id
                          return (
                            <article
                              key={task.id}
                              ref={(el) => {
                                cardRefs.current[task.id] = el
                              }}
                              draggable
                              onDragStart={() => setDraggedTaskId(task.id)}
                              onDragEnd={() => {
                                setDraggedTaskId(null)
                                setDragOverColumn(null)
                              }}
                              className={`group rounded-xl border bg-card p-3 text-card-foreground shadow-xs transition-all ${
                                isSelected
                                  ? "border-primary ring-2 ring-primary/30"
                                  : "border-border hover:border-ring"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => selectTaskWithTransition(task.id)}
                                className="w-full text-left focus-visible:outline-2 focus-visible:outline-ring"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                                    <GripVertical
                                      className="h-3 w-3 opacity-30 group-hover:opacity-100"
                                      aria-hidden="true"
                                    />
                                    <IssueTypeIcon type={task.issue_type} />
                                    <span>{task.identifier}</span>
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {task.story_points !== null &&
                                      task.story_points !== undefined && (
                                        <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                                          {task.story_points}
                                        </span>
                                      )}
                                    <PriorityIcon priority={task.priority} />
                                  </div>
                                </div>

                                <p className="mt-1.5 text-[13px] font-medium leading-snug text-card-foreground">
                                  {task.title}
                                </p>

                                {task.label_ids.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1">
                                    {task.label_ids.map((lid) => {
                                      const lbl = labelById.get(lid)
                                      return lbl ? (
                                        <span
                                          key={lid}
                                          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                                        >
                                          <span
                                            className="h-1.5 w-1.5 rounded-full"
                                            style={{ backgroundColor: lbl.color }}
                                            aria-hidden="true"
                                          />
                                          <span>{lbl.name}</span>
                                        </span>
                                      ) : null
                                    })}
                                  </div>
                                )}

                                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                                  {task.due_date ? (
                                    <span className="flex items-center gap-1 font-mono text-[10px]">
                                      <Calendar className="h-3 w-3" aria-hidden="true" />
                                      <span>{task.due_date.slice(0, 10)}</span>
                                    </span>
                                  ) : (
                                    <span className="text-[10px] opacity-60">No due date</span>
                                  )}
                                  <span
                                    title={task.assignee_name || "Unassigned"}
                                    className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-muted text-[10px] font-semibold text-foreground"
                                  >
                                    {getInitials(task.assignee_name)}
                                  </span>
                                </div>
                              </button>
                            </article>
                          )
                        })
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          ) : activeTab === "backlog" ? (
            /* 2. JIRA SCRUM BACKLOG & SPRINT PLANNING */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Plan sprints, move issues between Backlog and Sprints, and start or complete sprints.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => setShowSprintForm((s) => !s)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Sprint</span>
                </Button>
              </div>

              {showSprintForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (sprintName.trim()) createSprintMutation.mutate()
                  }}
                  className="grid grid-cols-1 gap-2.5 rounded-2xl border border-primary/40 bg-card p-4 sm:grid-cols-4"
                >
                  <Input
                    autoFocus
                    required
                    value={sprintName}
                    onChange={(e) => setSprintName(e.target.value)}
                    placeholder="Sprint name (e.g. Sprint 3)"
                    aria-label="Sprint name"
                  />
                  <Input
                    type="date"
                    required
                    value={sprintStart}
                    onChange={(e) => setSprintStart(e.target.value)}
                    aria-label="Sprint start date"
                  />
                  <Input
                    type="date"
                    required
                    value={sprintEnd}
                    onChange={(e) => setSprintEnd(e.target.value)}
                    aria-label="Sprint end date"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    Save Sprint
                  </Button>
                </form>
              )}

              {/* Sprint Containers */}
              {(cycles || [])
                .filter((c) => c.status !== "completed")
                .map((sprint) => {
                  const sprintTasks = allTasks.filter((t) => t.cycle_id === sprint.id)
                  const pts = sprintTasks.reduce((s, t) => s + (t.story_points || 0), 0)
                  return (
                    <section
                      key={sprint.id}
                      className="rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-semibold">{sprint.name}</h2>
                          <Badge variant={sprint.status === "active" ? "primary" : "outline"}>
                            {sprint.status}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {sprint.start_date} to {sprint.end_date} · {sprintTasks.length} issues ·{" "}
                            {pts} pts
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {sprint.status === "planned" ? (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              className="h-8 gap-1 text-xs"
                              onClick={() =>
                                updateSprintMutation.mutate({
                                  cycleId: sprint.id,
                                  status: "active",
                                })
                              }
                            >
                              <Play className="h-3 w-3" aria-hidden="true" />
                              <span>Start Sprint</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() =>
                                updateSprintMutation.mutate({
                                  cycleId: sprint.id,
                                  status: "completed",
                                })
                              }
                            >
                              Complete Sprint
                            </Button>
                          )}
                        </div>
                      </div>

                      {sprintTasks.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                          No issues assigned to this sprint yet. Move issues from the Backlog below.
                        </p>
                      ) : (
                        <ul className="divide-y divide-border">
                          {sprintTasks.map((t) => (
                            <li
                              key={t.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-muted/40"
                            >
                              <button
                                type="button"
                                onClick={() => selectTaskWithTransition(t.id)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <IssueTypeIcon type={t.issue_type} />
                                <span className="font-mono text-xs text-muted-foreground">
                                  {t.identifier}
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {t.title}
                                </span>
                              </button>
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">{t.status.replace("_", " ")}</Badge>
                                {t.story_points != null && (
                                  <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold">
                                    {t.story_points}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    assignSprintMutation.mutate({ taskId: t.id, cycleId: null })
                                  }
                                  className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  Move to Backlog
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )
                })}

              {/* Backlog Container */}
              <section className="rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold">Backlog</h2>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {allTasks.filter((t) => !t.cycle_id).length} issues
                    </span>
                  </div>
                </div>
                {allTasks.filter((t) => !t.cycle_id).length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                    Backlog is empty. Every issue is scheduled in a sprint.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {allTasks
                      .filter((t) => !t.cycle_id)
                      .map((t) => (
                        <li
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-muted/40"
                        >
                          <button
                            type="button"
                            onClick={() => selectTaskWithTransition(t.id)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <IssueTypeIcon type={t.issue_type} />
                            <span className="font-mono text-xs text-muted-foreground">
                              {t.identifier}
                            </span>
                            <span className="truncate font-medium text-foreground">{t.title}</span>
                          </button>
                          <div className="flex items-center gap-2">
                            {t.story_points != null && (
                              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold">
                                {t.story_points}
                              </span>
                            )}
                            <select
                              defaultValue=""
                              aria-label={`Assign ${t.identifier} to sprint`}
                              onChange={(e) => {
                                if (e.target.value) {
                                  assignSprintMutation.mutate({
                                    taskId: t.id,
                                    cycleId: e.target.value,
                                  })
                                }
                              }}
                              className="h-7 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                            >
                              <option value="">Move to Sprint...</option>
                              {(cycles || [])
                                .filter((c) => c.status !== "completed")
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
              </section>
            </div>
          ) : activeTab === "timeline" ? (
            /* 3. JIRA TIMELINE / ROADMAP VIEW */
            <div className="space-y-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold">Project Timeline & Roadmap</h2>
                  <p className="text-xs text-muted-foreground">
                    Visual schedule of sprints, epics, and scheduled deliverables.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {(cycles || []).map((c) => {
                  const count = allTasks.filter((t) => t.cycle_id === c.id).length
                  const done = allTasks.filter(
                    (t) => t.cycle_id === c.id && t.status === "done",
                  ).length
                  const pct = count > 0 ? Math.round((done / count) * 100) : 0
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-border bg-background p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-foreground">{c.name}</span>
                        <span className="font-mono text-muted-foreground">
                          {c.start_date} to {c.end_date} ({pct}% complete)
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.max(pct, 6)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}

                <div className="divide-y divide-border rounded-xl border border-border bg-background">
                  {allTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => selectTaskWithTransition(t.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-primary"
                      >
                        <IssueTypeIcon type={t.issue_type} />
                        <span className="font-mono text-muted-foreground">{t.identifier}</span>
                        <span className="truncate font-medium text-foreground">{t.title}</span>
                      </button>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline">{t.status.replace("_", " ")}</Badge>
                        <span className="w-24 text-right font-mono text-muted-foreground">
                          {t.due_date ? t.due_date.slice(0, 10) : "Unscheduled"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeTab === "summary" ? (
            /* 4. JIRA PROJECT SUMMARY DASHBOARD */
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-xs text-muted-foreground">Total Issues</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">{allTasks.length}</p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-xs text-muted-foreground">Story Points Completed</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">
                    {donePoints}/{totalPoints}
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-xs text-muted-foreground">Open Bugs</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums text-destructive">
                    {allTasks.filter((t) => t.issue_type === "bug" && t.status !== "done").length}
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-xs text-muted-foreground">Active Sprints</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">
                    {(cycles || []).filter((c) => c.status === "active").length}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="text-sm font-semibold">Status Overview</h2>
                  <div className="mt-4 space-y-3">
                    {COLUMNS.map((col) => {
                      const count = allTasks.filter((t) => t.status === col.id).length
                      const pct = allTasks.length > 0 ? Math.round((count / allTasks.length) * 100) : 0
                      return (
                        <div key={col.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span>{col.label}</span>
                            <span className="font-mono text-muted-foreground">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="text-sm font-semibold">Types of Work</h2>
                  <div className="mt-4 space-y-3">
                    {(["epic", "story", "task", "bug"] as IssueType[]).map((it) => {
                      const count = allTasks.filter((t) => t.issue_type === it).length
                      const pct = allTasks.length > 0 ? Math.round((count / allTasks.length) * 100) : 0
                      return (
                        <div key={it} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <IssueTypeIcon type={it} showLabel />
                            <span className="font-mono text-muted-foreground">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            /* 5. JIRA ISSUE NAVIGATOR LIST TABLE WITH BULK ACTIONS */
            <div className="space-y-3">
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <Badge variant="default">{selectedIds.length} selected</Badge>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      disabled={bulkBusy}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void runBulkStatus(e.target.value as TaskStatus)
                        e.target.value = ""
                      }}
                      aria-label="Bulk move status"
                      className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                    >
                      <option value="">Move status...</option>
                      {COLUMNS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      disabled={bulkBusy}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void runBulkPriority(e.target.value as TaskPriority)
                        e.target.value = ""
                      }}
                      aria-label="Bulk set priority"
                      className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                    >
                      <option value="">Set priority...</option>
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={bulkBusy}
                      onClick={() => setConfirmBulkDelete(true)}
                    >
                      Delete ({selectedIds.length})
                    </Button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
                {filteredTasks.length === 0 ? (
                  <p className="p-10 text-center text-sm text-muted-foreground">
                    No issues match your current filters.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Select all issues"
                            checked={
                              filteredTasks.length > 0 &&
                              selectedIds.length === filteredTasks.length
                            }
                            onChange={(e) =>
                              setSelectedIds(
                                e.target.checked ? filteredTasks.map((t) => t.id) : [],
                              )
                            }
                            className="h-4 w-4 rounded border-border accent-primary"
                          />
                        </th>
                        <th className="px-4 py-2.5 font-medium">Type</th>
                        <th className="px-4 py-2.5 font-medium">Key</th>
                        <th className="px-4 py-2.5 font-medium">Summary</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium">Priority</th>
                        <th className="px-4 py-2.5 font-medium">Pts</th>
                        <th className="px-4 py-2.5 font-medium">Sprint</th>
                        <th className="px-4 py-2.5 font-medium">Assignee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredTasks.map((task) => {
                        const checked = selectedIds.includes(task.id)
                        return (
                          <tr
                            key={task.id}
                            className={`transition-colors hover:bg-muted/40 ${
                              checked ? "bg-primary/5" : ""
                            }`}
                          >
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSelectTask(task.id)}
                                aria-label={`Select ${task.identifier}`}
                                className="h-4 w-4 rounded border-border accent-primary"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <IssueTypeIcon type={task.issue_type} />
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                              {task.identifier}
                            </td>
                            <td className="px-4 py-2.5 font-medium">
                              <button
                                type="button"
                                onClick={() => selectTaskWithTransition(task.id)}
                                className="text-left hover:text-primary"
                              >
                                {task.title}
                              </button>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant="outline">{task.status.replace("_", " ")}</Badge>
                            </td>
                            <td className="px-4 py-2.5">
                              <PriorityIcon priority={task.priority} />
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                              {task.story_points ?? "-"}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">
                              {task.cycle_id ? cycleById.get(task.cycle_id)?.name || "Sprint" : "Backlog"}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">
                              {task.assignee_name || "Unassigned"}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>

        <TaskDetailDrawer
          taskId={selectedTaskId}
          projectId={projectId}
          onClose={() => selectTaskWithTransition(null)}
        />
      </div>

      <ConfirmDialog
        open={Boolean(confirmCompleteSprint)}
        title={`Complete "${confirmCompleteSprint?.name || "Sprint"}"?`}
        description="All unfinished issues in this sprint will automatically be rolled back to the Backlog so nothing is lost."
        confirmLabel="Complete Sprint"
        variant="primary"
        loading={updateSprintMutation.isPending}
        onCancel={() => setConfirmCompleteSprint(null)}
        onConfirm={() => {
          if (!confirmCompleteSprint) return
          updateSprintMutation.mutate({
            cycleId: confirmCompleteSprint.id,
            status: "completed",
          })
          toast({
            title: "Sprint completed",
            description: `${confirmCompleteSprint.name} closed and open issues rolled to Backlog.`,
            variant: "success",
          })
          setConfirmCompleteSprint(null)
        }}
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        title={`Delete ${selectedIds.length} selected issues?`}
        description="This will permanently delete all selected issues along with their subtasks and comments. This action cannot be undone."
        confirmLabel={`Delete ${selectedIds.length} Issues`}
        loading={bulkBusy}
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={() => void runBulkDelete()}
      />
    </div>
  )
}
