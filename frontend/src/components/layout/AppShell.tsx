import { useEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderKanban,
  HardDrive,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Users,
  X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { apiRequest } from "@/lib/api"
import { getSavedDarkMode, setDarkModePreference } from "@/lib/theme"
import type { DocTreeNode, DocumentItem, Project, Shortcut } from "@/lib/types"
import { getShortcutIcon } from "@/components/shortcuts/ShortcutsBar"
import { ThemePickerPopover } from "@/components/theme/ThemePickerPopover"
import { NotificationBellPopover } from "@/components/notifications/NotificationBellPopover"
import { GlobalCommandPalette } from "@/components/command/GlobalCommandPalette"
import { BrandLogo } from "@/components/branding/BrandLogo"
import { useBranding } from "@/context/BrandingContext"

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/projects", label: "Projects", icon: FolderKanban, end: true },
  { to: "/docs", label: "Team Wiki", icon: BookOpen, end: true },
  { to: "/storage", label: "Storage", icon: HardDrive, end: true },
  { to: "/team", label: "Team", icon: Users, end: true },
  { to: "/settings", label: "Settings", icon: Settings, end: false },
]

function SidebarDocNode({
  node,
  depth,
  pathname,
  onAddSubpage,
}: {
  node: DocTreeNode
  depth: number
  pathname: string
  onAddSubpage: (parentId: string) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const hasChildren = node.children.length > 0
  const isActive = pathname === `/docs/${node.id}`

  return (
    <li>
      <div
        className={`group flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 text-xs transition-colors ${
          isActive
            ? "bg-primary text-primary-foreground font-medium"
            : "text-sidebar-foreground/85 hover:bg-muted hover:text-sidebar-foreground"
        }`}
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? "Collapse" : "Expand"}
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-background/20"
            >
              {expanded ? (
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-block h-4 w-4 shrink-0" />
          )}
          <Link to={`/docs/${node.id}`} className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
            {node.is_favorite ? (
              <Star className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
            ) : (
              <FileText className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
            )}
            <span className="truncate">{node.title}</span>
          </Link>
        </div>
        <button
          type="button"
          onClick={() => onAddSubpage(node.id)}
          aria-label={`Add subpage under ${node.title}`}
          title="Add subpage"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-background/20 group-hover:opacity-100"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
      {hasChildren && expanded && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <SidebarDocNode
              key={child.id}
              node={child}
              depth={depth + 1}
              pathname={pathname}
              onAddSubpage={onAddSubpage}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

export function AppShell() {
  const { user, activeWorkspace, workspaces, switchWorkspace, logout } = useAuth()
  const { branding } = useBranding()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [isDark, setIsDark] = useState<boolean>(() => getSavedDarkMode())
  const gPressedAtRef = useRef<number>(0)

  const { data: sidebarProjects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/projects"),
  })

  const { data: sidebarDocsTree } = useQuery({
    queryKey: ["docs-tree"],
    queryFn: () => apiRequest<DocTreeNode[]>("/docs/tree"),
  })

  const { data: sidebarShortcuts } = useQuery({
    queryKey: ["shortcuts", "workspace"],
    queryFn: () => apiRequest<Shortcut[]>("/shortcuts?scope=workspace"),
  })
  const pinnedSidebarShortcuts = (sidebarShortcuts || []).filter((s) => s.is_pinned)

  const quickCreateDoc = useMutation({
    mutationFn: (parent_id?: string) =>
      apiRequest<DocumentItem>("/docs", {
        method: "POST",
        body: JSON.stringify({
          title: parent_id ? "Untitled Subpage" : "Untitled Page",
          parent_id: parent_id || null,
        }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["docs-count"] })
      navigate(`/docs/${created.id}`)
    },
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
        return
      }
      if (e.key === "Escape") {
        setMobileMenuOpen(false)
        setWorkspaceMenuOpen(false)
        setShortcutsOpen(false)
        return
      }

      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return

      if (e.key === "?") {
        e.preventDefault()
        setShortcutsOpen((prev) => !prev)
        return
      }

      const now = Date.now()
      const key = e.key.toLowerCase()
      if (key === "g") {
        gPressedAtRef.current = now
        return
      }
      if (now - gPressedAtRef.current < 800) {
        if (key === "d") {
          e.preventDefault()
          navigate("/")
        } else if (key === "p") {
          e.preventDefault()
          navigate("/projects")
        } else if (key === "w") {
          e.preventDefault()
          navigate("/docs")
        } else if (key === "t") {
          e.preventDefault()
          navigate("/team")
        } else if (key === "u") {
          e.preventDefault()
          navigate("/profile")
        } else if (key === "s") {
          e.preventDefault()
          navigate("/settings")
        }
        gPressedAtRef.current = 0
      }
    }
    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ dark: boolean }>).detail
      if (detail) setIsDark(detail.dark)
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("ethereal-theme-change", onThemeChange)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("ethereal-theme-change", onThemeChange)
    }
  }, [navigate])

  const toggleMode = () => {
    const next = !isDark
    setIsDark(next)
    setDarkModePreference(next)
  }

  const initials = (user?.full_name || "EW")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background text-foreground">
      {/* Unified Notion + Linear Desktop Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 lg:flex ${
          sidebarCollapsed ? "w-[68px]" : "w-64"
        }`}
      >
        {/* Workspace Switcher */}
        <div className="relative flex h-14 items-center justify-between border-b border-border px-3">
          {!sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setWorkspaceMenuOpen((o) => !o)}
              aria-expanded={workspaceMenuOpen}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="flex min-w-0 items-center gap-2">
                <BrandLogo variant="console" size="md" />
                <span className="truncate text-sm font-semibold text-sidebar-foreground">
                  {activeWorkspace?.name || branding.app_name}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ) : (
            <Link
              to="/"
              aria-label={`${branding.app_name} Home`}
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <BrandLogo variant="console" size="lg" />
            </Link>
          )}

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {workspaceMenuOpen && !sidebarCollapsed && (
            <div className="absolute left-3 right-3 top-13 z-40 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Workspaces
              </p>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={async () => {
                    setWorkspaceMenuOpen(false)
                    if (ws.id !== activeWorkspace?.id) {
                      await switchWorkspace(ws.id)
                      queryClient.invalidateQueries()
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-muted"
                >
                  <span className="truncate">{ws.name}</span>
                  {ws.id === activeWorkspace?.id && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  )}
                </button>
              ))}
              <div className="mt-1 border-t border-border pt-1">
                <Link
                  to="/settings"
                  onClick={() => setWorkspaceMenuOpen(false)}
                  className="block rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Manage or create workspace
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Workspace Tree */}
        <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto p-2.5">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="mb-1 flex h-9 w-full items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {/* Core Views */}
          <div className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-sidebar-foreground/85 hover:bg-muted hover:text-sidebar-foreground"
                    } ${sidebarCollapsed ? "justify-center px-0" : ""}`
                  }
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </NavLink>
              )
            })}
          </div>

          {/* Live Projects List (Jira / Linear Style) */}
          {!sidebarCollapsed && (
            <div>
              <div className="mb-1 flex items-center justify-between px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Projects
                </span>
                <Link
                  to="/projects"
                  aria-label="Create or manage projects"
                  title="New project"
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <ul className="space-y-0.5">
                {sidebarProjects && sidebarProjects.length > 0 ? (
                  sidebarProjects.map((proj) => {
                    const active = location.pathname === `/projects/${proj.id}`
                    return (
                      <li key={proj.id}>
                        <Link
                          to={`/projects/${proj.id}`}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground font-medium"
                              : "text-sidebar-foreground/85 hover:bg-muted hover:text-sidebar-foreground"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2 truncate">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: proj.color || "#6366f1" }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{proj.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] opacity-70">
                            {proj.key}
                          </span>
                        </Link>
                      </li>
                    )
                  })
                ) : (
                  <li className="px-2 py-1 text-[11px] text-muted-foreground">No projects yet</li>
                )}
              </ul>
            </div>
          )}

          {/* Live Nested Team Wiki Tree (Notion Style) */}
          {!sidebarCollapsed && (
            <div>
              <div className="mb-1 flex items-center justify-between px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Team Wiki
                </span>
                <button
                  type="button"
                  onClick={() => quickCreateDoc.mutate(undefined)}
                  aria-label="New wiki page"
                  title="New page"
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <ul className="space-y-0.5">
                {sidebarDocsTree && sidebarDocsTree.length > 0 ? (
                  sidebarDocsTree.map((node) => (
                    <SidebarDocNode
                      key={node.id}
                      node={node}
                      depth={0}
                      pathname={location.pathname}
                      onAddSubpage={(pid) => quickCreateDoc.mutate(pid)}
                    />
                  ))
                ) : (
                  <li className="px-2 py-1 text-[11px] text-muted-foreground">No pages yet</li>
                )}
              </ul>
            </div>
          )}

          {/* Jira-Style Pinned Workspace Shortcuts */}
          {!sidebarCollapsed && pinnedSidebarShortcuts.length > 0 && (
            <div>
              <div className="mb-1 flex items-center justify-between px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Shortcuts
                </span>
              </div>
              <ul className="space-y-0.5">
                {pinnedSidebarShortcuts.map((item) => {
                  const Icon = getShortcutIcon(item.category)
                  return (
                    <li key={item.id}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={item.description ? `${item.title} (${item.description})` : item.url}
                        className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-sidebar-foreground/85 transition-colors hover:bg-muted hover:text-sidebar-foreground"
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">{item.title}</span>
                        </span>
                        <ExternalLink
                          className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </nav>

        {/* User Footer -> Clickable Profile Link */}
        <div className="border-t border-border p-3">
          <div className={`flex items-center gap-2 ${sidebarCollapsed ? "justify-center" : ""}`}>
            <Link
              to="/profile"
              title="My Profile & Security"
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 transition-colors hover:bg-muted ${
                location.pathname === "/profile" ? "bg-muted" : ""
              } ${sidebarCollapsed ? "justify-center flex-none" : ""}`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                {initials}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-sidebar-foreground">
                    {user?.full_name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
                </div>
              )}
            </Link>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex bg-transparent lg:hidden">
          <div
            className="fixed inset-0 bg-transparent"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar text-sidebar-foreground shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <span className="flex items-center gap-2 font-semibold">
                <BrandLogo variant="console" size="md" />
                <span className="truncate text-sm">{activeWorkspace?.name || branding.app_name}</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Workspace switcher and trees" className="flex-1 space-y-5 overflow-y-auto p-3">
              {/* Workspace Switcher */}
              {workspaces.length > 1 && (
                <div>
                  <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Workspaces
                  </p>
                  <div className="space-y-1">
                    {workspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={async () => {
                          setMobileMenuOpen(false)
                          if (ws.id !== activeWorkspace?.id) {
                            await switchWorkspace(ws.id)
                            queryClient.invalidateQueries()
                          }
                        }}
                        className={`flex min-h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm ${
                          ws.id === activeWorkspace?.id
                            ? "bg-primary/10 font-medium text-primary"
                            : "text-sidebar-foreground hover:bg-muted"
                        }`}
                      >
                        <span className="truncate">{ws.name}</span>
                        {ws.id === activeWorkspace?.id && (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Projects Quick Jump */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Projects
                  </p>
                  <Link
                    to="/projects"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Manage projects"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {sidebarProjects && sidebarProjects.length > 0 ? (
                  <div className="space-y-0.5">
                    {sidebarProjects.map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex min-h-10 items-center justify-between rounded-xl px-3 text-sm ${
                          location.pathname === `/projects/${p.id}`
                            ? "bg-primary text-primary-foreground font-medium"
                            : "text-sidebar-foreground hover:bg-muted"
                        }`}
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="font-mono text-xs opacity-75">{p.key}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="px-2 text-xs text-muted-foreground">No projects yet.</p>
                )}
              </div>

              {/* Nested Team Wiki Tree */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Team Wiki
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      quickCreateDoc.mutate(undefined)
                    }}
                    aria-label="Create new wiki page"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                {sidebarDocsTree && sidebarDocsTree.length > 0 ? (
                  <ul className="space-y-0.5" onClick={() => setMobileMenuOpen(false)}>
                    {sidebarDocsTree.map((node) => (
                      <SidebarDocNode
                        key={node.id}
                        node={node}
                        depth={0}
                        pathname={location.pathname}
                        onAddSubpage={(parentId) => quickCreateDoc.mutate(parentId)}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 text-xs text-muted-foreground">No wiki pages yet.</p>
                )}
              </div>
            </nav>

            <div className="space-y-2 border-t border-border p-3">
              <Link
                to="/profile"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-muted"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">{user?.full_name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">View profile & security</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  logout()
                }}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-medium text-card-foreground hover:bg-muted"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {activeWorkspace?.is_sandbox && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted px-4 py-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <FlaskConical className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Sandbox Mode: pre-seeded demo workspace isolated from production data.</span>
            </span>
            <Badge variant="outline">Isolated</Badge>
          </div>
        )}

        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 w-full max-w-full items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open global search"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-xs text-muted-foreground hover:border-ring hover:text-foreground sm:w-64 sm:justify-between sm:gap-2 sm:px-3"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="hidden truncate sm:inline">Search issues, projects, wiki...</span>
              </span>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="View keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted sm:inline-flex"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </button>

            <NotificationBellPopover />

            <ThemePickerPopover />

            <button
              type="button"
              onClick={toggleMode}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/profile"
              aria-label="My Profile & Security"
              title={`${user?.full_name || "Profile"} — Profile & Security`}
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                location.pathname === "/profile"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-card-foreground hover:bg-muted"
              }`}
            >
              <span>{initials}</span>
              {user?.must_change_password && (
                <span
                  aria-label="Password update required"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-background"
                />
              )}
            </Link>
          </div>
        </header>

        {/* Clean Ethereal UI Alert Banner for First-Time Login Password Update */}
        {user?.must_change_password && location.pathname !== "/profile" && (
          <div className="px-3 pt-3 sm:px-5">
            <Alert variant="warning">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <AlertTitle>First-time login: temporary password detected</AlertTitle>
                  <AlertDescription>
                    Please update your temporary password in your Profile & Security page to secure your account.
                  </AlertDescription>
                </div>
                <Link
                  to="/profile#security"
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  Update Password
                </Link>
              </div>
            </Alert>
          </div>
        )}

        <main className="flex-1 overflow-x-hidden px-3 py-4 pb-20 sm:px-5 lg:pb-6">
          <div className="w-full">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-border bg-sidebar lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label === "Team Wiki" ? "Wiki" : item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <GlobalCommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-transparent px-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl ring-1 ring-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { keys: "Ctrl / Cmd + K", desc: "Open global command palette" },
                { keys: "G then D", desc: "Go to Workspace Overview" },
                { keys: "G then P", desc: "Go to Projects & Kanban" },
                { keys: "G then W", desc: "Go to Team Wiki" },
                { keys: "G then S", desc: "Go to Workspace Settings" },
                { keys: "?", desc: "Toggle shortcuts guide" },
                { keys: "Esc", desc: "Close open dialogs or drawers" },
              ].map((s) => (
                <li key={s.keys} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{s.desc}</span>
                  <kbd className="rounded-lg border border-border bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                    {s.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
