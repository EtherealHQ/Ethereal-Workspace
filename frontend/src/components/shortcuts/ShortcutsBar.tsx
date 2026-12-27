import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  BarChart3,
  BookOpen,
  Cloud,
  ExternalLink,
  GitBranch,
  Globe,
  Link2,
  Palette,
  Pencil,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react"
import { Alert, AlertDescription, Badge, Button, Input } from "@etherealui/react"
import { apiRequest, ApiError } from "@/lib/api"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import type { Shortcut, ShortcutCategory } from "@/lib/types"

export const SHORTCUT_CATEGORIES: Array<{
  value: ShortcutCategory
  label: string
  placeholder: string
  icon: typeof Globe
}> = [
  { value: "website", label: "Website / Live", placeholder: "https://serahin.id", icon: Globe },
  {
    value: "repo",
    label: "GitHub / Repo",
    placeholder: "https://github.com/org/repo",
    icon: GitBranch,
  },
  {
    value: "cloud",
    label: "Cloud Console",
    placeholder: "https://vercel.com / https://supabase.com",
    icon: Cloud,
  },
  { value: "design", label: "Figma / Design", placeholder: "https://figma.com/file/...", icon: Palette },
  { value: "docs", label: "External Docs", placeholder: "https://docs.serahin.id", icon: BookOpen },
  {
    value: "analytics",
    label: "Monitoring / Analytics",
    placeholder: "https://sentry.io / https://analytics...",
    icon: BarChart3,
  },
  { value: "custom", label: "Custom Link", placeholder: "https://...", icon: Link2 },
]

export function getShortcutIcon(category: ShortcutCategory) {
  return SHORTCUT_CATEGORIES.find((c) => c.value === category)?.icon ?? Link2
}

export function getShortcutHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

interface ShortcutsBarProps {
  projectId?: string
  mode: "strip" | "grid"
  heading?: string
  subtitle?: string
}

