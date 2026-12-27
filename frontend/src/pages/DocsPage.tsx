import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  BookOpen,
  Code2,
  Download,
  Eye,
  FileCode2,
  FileText,
  FolderKanban,
  Image,
  LayoutList,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  Star,
  Trash2,
  Unlock,
  AtSign,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Skeleton } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { apiRequest, ApiError } from "@/lib/api"
import { NotionBlockEditor } from "@/components/docs/NotionBlockEditor"
import { MarkdownPreview } from "@/components/docs/MarkdownRenderer"
import type {
  DocDetailView,
  DocStatus,
  DocTemplate,
  DocTreeNode,
  DocumentItem,
  MemberView,
  Project,
  StorageAsset,
} from "@/lib/types"

const COVER_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "No Cover", value: null },
  { label: "Indigo Horizon", value: "linear-gradient(120deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)" },
  { label: "Emerald Ops", value: "linear-gradient(120deg, #022c22 0%, #065f46 60%, #059669 100%)" },
  { label: "Warm Terracotta", value: "linear-gradient(120deg, #431407 0%, #9a3412 55%, #c2410c 100%)" },
  { label: "Zinc Slate", value: "linear-gradient(120deg, #18181b 0%, #27272a 55%, #3f3f46 100%)" },
]

export function DocsPage() {
  const { docId } = useParams<{ docId: string }>()
  const { activeWorkspace } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [title, setTitle] = useState("")
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false)
  const [mentionNotice, setMentionNotice] = useState<string | null>(null)
  const [isLocked, setIsLocked] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const { data: members } = useQuery({
    queryKey: ["workspace-members", activeWorkspace?.id],
    queryFn: () => apiRequest<MemberView[]>(`/workspaces/${activeWorkspace?.id}/members`),
    enabled: Boolean(activeWorkspace?.id),
  })
  const [content, setContent] = useState("")
  const [status, setStatus] = useState<DocStatus>("published")
  const [projectId, setProjectId] = useState<string>("")
  const [tagsText, setTagsText] = useState("")
  const [coverUrl, setCoverUrl] = useState<string | null>(null)
  const [editorMode, setEditorMode] = useState<"preview" | "blocks" | "markdown">("preview")
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "conflict">("saved")
  const [coverMenuOpen, setCoverMenuOpen] = useState(false)
  const [coverTab, setCoverTab] = useState<"uploaded" | "gradients" | "link">("uploaded")
  const [customCoverLink, setCustomCoverLink] = useState("")
  const [fullWidth, setFullWidth] = useState(false)
  const versionRef = useRef<number>(1)

  const { data: uploadedCovers = [] } = useQuery({
    queryKey: ["storage-assets", "covers"],
    queryFn: () => apiRequest<StorageAsset[]>("/storage/assets?folder=covers"),
  })

  const { data: tree } = useQuery({
    queryKey: ["docs-tree"],
    queryFn: () => apiRequest<DocTreeNode[]>("/docs/tree"),
  })

  const { data: templates } = useQuery({
    queryKey: ["doc-templates"],
    queryFn: () => apiRequest<DocTemplate[]>("/templates"),
  })

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/projects"),
  })

  const { data: docDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["doc-detail", docId],
    queryFn: () => apiRequest<DocDetailView>(`/docs/${docId}`),
    enabled: Boolean(docId),
  })

  useEffect(() => {
    if (!docId && tree && tree.length > 0) {
      navigate(`/docs/${tree[0].id}`, { replace: true })
    }
  }, [docId, tree, navigate])

  useEffect(() => {
    if (docDetail?.document) {
      const d = docDetail.document
      setTitle(d.title)
      setContent(d.content_md)
      setStatus(d.status)
      setProjectId(d.project_id || "")
      setTagsText(d.tags.join(", "))
      setCoverUrl(d.cover_url || null)
      versionRef.current = d.version
      setSaveState("saved")
    }
  }, [docDetail?.document.id])

  const createMutation = useMutation({
    mutationFn: (payload: { title: string; parent_id?: string | null; template_id?: string }) =>
      apiRequest<DocumentItem>("/docs", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["docs-count"] })
      navigate(`/docs/${created.id}`)
    },
  })

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<DocumentItem>(`/docs/${docId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onMutate: () => setSaveState("saving"),
    onSuccess: (updated) => {
      versionRef.current = updated.version
      setSaveState("saved")
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["doc-detail", docId] })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        setSaveState("conflict")
      } else {
        setSaveState("dirty")
      }
    },
  })

  const favoriteMutation = useMutation({
    mutationFn: (is_favorite: boolean) =>
      apiRequest<DocumentItem>(`/docs/${docId}/favorite`, {
        method: "PATCH",
        body: JSON.stringify({ is_favorite }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["doc-detail", docId] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/docs/${docId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["docs-count"] })
      navigate("/docs", { replace: true })
    },
  })

  const triggerSave = () => {
    if (!docId) return
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
    updateMutation.mutate({
      title: title.trim() || "Untitled Page",
      content_md: content,
      status,
      project_id: projectId || null,
      tags,
      cover_url: coverUrl,
      expected_version: versionRef.current,
    })
  }

  // Debounced auto-save
  useEffect(() => {
    if (!docId || saveState !== "dirty") return
    const timer = window.setTimeout(triggerSave, 1000)
    return () => window.clearTimeout(timer)
  }, [docId, saveState, title, content, status, projectId, tagsText, coverUrl])

  const handleExportMarkdown = () => {
    const blob = new Blob([`# ${title}\n\n${content}`], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${(title || "document").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!docId) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-10 text-center text-card-foreground shadow-sm">
        <BookOpen className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold">Team Wiki & Documentation</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Start with a blank Notion-style block canvas or pick a starter template below.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="gap-1.5"
            onClick={() => createMutation.mutate({ title: "Untitled Page" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Blank Page</span>
          </Button>
          {templates?.map((tpl) => (
            <Button
              key={tpl.id}
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => createMutation.mutate({ title: tpl.name, template_id: tpl.id })}
            >
              <FileCode2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{tpl.name}</span>
            </Button>
          ))}
        </div>
      </div>
    )
  }

  if (detailLoading || !docDetail) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-12 w-2/3 rounded-xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    )
  }

  return (
    <article
      className={`mx-auto w-full overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm transition-all ${
        fullWidth ? "max-w-none" : "max-w-4xl"
      }`}
    >
      {/* Page Cover (Image URL or CSS Gradient) */}
      {coverUrl && (
        coverUrl.startsWith("http://") ||
        coverUrl.startsWith("https://") ||
        coverUrl.startsWith("data:") ? (
          <div className="h-44 w-full overflow-hidden border-b border-border bg-muted sm:h-52">
            <img
              src={coverUrl}
              alt={`${title || "Document"} cover`}
              className="h-full w-full object-cover"
            />
          </div>
        ) : (
          <div className="h-36 w-full border-b border-border" style={{ background: coverUrl }} />
        )
      )}

      {/* Compact Sticky Document Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-2.5 sm:px-8">
        <nav
          aria-label="Document breadcrumbs"
          className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link to="/docs" className="hover:text-foreground">
            Wiki
          </Link>
          {docDetail.breadcrumbs.map((bc) => (
            <span key={bc.id} className="flex items-center gap-1.5">
              <span>/</span>
              <Link to={`/docs/${bc.id}`} className="hover:text-foreground">
                {bc.title}
              </Link>
            </span>
          ))}
          <span>/</span>
          <span className="max-w-44 truncate font-medium text-foreground">
            {title || "Untitled"}
          </span>
        </nav>

        <div className="relative flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">
            {saveState === "saving"
              ? "Saving..."
              : saveState === "dirty"
                ? "Unsaved"
                : saveState === "conflict"
                  ? "Conflict"
                  : `Saved v${versionRef.current}`}
          </Badge>

          <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
            <button
              type="button"
              onClick={() => setEditorMode("preview")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                editorMode === "preview"
                  ? "bg-card text-card-foreground font-medium"
                  : "text-muted-foreground"
              }`}
            >
              <Eye className="h-3 w-3" aria-hidden="true" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorMode("blocks")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                editorMode === "blocks"
                  ? "bg-card text-card-foreground font-medium"
                  : "text-muted-foreground"
              }`}
            >
              <LayoutList className="h-3 w-3" aria-hidden="true" />
              <span>Blocks</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorMode("markdown")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                editorMode === "markdown"
                  ? "bg-card text-card-foreground font-medium"
                  : "text-muted-foreground"
              }`}
            >
              <Code2 className="h-3 w-3" aria-hidden="true" />
              <span>MD</span>
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMentionMenuOpen((o) => !o)}
              aria-label="Mention a teammate in this doc"
              title="Tag / @mention a teammate"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Mention</span>
            </button>
            {mentionMenuOpen && (
              <div className="absolute right-0 top-9 z-30 w-56 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl">
                <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                  Tag & notify teammate
                </p>
                {(members ?? []).length === 0 ? (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">No teammates yet.</p>
                ) : (
                  (members ?? []).map((m) => (
                    <button
                      key={m.user_id}
                      type="button"
                      onClick={async () => {
                        setMentionMenuOpen(false)
                        const nextContent = `${content}${content.endsWith("\n") || !content ? "" : "\n"}@${m.full_name} `
                        setContent(nextContent)
                        setSaveState("dirty")
                        try {
                          await apiRequest("/notifications/send", {
                            method: "POST",
                            body: JSON.stringify({
                              to: m.email,
                              subject: `You were tagged in doc "${title || "Untitled"}"`,
                              body_text: `You were @mentioned in Team Wiki page "${title || "Untitled"}". Open Team Wiki to view and collaborate.`,
                              event_type: "mention",
                            }),
                          })
                          queryClient.invalidateQueries({ queryKey: ["workspace-notifications"] })
                          setMentionNotice(`Tagged & notified @${m.full_name}`)
                          setTimeout(() => setMentionNotice(null), 3000)
                        } catch {
                          // ignore if offline
                        }
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                    >
                      <span className="truncate font-medium text-foreground">{m.full_name}</span>
                      <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                        {m.custom_role_name || m.role}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {mentionNotice && (
            <Badge variant="secondary" className="text-[11px]">
              {mentionNotice}
            </Badge>
          )}

          <button
            type="button"
            onClick={() => setFullWidth((w) => !w)}
            aria-label={fullWidth ? "Switch to standard page width" : "Switch to full page width"}
            title={fullWidth ? "Standard width" : "Full width"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {fullWidth ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setCoverMenuOpen((o) => !o)}
            aria-label="Change page cover"
            title="Page cover"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Image className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {coverMenuOpen && (
            <div className="absolute right-0 top-10 z-30 w-72 rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
              <div className="mb-2.5 flex items-center justify-between gap-1 border-b border-border pb-2">
                <div className="inline-flex rounded-lg bg-muted p-0.5 text-[11px]">
                  {(
                    [
                      { id: "uploaded", label: "Covers" },
                      { id: "gradients", label: "Gradients" },
                      { id: "link", label: "Link" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCoverTab(t.id)}
                      className={`rounded-md px-2 py-1 font-medium transition-colors ${
                        coverTab === t.id
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {coverUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverUrl(null)
                      setSaveState("dirty")
                      setCoverMenuOpen(false)
                    }}
                    className="text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                )}
              </div>

              {coverTab === "uploaded" && (
                <div className="space-y-2">
                  {uploadedCovers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                      <p>No covers uploaded yet.</p>
                      <Link
                        to="/storage"
                        onClick={() => setCoverMenuOpen(false)}
                        className="mt-1 inline-block font-medium text-primary hover:underline"
                      >
                        Upload covers in Storage →
                      </Link>
                    </div>
                  ) : (
                    <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                      {uploadedCovers
                        .filter((c) => Boolean(c.public_url))
                        .map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCoverUrl(c.public_url || null)
                              setSaveState("dirty")
                              setCoverMenuOpen(false)
                            }}
                            title={c.file_name}
                            className="group relative aspect-[16/9] overflow-hidden rounded-lg border border-border bg-muted hover:ring-2 hover:ring-primary"
                          >
                            <img
                              src={c.public_url!}
                              alt={c.file_name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                    </div>
                  )}
                  <Link
                    to="/storage"
                    onClick={() => setCoverMenuOpen(false)}
                    className="block text-center text-[11px] font-medium text-primary hover:underline"
                  >
                    Manage covers in Storage
                  </Link>
                </div>
              )}

              {coverTab === "gradients" && (
                <div className="space-y-1">
                  {COVER_PRESETS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => {
                        setCoverUrl(c.value)
                        setSaveState("dirty")
                        setCoverMenuOpen(false)
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                    >
                      <span
                        className="h-3.5 w-6 rounded border border-border"
                        style={{ background: c.value || "transparent" }}
                        aria-hidden="true"
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {coverTab === "link" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const trimmed = customCoverLink.trim()
                    if (!trimmed) return
                    setCoverUrl(trimmed)
                    setCustomCoverLink("")
                    setSaveState("dirty")
                    setCoverMenuOpen(false)
                  }}
                  className="space-y-2"
                >
                  <input
                    type="url"
                    value={customCoverLink}
                    onChange={(e) => setCustomCoverLink(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    required
                  />
                  <Button type="submit" size="sm" className="w-full">
                    Apply Cover URL
                  </Button>
                </form>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => favoriteMutation.mutate(!docDetail.document.is_favorite)}
            aria-label={docDetail.document.is_favorite ? "Unfavorite page" : "Favorite page"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border ${
              docDetail.document.is_favorite
                ? "bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            aria-label="Export Markdown"
            title="Export .md"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsLocked((prev) => {
                const next = !prev
                toast({
                  title: next ? "Page locked" : "Page unlocked",
                  description: next
                    ? "Read-only protection enabled to prevent accidental edits."
                    : "Editing re-enabled for this document.",
                  variant: "info",
                })
                return next
              })
            }}
            aria-label={isLocked ? "Unlock page" : "Lock page"}
            title={isLocked ? "Unlock page for editing" : "Lock page (read-only)"}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs transition-colors ${
              isLocked
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {isLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isLocked ? "Locked" : "Lock"}</span>
          </button>

          <button
            type="button"
            onClick={triggerSave}
            disabled={isLocked}
            aria-label="Save now"
            title="Save now"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label="Delete page"
            title="Delete page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Notion Page Body (Full-Width by default, toggleable to Standard) */}
      <div
        className={`mx-auto space-y-6 px-5 py-7 transition-all sm:px-10 ${
          fullWidth ? "max-w-none" : "max-w-3xl"
        }`}
      >
        {saveState === "conflict" && (
          <Alert variant="destructive">
            <AlertTitle>Version conflict</AlertTitle>
            <AlertDescription>
              This page was edited elsewhere. Refresh to load the latest version.
            </AlertDescription>
          </Alert>
        )}

        {/* Huge Notion Title */}
        <input
          type="text"
          value={title}
          readOnly={isLocked}
          onChange={(e) => {
            if (isLocked) return
            setTitle(e.target.value)
            setSaveState("dirty")
          }}
          placeholder="Untitled"
          aria-label="Document title"
          className="w-full bg-transparent text-3xl font-bold tracking-tight text-foreground placeholder:text-muted-foreground/45 focus:outline-none sm:text-4xl"
        />

        {/* Notion-style Key-Value Properties Table */}
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-muted/25 p-3 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-muted-foreground">Status</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as DocStatus)
                setSaveState("dirty")
              }}
              aria-label="Document status"
              className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value)
                setSaveState("dirty")
              }}
              aria-label="Linked project"
              className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
            >
              <option value="">No project link</option>
              {projects?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key}: {p.name}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={tagsText}
            onChange={(e) => {
              setTagsText(e.target.value)
              setSaveState("dirty")
            }}
            placeholder="Tags (comma separated)"
            aria-label="Document tags"
            className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground"
          />
        </div>

        {/* True Notion Rich Reader, Interactive Block Canvas, OR Raw Markdown */}
        <div className="min-h-80 pt-1">
          {editorMode === "preview" ? (
            <MarkdownPreview markdown={content} />
          ) : editorMode === "blocks" ? (
            <NotionBlockEditor
              docKey={docDetail.document.id}
              initialMarkdown={content}
              onChangeMarkdown={(nextMd) => {
                setContent(nextMd)
                setSaveState("dirty")
              }}
            />
          ) : (
            <textarea
              rows={20}
              value={content}
              onChange={(e) => {
                setContent(e.target.value)
                setSaveState("dirty")
              }}
              aria-label="Raw Markdown source"
              className="w-full rounded-xl border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            />
          )}
        </div>

        {/* Subpages Section */}
        <div className="border-t border-border pt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Subpages ({docDetail.children.length})
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 text-xs"
              onClick={() =>
                createMutation.mutate({
                  title: "Untitled Subpage",
                  parent_id: docDetail.document.id,
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Subpage</span>
            </Button>
          </div>

          {docDetail.children.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {docDetail.children.map((child) => (
                <Link
                  key={child.id}
                  to={`/docs/${child.id}`}
                  className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground hover:border-ring hover:text-primary"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{child.title}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${title || "Untitled"}"?`}
        description="This Team Wiki page will be permanently removed from your workspace. Subpages will be promoted to the parent level."
        confirmLabel="Delete Page"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false)
          deleteMutation.mutate()
          toast({ title: "Page deleted", description: `"${title || "Untitled"}" was deleted.`, variant: "success" })
        }}
      />
    </article>
  )
}
