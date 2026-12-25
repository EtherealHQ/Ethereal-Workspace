import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  FileCode2,
  FileText,
  FolderKanban,
  Image,
  Pencil,
  Plus,
  Save,
  Star,
  Trash2,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input, Skeleton } from "@etherealui/react"
import { apiRequest, ApiError } from "@/lib/api"
import { MarkdownPreview } from "@/lib/markdown"
import type {
  DocDetailView,
  DocStatus,
  DocTemplate,
  DocTreeNode,
  DocumentItem,
  Project,
} from "@/lib/types"

const SLASH_COMMANDS: Array<{ cmd: string; label: string; snippet: string }> = [
  { cmd: "/h1", label: "Heading 1", snippet: "# Heading 1\n" },
  { cmd: "/h2", label: "Heading 2", snippet: "## Section Heading\n" },
  { cmd: "/todo", label: "To-do checklist", snippet: "- [ ] Action item\n" },
  { cmd: "/code", label: "Code block", snippet: "```ts\n// code here\n```\n" },
  { cmd: "/callout", label: "Callout box", snippet: "> [!NOTE]\n> Important context here.\n" },
  {
    cmd: "/table",
    label: "Table",
    snippet: "| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |\n",
  },
  { cmd: "/quote", label: "Quote", snippet: "> Quoted insight\n" },
  { cmd: "/divider", label: "Divider", snippet: "\n---\n" },
]

const COVER_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "No Cover", value: null },
  { label: "Indigo Horizon", value: "linear-gradient(120deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)" },
  { label: "Emerald Ops", value: "linear-gradient(120deg, #022c22 0%, #065f46 60%, #059669 100%)" },
  { label: "Warm Terracotta", value: "linear-gradient(120deg, #431407 0%, #9a3412 55%, #c2410c 100%)" },
  { label: "Zinc Slate", value: "linear-gradient(120deg, #18181b 0%, #27272a 55%, #3f3f46 100%)" },
]

