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
  default_theme:
    (import.meta.env.VITE_DEFAULT_THEME as string | undefined)?.trim() || "claude-plus.css",
  sandbox_enabled: (import.meta.env.VITE_ENABLE_SANDBOX_MODE as string | undefined) !== "false",
  mcp_enabled: false,
  setup_completed: true,
  updated_at: new Date().toISOString(),
}

function updateDocumentFavicon(url: string | null | undefined) {
  if (typeof document === "undefined" || !url) return
  const rels = ["icon", "shortcut icon", "apple-touch-icon"]
  for (const rel of rels) {
    let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null
    if (!link) {
      link = document.createElement("link")
      link.rel = rel
      document.head.appendChild(link)
    }
    link.href = url
  }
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
    mcp_enabled?: boolean
  }) => Promise<InstanceBranding>
}

const BrandingContext = createContext<BrandingContextValue | null>(null)

const BRANDING_CACHE_KEY = "ethereal.branding.cache.v1"

function loadCachedBranding(): InstanceBranding {
  try {
    const raw = localStorage.getItem(BRANDING_CACHE_KEY)
    if (raw) return JSON.parse(raw) as InstanceBranding
  } catch {
    // ignore
  }
  return DEFAULT_BRANDING
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<InstanceBranding>(() => loadCachedBranding())
  const [isLoading, setIsLoading] = useState(true)

  const refreshBranding = useCallback(async () => {
    try {
      const data = await apiRequest<InstanceBranding>("/branding")
      setBranding(data)
      try {
        localStorage.setItem(BRANDING_CACHE_KEY, JSON.stringify(data))
      } catch {
        // ignore quota errors
      }
      const savedTheme = localStorage.getItem("ethereal-color-theme")
      if (!savedTheme || savedTheme === "claude") {
        applyColorTheme(data.default_theme || "claude-plus.css")
      }
    } catch {
      // Keep cached/env fallback if API is offline
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshBranding()
  }, [refreshBranding])

  useEffect(() => {
    document.title = branding.app_name || "Ethereal Workspace"
    const faviconUrl = branding.console_logo_url || branding.login_logo_url
    if (faviconUrl) {
      updateDocumentFavicon(faviconUrl)
    }
  }, [branding.app_name, branding.console_logo_url, branding.login_logo_url])

  const updateBranding = useCallback(
    async (patch: {
      app_name?: string
      tagline?: string
      login_logo_url?: string
      console_logo_url?: string
      default_theme?: string
      sandbox_enabled?: boolean
      mcp_enabled?: boolean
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
