import React, { createContext, useCallback, useContext, useEffect, useState } from "react"
import { apiRequest } from "@/lib/api"
import type { InstanceBranding } from "@/lib/types"
import { applyColorTheme } from "@/lib/theme"

const DEFAULT_BRANDING: InstanceBranding = {
  app_name: (import.meta.env.VITE_APP_NAME as string | undefined)?.trim() || "Ethereal Workspace",
  tagline:
    (import.meta.env.VITE_APP_TAGLINE as string | undefined)?.trim() ||
    "Projects, Kanban boards, and nested team documentation in one place.",
  login_logo_url: (import.meta.env.VITE_APP_LOGO_URL as string | undefined)?.trim() || null,
  console_logo_url: (import.meta.env.VITE_APP_LOGO_URL as string | undefined)?.trim() || null,
  default_theme: (import.meta.env.VITE_DEFAULT_THEME as string | undefined)?.trim() || "claude",
  sandbox_enabled: (import.meta.env.VITE_ENABLE_SANDBOX_MODE as string | undefined) !== "false",
  setup_completed: true,
  updated_at: new Date().toISOString(),
}

interface BrandingContextValue {
  branding: InstanceBranding
  isLoading: boolean
  refreshBranding: () => Promise<void>
  updateBranding: (patch: {
    app_name?: string
    tagline?: string
    login_logo_url?: string
    console_logo_url?: string
    default_theme?: string
    sandbox_enabled?: boolean
  }) => Promise<InstanceBranding>
}

const BrandingContext = createContext<BrandingContextValue | null>(null)

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<InstanceBranding>(DEFAULT_BRANDING)
  const [isLoading, setIsLoading] = useState(true)

  const refreshBranding = useCallback(async () => {
    try {
      const data = await apiRequest<InstanceBranding>("/branding")
      setBranding(data)
      if (!localStorage.getItem("ethereal.color.theme") && data.default_theme) {
        applyColorTheme(data.default_theme)
      }
    } catch {
      // Keep env fallback if API is offline
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshBranding()
  }, [refreshBranding])

  useEffect(() => {
    document.title = branding.app_name || "Ethereal Workspace"
  }, [branding.app_name])

  const updateBranding = useCallback(
    async (patch: {
      app_name?: string
      tagline?: string
      login_logo_url?: string
      console_logo_url?: string
      default_theme?: string
      sandbox_enabled?: boolean
    }) => {
      const updated = await apiRequest<InstanceBranding>("/branding/settings", {
        method: "PATCH",
        body: JSON.stringify(patch),
      })
      setBranding(updated)
      return updated
    },
    [],
  )

  return (
    <BrandingContext.Provider value={{ branding, isLoading, refreshBranding, updateBranding }}>
      {children}
    </BrandingContext.Provider>
  )
}

export function useBranding() {
  const ctx = useContext(BrandingContext)
  if (!ctx) {
    throw new Error("useBranding must be used inside BrandingProvider")
  }
  return ctx
}
