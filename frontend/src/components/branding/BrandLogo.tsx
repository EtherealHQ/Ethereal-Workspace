import { useEffect, useState } from "react"
import { Layers } from "lucide-react"
import { useBranding } from "@/context/BrandingContext"

interface BrandLogoProps {
  variant: "login" | "console"
  size?: "sm" | "md" | "lg"
  overrideUrl?: string | null
  overrideName?: string
}

export function BrandLogo({ variant, size = "md", overrideUrl, overrideName }: BrandLogoProps) {
  const { branding } = useBranding()
  const [imgFailed, setImgFailed] = useState(false)

  const name = overrideName?.trim() || branding.app_name || "Ethereal Workspace"
  const logoUrl =
    overrideUrl !== undefined
      ? overrideUrl
      : variant === "login"
        ? branding.login_logo_url || branding.console_logo_url
        : branding.console_logo_url || branding.login_logo_url

  useEffect(() => {
    setImgFailed(false)
  }, [logoUrl])

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  if (variant === "login") {
    if (logoUrl && !imgFailed) {
      return (
        <div className="mx-auto flex h-16 w-auto max-w-[200px] items-center justify-center rounded-2xl border border-border bg-background/60 px-4 py-2">
          <img
            src={logoUrl}
            alt={`${name} logo`}
            onError={() => setImgFailed(true)}
            className="max-h-12 w-auto object-contain"
          />
        </div>
      )
    }

    return (
      <div className="mx-auto flex flex-col items-center gap-2">
        <div
          aria-label={`${name} logo placeholder`}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-primary/50 bg-primary/10 text-primary shadow-xs"
        >
          <span className="text-lg font-bold tracking-tight">{initials || "EW"}</span>
        </div>
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {name}
        </span>
      </div>
    )
  }

  const boxSize =
    size === "lg" ? "h-9 w-9" : size === "sm" ? "h-6 w-6" : "h-7 w-7"
  const iconSize = size === "lg" ? "h-4 w-4" : size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"

  if (logoUrl && !imgFailed) {
    return (
      <span
        className={`flex ${boxSize} shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card p-0.5`}
      >
        <img
          src={logoUrl}
          alt={`${name} console logo`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </span>
    )
  }

  return (
    <span
      className={`flex ${boxSize} shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground`}
    >
      {initials && name !== "Ethereal Workspace" ? (
        <span className="text-[11px] font-bold leading-none">{initials}</span>
      ) : (
        <Layers className={iconSize} aria-hidden="true" />
      )}
    </span>
  )
}
