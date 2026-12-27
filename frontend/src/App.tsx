import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AuthProvider, useAuth } from "@/context/AuthContext"
import { BrandingProvider } from "@/context/BrandingContext"
import { ToastProvider } from "@/context/ToastContext"
import { AppShell } from "@/components/layout/AppShell"
import { LoginPage } from "@/pages/LoginPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { ProjectsPage } from "@/pages/ProjectsPage"
import { ProjectBoardPage } from "@/pages/ProjectBoardPage"
import { DocsPage } from "@/pages/DocsPage"
import { TeamPage } from "@/pages/TeamPage"
import { StoragePage } from "@/pages/StoragePage"
import { ProfilePage } from "@/pages/ProfilePage"
import { SettingsPage } from "@/pages/SettingsPage"

const CACHE_KEY = "ethereal.query.cache.v2"
const CACHE_TTL_MS = 1000 * 60 * 5 // 5 minutes within active browser session

// Purge any stale legacy localStorage query cache
try {
  localStorage.removeItem("ethereal.query.cache.v1")
} catch {
  // Ignore
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000, // 30s fresh cache, revalidates cleanly after actions/refresh
      gcTime: 1000 * 60 * 15,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
})

// Session-scoped SWR Hydration (fast page refresh, auto-wiped when Chrome closes or on logout!)
try {
  const raw = sessionStorage.getItem(CACHE_KEY)
  if (raw) {
    const parsed = JSON.parse(raw) as {
      savedAt: number
      entries: Array<{ key: unknown[]; data: unknown }>
    }
    if (Date.now() - parsed.savedAt < CACHE_TTL_MS && Array.isArray(parsed.entries)) {
      for (const entry of parsed.entries) {
        queryClient.setQueryData(entry.key, entry.data)
      }
    }
  }
} catch {
  // Ignore corrupted cache
}

let persistTimer: number | null = null
queryClient.getQueryCache().subscribe(() => {
  if (persistTimer) window.clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    try {
      const entries = queryClient
        .getQueryCache()
        .getAll()
        .filter(
          (q) =>
            q.state.status === "success" &&
            q.state.data !== undefined &&
            q.queryKey[0] !== "storage-status" &&
            q.queryKey[0] !== "vault-secrets",
        )
        .slice(0, 30)
        .map((q) => ({ key: [...q.queryKey], data: q.state.data }))
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), entries }))
    } catch {
      // Ignore quota errors
    }
  }, 400)
})

function ProtectedRoutes() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading workspace session...
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <AppShell />
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrandingProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route element={<ProtectedRoutes />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:projectId" element={<ProjectBoardPage />} />
                  <Route path="/docs" element={<DocsPage />} />
                  <Route path="/docs/:docId" element={<DocsPage />} />
                  <Route path="/team" element={<TeamPage />} />
                  <Route path="/storage" element={<StoragePage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </BrandingProvider>
    </QueryClientProvider>
  )
}
