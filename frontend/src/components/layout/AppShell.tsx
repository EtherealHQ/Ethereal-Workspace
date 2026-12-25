import { useEffect, useState } from "react"
import { Link, NavLink, Outlet } from "react-router-dom"
import {
  BookOpen,
  Check,
  ChevronDown,
  FlaskConical,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react"
import { Badge } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import {
  applyColorPreset,
  applyThemeMode,
  COLOR_PRESETS,
  getStoredColorPreset,
  getStoredThemeMode,
  type ColorPreset,
  type ThemeMode,
} from "@/lib/theme"
import { GlobalCommandPalette } from "@/components/command/GlobalCommandPalette"

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/projects", label: "Projects", icon: FolderKanban, end: false },
  { to: "/docs", label: "Team Docs", icon: BookOpen, end: false },
  { to: "/settings", label: "Settings", icon: Settings, end: false },
]

export function AppShell() {
  const { user, activeWorkspace, workspaces, switchWorkspace, logout } = useAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode())
  const [colorPreset, setColorPreset] = useState<ColorPreset>(() => getStoredColorPreset())

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
      if (e.key === "Escape") {
        setMobileMenuOpen(false)
        setWorkspaceMenuOpen(false)
        setThemeMenuOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const toggleMode = () => {
    const next: ThemeMode = themeMode === "dark" ? "light" : "dark"
    setThemeMode(next)
    applyThemeMode(next)
  }

  const selectPreset = (preset: ColorPreset) => {
    setColorPreset(preset)
    applyColorPreset(preset)
    setThemeMenuOpen(false)
  }

  const initials = (user?.full_name || "EW")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 lg:flex ${
          sidebarCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {/* Brand + Workspace Switcher */}
        <div className="relative flex h-14 items-center justify-between border-b border-border px-3">
          {!sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setWorkspaceMenuOpen((o) => !o)}
              aria-expanded={workspaceMenuOpen}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="truncate text-sm font-semibold text-sidebar-foreground">
                  {activeWorkspace?.name || "Ethereal"}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ) : (
            <Link
              to="/"
              aria-label="Ethereal Workspace Home"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {/* Workspace Switcher Popover */}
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
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="truncate">{ws.name}</span>
                  {ws.id === activeWorkspace?.id && (
                    <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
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

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 space-y-1 p-2.5">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="mb-2 flex h-10 w-full items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-sidebar-foreground hover:bg-muted"
                  } ${sidebarCollapsed ? "justify-center px-0" : ""}`
                }
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </NavLink>
            )
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-border p-3">
          <div className={`flex items-center gap-2.5 ${sidebarCollapsed ? "justify-center" : ""}`}>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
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
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar text-sidebar-foreground">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <span className="flex items-center gap-2 font-semibold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="truncate text-sm">{activeWorkspace?.name || "Ethereal"}</span>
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

            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-sidebar-foreground hover:bg-muted"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>

            <div className="border-t border-border p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  logout()
                }}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium text-card-foreground hover:bg-muted"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {activeWorkspace?.is_sandbox && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted px-4 py-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <FlaskConical className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Sandbox Mode active: isolated workspace session for demo evaluation.</span>
            </span>
            <Badge variant="outline">Isolated</Badge>
          </div>
        )}

        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open global search"
              className="flex h-9 w-48 items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 text-xs text-muted-foreground hover:border-ring hover:text-foreground sm:w-72"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Search projects, tasks, docs...</span>
              </span>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="relative flex items-center gap-2">
            {/* OKLCH Color Preset Picker */}
            <button
              type="button"
              onClick={() => setThemeMenuOpen((o) => !o)}
              aria-label="Change color theme preset"
              aria-expanded={themeMenuOpen}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-card-foreground hover:bg-muted"
            >
              <Palette className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Theme</span>
            </button>

            {themeMenuOpen && (
              <div className="absolute right-11 top-11 z-40 w-48 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
                <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  OKLCH Accent Preset
                </p>
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-muted"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-3 w-3 rounded-full border border-border ${preset.swatchClass}`}
                        aria-hidden="true"
                      />
                      <span>{preset.label}</span>
                    </span>
                    {colorPreset === preset.id && (
                      <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleMode}
              aria-label={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
            >
              {themeMode === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Page Outlet */}
        <main className="flex-1 overflow-x-hidden px-4 py-6 pb-20 sm:px-6 lg:pb-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-border bg-sidebar/95 backdrop-blur-xs lg:hidden"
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
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <GlobalCommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  )
}