export function ShortcutsBar({ projectId, mode, heading, subtitle }: ShortcutsBarProps) {
  const { activeWorkspace } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const canWrite = activeWorkspace?.role !== "viewer"
  const queryPath = projectId ? `/shortcuts?project_id=${projectId}` : "/shortcuts?scope=workspace"
  const queryKey = projectId ? ["shortcuts", "project", projectId] : ["shortcuts", "workspace"]

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Shortcut | null>(null)
  const [manageMode, setManageMode] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Shortcut | null>(null)

  const [title, setTitle] = useState("")
  const [url, setUrl] = useState("")
  const [category, setCategory] = useState<ShortcutCategory>("website")
  const [description, setDescription] = useState("")
  const [isPinned, setIsPinned] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const { data: shortcuts = [] } = useQuery({
    queryKey,
    queryFn: () => apiRequest<Shortcut[]>(queryPath),
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && modalOpen) {
        setModalOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [modalOpen])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["shortcuts"] })
  }

  const openCreateModal = () => {
    setEditing(null)
    setTitle("")
    setUrl("")
    setCategory("website")
    setDescription("")
    setIsPinned(!projectId)
    setFormError(null)
    setModalOpen(true)
  }

  const openEditModal = (item: Shortcut) => {
    setEditing(item)
    setTitle(item.title)
    setUrl(item.url)
    setCategory(item.category)
    setDescription(item.description || "")
    setIsPinned(item.is_pinned)
    setFormError(null)
    setModalOpen(true)
  }

  const saveShortcut = useMutation({
    mutationFn: async () => {
      const normalizedUrl =
        url.trim().startsWith("http://") || url.trim().startsWith("https://")
          ? url.trim()
          : `https://${url.trim()}`
      if (editing) {
        return apiRequest<Shortcut>(`/shortcuts/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: title.trim(),
            url: normalizedUrl,
            category,
            description: description.trim() ? description.trim() : null,
            is_pinned: isPinned,
          }),
        })
      }
      return apiRequest<Shortcut>("/shortcuts", {
        method: "POST",
        body: JSON.stringify({
          project_id: projectId ?? null,
          title: title.trim(),
          url: normalizedUrl,
          category,
          description: description.trim() || undefined,
          is_pinned: isPinned,
        }),
      })
    },
    onSuccess: (saved) => {
      setModalOpen(false)
      setEditing(null)
      setFormError(null)
      invalidateAll()
      toast({
        title: editing ? "Shortcut updated" : "Shortcut added",
        description: `${saved.title} is now linked.`,
        variant: "success",
      })
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Failed to save shortcut")
    },
  })

  const deleteShortcut = useMutation({
    mutationFn: (id: string) => apiRequest(`/shortcuts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDelete(null)
      invalidateAll()
      toast({ title: "Shortcut removed", variant: "success" })
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: err instanceof ApiError ? err.message : "Unable to remove shortcut",
        variant: "error",
      })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !url.trim()) {
      setFormError("Title and URL are required.")
      return
    }
    setFormError(null)
    saveShortcut.mutate()
  }

  const activeCategoryMeta =
    SHORTCUT_CATEGORIES.find((c) => c.value === category) ?? SHORTCUT_CATEGORIES[0]

  return (
    <>
      {mode === "strip" ? (
        <div
          aria-label="Project shortcuts"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-card/70 px-3 py-2 text-card-foreground"
        >
          <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Link2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Shortcuts
          </span>

          {shortcuts.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              Add quick links to GitHub, live site, Vercel, Supabase, or Figma.
            </span>
          ) : (
            shortcuts.map((item) => {
              const Icon = getShortcutIcon(item.category)
              return (
                <div
                  key={item.id}
                  className="group inline-flex items-center rounded-xl border border-border bg-background text-xs transition-colors hover:border-primary/40"
                >
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={item.description ? `${item.title} (${item.description})` : item.url}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-foreground hover:text-primary"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="max-w-[160px] truncate font-medium">{item.title}</span>
                    <ExternalLink
                      className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </a>
                  {canWrite && manageMode && (
                    <div className="flex items-center border-l border-border px-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.title}`}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        aria-label={`Delete ${item.title}`}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}

          {canWrite && (
            <div className="ml-auto flex items-center gap-1.5">
              {shortcuts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setManageMode((m) => !m)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                    manageMode
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {manageMode ? "Done" : "Manage"}
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Shortcut
              </button>
            </div>
          )}
        </div>
      ) : (
        <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold">
                  {heading || "Workspace Quick Links"}
                </h2>
                <Badge variant="outline">{shortcuts.length}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {subtitle ||
                  "One-click shortcuts to your live website, GitHub repos, Vercel, Supabase, Cloudflare, and Figma."}
              </p>
            </div>
            {canWrite && (
              <Button size="sm" variant="outline" onClick={openCreateModal}>
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Add Quick Link
              </Button>
            )}
          </div>

          {shortcuts.length === 0 ? (
            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-4 sm:flex-row sm:items-center">
              <p className="text-xs text-muted-foreground">
                No workspace shortcuts yet. Pin your production site, GitHub org, Supabase, or Vercel console here so the whole team can jump in with one click.
              </p>
              {canWrite && (
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Add First Link
                </Button>
              )}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {shortcuts.map((item) => {
                const Icon = getShortcutIcon(item.category)
                return (
                  <div
                    key={item.id}
                    className="group relative flex items-start justify-between gap-2 rounded-xl border border-border bg-background p-3 transition-colors hover:border-primary/40"
                  >
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-w-0 flex-1 items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground group-hover:text-primary">
                          <span className="truncate">{item.title}</span>
                          {item.is_pinned && (
                            <Pin className="h-3 w-3 shrink-0 text-primary" aria-label="Pinned" />
                          )}
                          <ExternalLink
                            className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">
                          {getShortcutHost(item.url)}
                        </span>
                        {item.description && (
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                            {item.description}
                          </span>
                        )}
                      </span>
                    </a>
                    {canWrite && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.title}`}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item)}
                          aria-label={`Delete ${item.title}`}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Floating Add/Edit Shortcut Card (Zero Dimmed Backdrop) */}
      {modalOpen && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editing ? "Edit shortcut" : "Add shortcut"}
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl ring-1 ring-border/70"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="text-base font-semibold">
                  {editing
                    ? "Edit Shortcut"
                    : projectId
                      ? "Add Project Shortcut"
                      : "Add Workspace Quick Link"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <Alert variant="destructive" className="mt-3">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Category
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SHORTCUT_CATEGORIES.map((cat) => {
                    const Icon = cat.icon
                    const active = category === cat.value
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => setCategory(cat.value)}
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                          active
                            ? "border-primary bg-primary/10 font-medium text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{cat.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="shortcut-title"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Title
                </label>
                <Input
                  id="shortcut-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Production Site, GitHub Repo, Vercel Console"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="shortcut-url"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  URL
                </label>
                <Input
                  id="shortcut-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={activeCategoryMeta.placeholder}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="shortcut-desc"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Note (optional)
                </label>
                <Input
                  id="shortcut-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. EU-West Supabase pooler, Main landing page"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                <span>
                  {projectId
                    ? "Pin to front of project shortcuts"
                    : "Pin to sidebar Shortcuts for instant access"}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveShortcut.isPending}>
                  {saveShortcut.isPending ? "Saving..." : editing ? "Save Changes" : "Add Shortcut"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Remove shortcut?"
        description={
          confirmDelete
            ? `Remove "${confirmDelete.title}" (${getShortcutHost(confirmDelete.url)}) from shortcuts?`
            : ""
        }
        confirmLabel="Remove"
        variant="destructive"
        loading={deleteShortcut.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteShortcut.mutate(confirmDelete.id)
        }}
      />
    </>
  )
}
