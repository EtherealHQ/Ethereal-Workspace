import { useEffect, useMemo, useState } from "react"
import { Check, Palette, Search } from "lucide-react"
import {
  applyColorTheme,
  getSavedColorTheme,
  getSavedDarkMode,
  loadThemesManifest,
  type ThemeManifestItem,
} from "@/lib/theme"

export function ThemePickerPopover() {
  const [open, setOpen] = useState(false)
  const [themes, setThemes] = useState<ThemeManifestItem[]>([])
  const [query, setQuery] = useState("")
  const [activeTheme, setActiveTheme] = useState<string>(() => getSavedColorTheme())
  const [isDark, setIsDark] = useState<boolean>(() => getSavedDarkMode())

  useEffect(() => {
    loadThemesManifest().then(setThemes)

    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ colorTheme: string; dark: boolean }>).detail
      if (detail) {
        setActiveTheme(detail.colorTheme)
        setIsDark(detail.dark)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("ethereal-theme-change", onThemeChange)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("ethereal-theme-change", onThemeChange)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return themes.slice(0, 40)
    return themes
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q) ||
          t.author.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      .slice(0, 60)
  }, [themes, query])

  const activeName =
    themes.find((t) => t.fileName === activeTheme)?.name ||
    (activeTheme === "default" ? "Ethereal Default" : activeTheme.replace(/\.css$/, ""))

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Browse Ethereal UI themes"
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-card-foreground hover:bg-muted"
      >
        <Palette className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        <span className="hidden max-w-32 truncate sm:inline">{activeName}</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl">
            <div className="border-b border-border p-2.5">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${themes.length || 872} Ethereal themes (e.g. Claude)...`}
                  aria-label="Search Ethereal UI themes"
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No themes matching "{query}".
                </p>
              ) : (
                filtered.map((theme) => {
                  const pal = isDark ? theme.previewColors.dark : theme.previewColors.light
                  const selected = activeTheme === theme.fileName
                  return (
                    <button
                      key={theme.fileName}
                      type="button"
                      onClick={() => {
                        applyColorTheme(theme.fileName)
                        setActiveTheme(theme.fileName)
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        selected ? "bg-muted font-medium" : "hover:bg-muted/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-popover-foreground">{theme.name}</p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          by {theme.author}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
                          <span
                            className="h-3 w-3 rounded-xs"
                            style={{ backgroundColor: pal.background }}
                            aria-hidden="true"
                          />
                          <span
                            className="h-3 w-3 rounded-xs"
                            style={{ backgroundColor: pal.primary }}
                            aria-hidden="true"
                          />
                          <span
                            className="h-3 w-3 rounded-xs"
                            style={{ backgroundColor: pal.secondary }}
                            aria-hidden="true"
                          />
                          <span
                            className="h-3 w-3 rounded-xs"
                            style={{ backgroundColor: pal.accent }}
                            aria-hidden="true"
                          />
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div className="border-t border-border bg-muted/40 px-3 py-1.5 text-[10px] text-muted-foreground">
              Showing {filtered.length} of {themes.length} official Ethereal UI OKLCH themes
            </div>
          </div>
        </>
      )}
    </div>
  )
}
