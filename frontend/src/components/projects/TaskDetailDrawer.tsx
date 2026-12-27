import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckSquare,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plus,
  Send,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react"
import { Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { apiRequest } from "@/lib/api"
import { MarkdownPreview } from "@/lib/markdown"
import type {
  Cycle,
  IssueType,
  Label,
  MemberView,
  TaskDetailView,
  TaskPriority,
  TaskStatus,
} from "@/lib/types"

interface TaskDetailDrawerProps {
  taskId: string | null
  projectId: string
  onClose: () => void
}

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "in_review", label: "In Review" },
  { value: "done", label: "Done" },
]

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
]

export function TaskDetailDrawer({ taskId, projectId, onClose }: TaskDetailDrawerProps) {
  const { activeWorkspace } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [assigneeName, setAssigneeName] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [storyPoints, setStoryPoints] = useState("")
  const [descTab, setDescTab] = useState<"edit" | "preview">("edit")
  const [newSubtask, setNewSubtask] = useState("")
  const [newComment, setNewComment] = useState("")
  const [newLabelName, setNewLabelName] = useState("")
  const [expanded, setExpanded] = useState(false)

  const { data: detail, isLoading } = useQuery({
    queryKey: ["task-detail", taskId],
    queryFn: () => apiRequest<TaskDetailView>(`/tasks/${taskId}`),
    enabled: Boolean(taskId),
  })

  const { data: allLabels } = useQuery({
    queryKey: ["labels"],
    queryFn: () => apiRequest<Label[]>("/labels"),
    enabled: Boolean(taskId),
  })

  const { data: cycles } = useQuery({
    queryKey: ["project-cycles", projectId],
    queryFn: () => apiRequest<Cycle[]>(`/projects/${projectId}/cycles`),
    enabled: Boolean(taskId && projectId),
  })

  const { data: members } = useQuery({
    queryKey: ["workspace-members", activeWorkspace?.id],
    queryFn: () => apiRequest<MemberView[]>(`/workspaces/${activeWorkspace?.id}/members`),
    enabled: Boolean(taskId && activeWorkspace?.id),
  })

  useEffect(() => {
    if (detail?.task) {
      setTitle(detail.task.title)
      setDescription(detail.task.description_md)
      setAssigneeName(detail.task.assignee_name || "")
      setDueDate(detail.task.due_date ? detail.task.due_date.slice(0, 10) : "")
      setStoryPoints(
        detail.task.story_points !== null && detail.task.story_points !== undefined
          ? String(detail.task.story_points)
          : "",
      )
    }
  }, [detail])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && taskId) onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [taskId, onClose])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["task-detail", taskId] })
    queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
  }

  const updateTaskMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest(`/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  })

  const deleteTaskMutation = useMutation({
    mutationFn: () => apiRequest(`/tasks/${taskId}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDeleteOpen(false)
      toast({
        title: "Issue deleted",
        description: `${detail?.task.identifier || "Issue"} was permanently removed.`,
        variant: "success",
      })
      invalidateAll()
      onClose()
    },
  })

  const addSubtaskMutation = useMutation({
    mutationFn: (subTitle: string) =>
      apiRequest(`/tasks/${taskId}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: subTitle }),
      }),
    onSuccess: () => {
      setNewSubtask("")
      invalidateAll()
    },
  })

  const toggleSubtaskMutation = useMutation({
    mutationFn: ({ subId, is_completed }: { subId: string; is_completed: boolean }) =>
      apiRequest(`/tasks/${taskId}/subtasks/${subId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_completed }),
      }),
    onMutate: async ({ subId, is_completed }) => {
      await queryClient.cancelQueries({ queryKey: ["task-detail", taskId] })
      const previous = queryClient.getQueryData<TaskDetailView>(["task-detail", taskId])
      if (previous) {
        queryClient.setQueryData<TaskDetailView>(["task-detail", taskId], {
          ...previous,
          subtasks: previous.subtasks.map((s) =>
            s.id === subId ? { ...s, is_completed } : s,
          ),
        })
      }
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(["task-detail", taskId], ctx.previous)
      }
    },
    onSettled: invalidateAll,
  })

  const deleteSubtaskMutation = useMutation({
    mutationFn: (subId: string) =>
      apiRequest(`/tasks/${taskId}/subtasks/${subId}`, { method: "DELETE" }),
    onSuccess: invalidateAll,
  })

  const addCommentMutation = useMutation({
    mutationFn: (body_md: string) =>
      apiRequest(`/tasks/${taskId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body_md }),
      }),
    onSuccess: () => {
      setNewComment("")
      invalidateAll()
    },
  })

  const createLabelMutation = useMutation({
    mutationFn: (name: string) =>
      apiRequest<Label>("/labels", {
        method: "POST",
        body: JSON.stringify({ name, color: "#6366f1" }),
      }),
    onSuccess: (created) => {
      setNewLabelName("")
      queryClient.invalidateQueries({ queryKey: ["labels"] })
      if (detail) {
        const nextIds = Array.from(new Set([...detail.task.label_ids, created.id]))
        updateTaskMutation.mutate({ label_ids: nextIds })
      }
    },
  })

  if (!taskId) return null

  const completedSubtasks = detail?.subtasks.filter((s) => s.is_completed).length ?? 0
  const totalSubtasks = detail?.subtasks.length ?? 0

  const handleSaveDetails = (e: FormEvent) => {
    e.preventDefault()
    const parsedPoints = storyPoints.trim() === "" ? null : Number(storyPoints)
    updateTaskMutation.mutate({
      title,
      description_md: description,
      assignee_name: assigneeName || undefined,
      due_date: dueDate ? `${dueDate}T17:00:00Z` : undefined,
      story_points: Number.isNaN(parsedPoints) ? null : parsedPoints,
    })
  }

  const toggleLabel = (labelId: string) => {
    if (!detail) return
    const exists = detail.task.label_ids.includes(labelId)
    const nextIds = exists
      ? detail.task.label_ids.filter((id) => id !== labelId)
      : [...detail.task.label_ids, labelId]
    updateTaskMutation.mutate({ label_ids: nextIds })
  }

  return (
    <aside
      aria-label="Issue details sidebar"
      style={{ viewTransitionName: "active-issue-panel" }}
      className={`fixed bottom-0 right-0 top-14 z-30 flex w-full flex-col border-l border-border bg-card text-card-foreground shadow-2xl transition-all duration-200 ${
        expanded ? "max-w-2xl sm:w-[640px]" : "max-w-md sm:w-[440px]"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{detail?.task.identifier || "Loading..."}</Badge>
          {updateTaskMutation.isPending && (
            <span className="text-xs text-muted-foreground">Saving...</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? "Compact side peek" : "Expand side peek"}
            title={expanded ? "Compact side peek" : "Expand side peek"}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:inline-flex"
          >
            {expanded ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label="Delete task"
            title="Delete task"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue inspector"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
        {isLoading || !detail ? (
          <p className="text-sm text-muted-foreground">Loading issue details...</p>
        ) : (
          <>
            <form onSubmit={handleSaveDetails} className="space-y-4">
              <div style={{ viewTransitionName: "active-issue-title" }}>
                <label htmlFor="task-title" className="sr-only">
                  Task title
                </label>
                <Input
                  id="task-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="text-base font-semibold"
                />
              </div>

                {/* Issue Type, Story Points, Status, Priority, Sprint, Assignee, Due Date */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Issue Type
                    </label>
                    <select
                      value={detail.task.issue_type}
                      onChange={(e) =>
                        updateTaskMutation.mutate({ issue_type: e.target.value as IssueType })
                      }
                      aria-label="Issue type"
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                    >
                      <option value="epic">Epic</option>
                      <option value="story">Story</option>
                      <option value="task">Task</option>
                      <option value="bug">Bug</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="task-points"
                      className="mb-1 block text-xs font-medium text-muted-foreground"
                    >
                      Story Points
                    </label>
                    <Input
                      id="task-points"
                      type="number"
                      min={0}
                      max={100}
                      value={storyPoints}
                      onChange={(e) => setStoryPoints(e.target.value)}
                      placeholder="e.g. 3, 5, 8"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Status
                    </label>
                    <select
                      value={detail.task.status}
                      onChange={(e) =>
                        updateTaskMutation.mutate({ status: e.target.value as TaskStatus })
                      }
                      aria-label="Task status"
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Priority
                    </label>
                    <select
                      value={detail.task.priority}
                      onChange={(e) =>
                        updateTaskMutation.mutate({ priority: e.target.value as TaskPriority })
                      }
                      aria-label="Task priority"
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Sprint
                    </label>
                    <select
                      value={detail.task.cycle_id || ""}
                      onChange={(e) =>
                        updateTaskMutation.mutate({
                          cycle_id: e.target.value ? e.target.value : null,
                        })
                      }
                      aria-label="Assigned sprint"
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                    >
                      <option value="">Backlog (No Sprint)</option>
                      {cycles?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="task-assignee"
                      className="mb-1 block text-xs font-medium text-muted-foreground"
                    >
                      Assignee (Team Member)
                    </label>
                    <select
                      id="task-assignee"
                      value={assigneeName}
                      onChange={(e) => {
                        const val = e.target.value
                        setAssigneeName(val)
                        const matched = members?.find((m) => m.full_name === val)
                        updateTaskMutation.mutate({
                          assignee_id: matched?.user_id,
                          assignee_name: val || undefined,
                        })
                      }}
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                    >
                      <option value="">Unassigned</option>
                      {members?.map((m) => (
                        <option key={m.user_id} value={m.full_name}>
                          {m.full_name} ({m.role.replace("_", " ")})
                        </option>
                      ))}
                      {assigneeName &&
                        !members?.some((m) => m.full_name === assigneeName) && (
                          <option value={assigneeName}>{assigneeName}</option>
                        )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="task-due"
                      className="mb-1 block text-xs font-medium text-muted-foreground"
                    >
                      Due date
                    </label>
                    <Input
                      id="task-due"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* Labels */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Labels</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allLabels?.map((label) => {
                      const active = detail.task.label_ids.includes(label.id)
                      return (
                        <button
                          key={label.id}
                          type="button"
                          onClick={() => toggleLabel(label.id)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {label.name}
                        </button>
                      )
                    })}
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newLabelName}
                        onChange={(e) => setNewLabelName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && newLabelName.trim()) {
                            e.preventDefault()
                            createLabelMutation.mutate(newLabelName.trim())
                          }
                        }}
                        placeholder="+ Add label"
                        aria-label="New label name"
                        className="h-7 w-28 rounded-lg border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground"
                      />
                    </div>
                  </div>
                </div>

                {/* Markdown Description */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="task-desc"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Description (Markdown)
                    </label>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setDescTab("edit")}
                        className={`rounded-lg px-2 py-0.5 text-xs ${
                          descTab === "edit"
                            ? "bg-muted font-medium text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDescTab("preview")}
                        className={`rounded-lg px-2 py-0.5 text-xs ${
                          descTab === "preview"
                            ? "bg-muted font-medium text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        Preview
                      </button>
                    </div>
                  </div>

                  {descTab === "edit" ? (
                    <textarea
                      id="task-desc"
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Write technical notes, acceptance criteria, or markdown checklists..."
                      className="w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  ) : (
                    <div className="min-h-28 rounded-xl border border-border bg-background p-3">
                      <MarkdownPreview content={description} />
                    </div>
                  )}
                </div>

                <Button type="submit" variant="primary" size="sm" className="min-h-9">
                  Save Changes
                </Button>
              </form>

              {/* Subtasks Checklist */}
              <section className="border-t border-border pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Subtasks ({completedSubtasks}/{totalSubtasks})
                  </h3>
                </div>

                {totalSubtasks > 0 && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${Math.round((completedSubtasks / totalSubtasks) * 100)}%` }}
                    />
                  </div>
                )}

                <ul className="mt-3 space-y-1.5">
                  {detail.subtasks.map((sub) => (
                    <li
                      key={sub.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          toggleSubtaskMutation.mutate({
                            subId: sub.id,
                            is_completed: !sub.is_completed,
                          })
                        }
                        className="flex flex-1 items-center gap-2 text-left"
                      >
                        {sub.is_completed ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        <span className={sub.is_completed ? "line-through text-muted-foreground" : ""}>
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubtaskMutation.mutate(sub.id)}
                        aria-label={`Delete subtask ${sub.title}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (newSubtask.trim()) addSubtaskMutation.mutate(newSubtask.trim())
                  }}
                  className="mt-3 flex gap-2"
                >
                  <Input
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    placeholder="Add a checklist subtask..."
                    aria-label="New subtask"
                    className="flex-1"
                  />
                  <Button type="submit" variant="outline" size="sm" className="min-h-10 gap-1">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </Button>
                </form>
              </section>

              {/* Comments Thread */}
              <section className="border-t border-border pt-5">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Comments ({detail.comments.length})</span>
                </div>

                <div className="space-y-3">
                  {detail.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-border bg-background p-3 text-sm"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{c.author_name}</span>
                        <span>{new Date(c.created_at).toLocaleString()}</span>
                      </div>
                      <MarkdownPreview content={c.body_md} />
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const text = newComment.trim()
                    if (!text) return
                    addCommentMutation.mutate(text)
                    // Notify any @mentioned teammates
                    const tagged = (members ?? []).filter(
                      (m) =>
                        text.toLowerCase().includes(`@${m.full_name.toLowerCase()}`) ||
                        text.toLowerCase().includes(`@${m.email.toLowerCase()}`),
                    )
                    for (const m of tagged) {
                      void apiRequest("/notifications/send", {
                        method: "POST",
                        body: JSON.stringify({
                          to: m.email,
                          subject: `You were mentioned on ${detail.task.identifier}: ${detail.task.title}`,
                          body_text: `Comment on ${detail.task.identifier}:\n\n${text}`,
                          event_type: "mention",
                        }),
                      }).then(() => {
                        queryClient.invalidateQueries({ queryKey: ["workspace-notifications"] })
                      })
                    }
                  }}
                  className="mt-3 space-y-2"
                >
                  {(members ?? []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      <span className="text-muted-foreground">Tag:</span>
                      {(members ?? []).slice(0, 6).map((m) => (
                        <button
                          key={m.user_id}
                          type="button"
                          onClick={() =>
                            setNewComment((prev) =>
                              `${prev}${prev && !prev.endsWith(" ") ? " " : ""}@${m.full_name} `,
                            )
                          }
                          className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] text-foreground hover:border-primary hover:text-primary"
                        >
                          @{m.full_name.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Input
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Write a comment or @tag a teammate..."
                      aria-label="Add comment"
                      className="flex-1"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      className="min-h-10 gap-1"
                      disabled={addCommentMutation.isPending}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Post</span>
                    </Button>
                  </div>
                </form>
              </section>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete ${detail?.task.identifier || "issue"}?`}
        description={`"${detail?.task.title || "This issue"}" along with its subtasks and comments will be permanently deleted.`}
        confirmLabel="Delete Issue"
        loading={deleteTaskMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteTaskMutation.mutate()}
      />
    </aside>
  )
}