function TreeItem({
  node,
  activeDocId,
  depth,
  onCreateChild,
}: {
  node: DocTreeNode
  activeDocId?: string
  depth: number
  onCreateChild: (parentId: string) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const hasChildren = node.children.length > 0
  const isActive = node.id === activeDocId

  return (
    <li>
      <div
        className={`group flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-sm transition-colors ${
          isActive
            ? "bg-primary text-primary-foreground font-medium"
            : "text-foreground hover:bg-muted"
        }`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? "Collapse subpages" : "Expand subpages"}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-background/20"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-block h-5 w-5 shrink-0" />
          )}

          <Link
            to={`/docs/${node.id}`}
            className="flex min-w-0 flex-1 items-center gap-1.5 truncate py-0.5"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
            <span className="truncate">{node.title}</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => onCreateChild(node.id)}
          aria-label={`Add subpage under ${node.title}`}
          title="Add subpage"
          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 ${
            isActive ? "hover:bg-primary-foreground/15" : "hover:bg-background"
          }`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {hasChildren && expanded && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <TreeItem
              key={child.id}
              node={child}
              activeDocId={activeDocId}
              depth={depth + 1}
              onCreateChild={onCreateChild}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function flattenFavorites(nodes: DocTreeNode[]): DocTreeNode[] {
  const out: DocTreeNode[] = []
  const walk = (list: DocTreeNode[]) => {
    for (const n of list) {
      if (n.is_favorite) out.push(n)
      if (n.children.length > 0) walk(n.children)
    }
  }
  walk(nodes)
  return out
}

export function DocsPage() {
  const { docId } = useParams<{ docId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // New page form
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newTemplateId, setNewTemplateId] = useState("")
  const [newParentId, setNewParentId] = useState<string | null>(null)

  // Active editor state
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [status, setStatus] = useState<DocStatus>("published")
  const [projectId, setProjectId] = useState<string>("")
  const [tagsText, setTagsText] = useState("")
  const [coverUrl, setCoverUrl] = useState<string | null>(null)
  const [editorMode, setEditorMode] = useState<"edit" | "split" | "preview">("split")
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "conflict">("saved")
  const [slashOpen, setSlashOpen] = useState(false)
  const [coverMenuOpen, setCoverMenuOpen] = useState(false)
  const versionRef = useRef<number>(1)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const { data: tree, isLoading: treeLoading } = useQuery({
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

  // Auto-select first doc if visiting /docs with existing pages
  useEffect(() => {
    if (!docId && tree && tree.length > 0) {
      navigate(`/docs/${tree[0].id}`, { replace: true })
    }
  }, [docId, tree, navigate])

  // Sync loaded doc into editor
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
  }, [docDetail])

  const createMutation = useMutation({
    mutationFn: (payload: { title: string; parent_id?: string | null; template_id?: string }) =>
      apiRequest<DocumentItem>("/docs", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (created) => {
      setNewTitle("")
      setNewTemplateId("")
      setNewParentId(null)
      setShowCreateForm(false)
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

  // Debounced auto-save when dirty
  useEffect(() => {
    if (!docId || saveState !== "dirty") return
    const timer = window.setTimeout(() => {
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
    }, 1100)
    return () => window.clearTimeout(timer)
  }, [docId, saveState, title, content, status, projectId, tagsText, coverUrl])

  const favorites = useMemo(() => flattenFavorites(tree || []), [tree])

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    createMutation.mutate({
      title: newTitle.trim(),
      parent_id: newParentId,
      template_id: newTemplateId || undefined,
    })
  }

  const handleContentChange = (nextVal: string) => {
    setContent(nextVal)
    setSaveState("dirty")
    const cursorPos = textareaRef.current?.selectionStart ?? nextVal.length
    const beforeCursor = nextVal.slice(0, cursorPos)
    const currentLine = beforeCursor.split("\n").pop() || ""
    setSlashOpen(currentLine.trim() === "/")
  }

  const insertBlock = (snippet: string) => {
    const el = textareaRef.current
    if (!el) {
      setContent((prev) => `${prev}\n${snippet}`)
      setSaveState("dirty")
      setSlashOpen(false)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    let before = content.slice(0, start)
    const after = content.slice(end)
    if (slashOpen && before.endsWith("/")) {
      before = before.slice(0, -1)
    }
    const next = `${before}${snippet}${after}`
    setContent(next)
    setSaveState("dirty")
    setSlashOpen(false)
    requestAnimationFrame(() => {
      el.focus()
      const pos = before.length + snippet.length
      el.setSelectionRange(pos, pos)
    })
  }

  const handleExportMarkdown = () => {
    const blob = new Blob([`# ${title}\n\n${content}`], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${(title || "document").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Nested Wiki Sidebar */}
      <aside className="space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm lg:col-span-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-sm font-semibold tracking-tight">Team Wiki</h1>
          <Button
            type="button"
            size="sm"
            variant="primary"
            className="h-8 gap-1 px-2.5 text-xs"
            onClick={() => {
              setNewParentId(null)
              setShowCreateForm((s) => !s)
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </Button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="space-y-2.5 rounded-xl border border-border bg-background p-3"
          >
            <p className="text-[11px] font-medium text-muted-foreground">
              {newParentId ? "Create nested subpage" : "Create root page"}
            </p>
            <Input
              autoFocus
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Page title..."
              aria-label="New page title"
            />
            <select
              value={newTemplateId}
              onChange={(e) => setNewTemplateId(e.target.value)}
              aria-label="Choose page template"
              className="h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-card-foreground"
            >
              <option value="">Blank page</option>
              {templates?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCreateForm(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={createMutation.isPending}
              >
                Create
              </Button>
            </div>
          </form>
        )}

        {/* Favorites */}
        {favorites.length > 0 && (
          <div>
            <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Favorites
            </p>
            <ul className="space-y-0.5">
              {favorites.map((fav) => (
                <li key={fav.id}>
                  <Link
                    to={`/docs/${fav.id}`}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                      fav.id === docId
                        ? "bg-primary text-primary-foreground font-medium"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <Star className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{fav.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Nested Tree */}
        <div>
          <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Pages
          </p>
          {treeLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-8 rounded-xl" />
              <Skeleton className="h-8 rounded-xl" />
            </div>
          ) : !tree || tree.length === 0 ? (
            <p className="px-2 py-4 text-xs text-muted-foreground">
              No pages yet. Create a page or pick a PRD/RFC template.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {tree.map((node) => (
                <TreeItem
                  key={node.id}
                  node={node}
                  activeDocId={docId}
                  depth={0}
                  onCreateChild={(pid) => {
                    setNewParentId(pid)
                    setShowCreateForm(true)
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Notion-Style Document Canvas */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm lg:col-span-9">
        {!docId ? (
          <div className="flex min-h-[28rem] flex-col items-center justify-center p-8 text-center">
            <BookOpen className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold">Team Knowledge Base</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Create nested docs, start from built-in PRD or RFC templates, link pages to projects,
              and type / in the editor for quick Markdown blocks.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {templates?.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() =>
                    createMutation.mutate({ title: tpl.name, template_id: tpl.id })
                  }
                >
                  <FileCode2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{tpl.name}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : detailLoading || !docDetail ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-10 w-2/3 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        ) : (
          <div>
            {/* Cover Banner */}
            {coverUrl && (
              <div
                className="h-28 w-full border-b border-border"
                style={{ background: coverUrl }}
              />
            )}

            <div className="space-y-5 p-5 sm:p-7">
              {/* Top Breadcrumbs & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <nav aria-label="Document breadcrumbs" className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Link to="/docs" className="hover:text-foreground">
                    Docs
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
                  <span className="font-medium text-foreground">{title || "Untitled"}</span>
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

                  <button
                    type="button"
                    onClick={() => setCoverMenuOpen((o) => !o)}
                    aria-label="Change page cover"
                    title="Page cover"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2 text-xs text-foreground hover:bg-muted"
                  >
                    <Image className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Cover</span>
                  </button>

                  {coverMenuOpen && (
                    <div className="absolute right-24 top-10 z-30 w-44 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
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
                            className="h-3.5 w-5 rounded border border-border"
                            style={{ background: c.value || "transparent" }}
                            aria-hidden="true"
                          />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => favoriteMutation.mutate(!docDetail.document.is_favorite)}
                    aria-label={
                      docDetail.document.is_favorite ? "Remove from favorites" : "Add to favorites"
                    }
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
                    onClick={() => deleteMutation.mutate()}
                    aria-label="Delete document"
                    title="Delete page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {saveState === "conflict" && (
                <Alert variant="destructive">
                  <AlertTitle>Version conflict detected</AlertTitle>
                  <AlertDescription>
                    This document was modified in another session. Reload the page before saving to
                    avoid overwriting newer edits.
                  </AlertDescription>
                </Alert>
              )}

              {/* Notion-style Title */}
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  setSaveState("dirty")
                }}
                placeholder="Untitled page"
                aria-label="Document title"
                className="w-full bg-transparent text-2xl font-bold tracking-tight text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-3xl"
              />

              {/* Page Properties Bar */}
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-border bg-muted/35 p-3 sm:grid-cols-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Status</span>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as DocStatus)
                      setSaveState("dirty")
                    }}
                    aria-label="Document status"
                    className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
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
                    className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                  >
                    <option value="">No linked project</option>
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
                  className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground"
                />
              </div>

              {/* Editor Toolbar + Slash Block Quick Inserts */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-2">
                <div className="flex flex-wrap items-center gap-1">
                  {SLASH_COMMANDS.map((item) => (
                    <button
                      key={item.cmd}
                      type="button"
                      onClick={() => insertBlock(item.snippet)}
                      className="rounded-lg border border-border bg-background px-2 py-1 font-mono text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                      title={`Insert ${item.label}`}
                    >
                      {item.cmd}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
                    <button
                      type="button"
                      onClick={() => setEditorMode("edit")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                        editorMode === "edit"
                          ? "bg-card text-card-foreground font-medium"
                          : "text-muted-foreground"
                      }`}
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode("split")}
                      className={`hidden items-center gap-1 rounded-md px-2 py-1 text-xs sm:inline-flex ${
                        editorMode === "split"
                          ? "bg-card text-card-foreground font-medium"
                          : "text-muted-foreground"
                      }`}
                    >
                      <Columns2 className="h-3 w-3" aria-hidden="true" />
                      <span>Split</span>
                    </button>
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
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    className="h-8 gap-1 px-2.5 text-xs"
                    disabled={updateMutation.isPending}
                    onClick={() => {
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
                    }}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </Button>
                </div>
              </div>

              {/* Editor + Live Preview Split */}
              <div
                className={`relative grid gap-4 ${
                  editorMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {editorMode !== "preview" && (
                  <div className="relative">
                    <textarea
                      ref={textareaRef}
                      rows={18}
                      value={content}
                      onChange={(e) => handleContentChange(e.target.value)}
                      placeholder="Write Markdown or type / on a new line for Notion-style blocks..."
                      aria-label="Document Markdown content"
                      className="w-full rounded-xl border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    />

                    {/* Floating Slash Command Menu */}
                    {slashOpen && (
                      <div
                        role="menu"
                        aria-label="Insert block menu"
                        className="absolute left-3 top-12 z-30 w-60 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                      >
                        <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Insert Block
                        </p>
                        {SLASH_COMMANDS.map((item) => (
                          <button
                            key={item.cmd}
                            type="button"
                            role="menuitem"
                            onClick={() => insertBlock(item.snippet)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                          >
                            <span>{item.label}</span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {item.cmd}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {editorMode !== "edit" && (
                  <div className="min-h-80 rounded-xl border border-border bg-background p-5">
                    <MarkdownPreview content={content} />
                  </div>
                )}
              </div>

              {/* Child Subpages Footer */}
              <div className="border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Subpages ({docDetail.children.length})
                  </h2>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    onClick={() => {
                      setNewParentId(docDetail.document.id)
                      setShowCreateForm(true)
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Subpage</span>
                  </Button>
                </div>

                {docDetail.children.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
          </div>
        )}
      </section>
    </div>
  )
}
