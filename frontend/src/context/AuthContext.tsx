import React, { createContext, useCallback, useContext, useEffect, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ApiError, apiRequest, getAuthToken, setAuthToken } from "@/lib/api"
import { seedSandboxWorkspace } from "@/lib/sandboxSeed"
import type { AuthResponse, UserDto, WorkspaceSummaryDto } from "@/lib/types"

const SESSION_KEY = "ethereal.auth.session"

interface AuthSession {
  user: UserDto
  activeWorkspace: WorkspaceSummaryDto
  workspaces: WorkspaceSummaryDto[]
}

interface AuthContextValue {
  isLoading: boolean
  isAuthenticated: boolean
  user: UserDto | null
  activeWorkspace: WorkspaceSummaryDto | null
  workspaces: WorkspaceSummaryDto[]
  login: (email: string, password: string) => Promise<void>
  register: (payload: {
    email: string
    full_name: string
    password: string
    workspace_name?: string
  }) => Promise<void>
  completeSetup: (payload: {
    app_name: string
    tagline?: string
    login_logo_url?: string
    console_logo_url?: string
    default_theme?: string
    sandbox_enabled?: boolean
    admin_email: string
    admin_full_name: string
    admin_password: string
    workspace_name?: string
  }) => Promise<void>
  startSandbox: () => Promise<void>
  switchWorkspace: (workspaceId: string) => Promise<void>
  createWorkspace: (name: string, icon?: string) => Promise<WorkspaceSummaryDto>
  changePassword: (payload: {
    newPassword: string
    currentPassword?: string
    otpCode?: string
  }) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function loadStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as AuthSession) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession())
  // Optimistic instant boot within the active browser session: survives page refresh,
  // but closing Chrome clears sessionStorage so the user must sign in again.
  const [isLoading, setIsLoading] = useState<boolean>(
    () => Boolean(getAuthToken()) && !loadStoredSession(),
  )

  const applyAuth = useCallback((res: AuthResponse) => {
    setAuthToken(res.access_token)
    const next: AuthSession = {
      user: res.user,
      activeWorkspace: res.active_workspace,
      workspaces: res.workspaces,
    }
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
    setSession(next)
  }, [])

  const logout = useCallback(() => {
    setAuthToken(null)
    sessionStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem("ethereal.query.cache.v2")
    localStorage.removeItem(SESSION_KEY)
    localStorage.removeItem("ethereal.query.cache.v1")
    queryClient.clear()
    setSession(null)
  }, [queryClient])

  useEffect(() => {
    const token = getAuthToken()
    if (!token) {
      setIsLoading(false)
      return
    }
    apiRequest<{
      user: UserDto
      active_workspace_id: string
      workspaces: WorkspaceSummaryDto[]
    }>("/auth/me")
      .then((me) => {
        const active =
          me.workspaces.find((w) => w.id === me.active_workspace_id) || me.workspaces[0]
        if (!active) {
          logout()
          return
        }
        const next: AuthSession = {
          user: me.user,
          activeWorkspace: active,
          workspaces: me.workspaces,
        }
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
        setSession(next)
      })
      .catch((err) => {
        // Only kick to /login when the token is genuinely rejected (401).
        // Never wipe session on transient mobile network blips or 5xx cold-start errors!
        if (err instanceof ApiError && err.status === 401) {
          logout()
        }
      })
      .finally(() => setIsLoading(false))
  }, [logout])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      })
      applyAuth(res)
    },
    [applyAuth],
  )

  const register = useCallback(
    async (payload: {
      email: string
      full_name: string
      password: string
      workspace_name?: string
    }) => {
      const res = await apiRequest<AuthResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      applyAuth(res)
    },
    [applyAuth],
  )

  const completeSetup = useCallback(
    async (payload: {
      app_name: string
      tagline?: string
      login_logo_url?: string
      console_logo_url?: string
      default_theme?: string
      sandbox_enabled?: boolean
      admin_email: string
      admin_full_name: string
      admin_password: string
      workspace_name?: string
    }) => {
      const res = await apiRequest<AuthResponse>("/branding/setup", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      applyAuth(res)
    },
    [applyAuth],
  )

  const startSandbox = useCallback(async () => {
    const res = await apiRequest<AuthResponse>("/auth/sandbox", {
      method: "POST",
    })
    applyAuth(res)
    await seedSandboxWorkspace(res.active_workspace.id, res.user.id, res.user.full_name)
  }, [applyAuth])

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      const res = await apiRequest<AuthResponse>("/workspaces/switch", {
        method: "POST",
        body: JSON.stringify({ workspace_id: workspaceId }),
      })
      applyAuth(res)
    },
    [applyAuth],
  )

  const createWorkspace = useCallback(
    async (name: string, icon?: string) => {
      const ws = await apiRequest<WorkspaceSummaryDto>("/workspaces", {
        method: "POST",
        body: JSON.stringify({ name, icon }),
      })
      setSession((prev) => {
        if (!prev) return prev
        const next = { ...prev, workspaces: [...prev.workspaces, ws] }
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
        return next
      })
      return ws
    },
    [],
  )

  const changePassword = useCallback(
    async (payload: { newPassword: string; currentPassword?: string; otpCode?: string }) => {
      const updatedUser = await apiRequest<UserDto>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: payload.currentPassword || undefined,
          otp_code: payload.otpCode || undefined,
          new_password: payload.newPassword,
        }),
      })
      setSession((prev) => {
        if (!prev) return prev
        const next = { ...prev, user: updatedUser }
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
        return next
      })
    },
    [],
  )

  return (
    <AuthContext.Provider
      value={{
        isLoading,
        isAuthenticated: Boolean(session && getAuthToken()),
        user: session?.user ?? null,
        activeWorkspace: session?.activeWorkspace ?? null,
        workspaces: session?.workspaces ?? [],
        login,
        register,
        completeSetup,
        startSandbox,
        switchWorkspace,
        createWorkspace,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return ctx
}
