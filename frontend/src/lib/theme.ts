export type ThemeMode = "dark" | "light"
export type ColorPreset = "default" | "indigo" | "emerald" | "amber" | "rose"

const MODE_KEY = "ethereal.theme.mode"
const PRESET_KEY = "ethereal.theme.preset"

export const COLOR_PRESETS: Array<{ id: ColorPreset; label: string; swatchClass: string }> = [
  { id: "default", label: "Zinc Neutral", swatchClass: "bg-foreground" },
  { id: "indigo", label: "Indigo Telemetry", swatchClass: "bg-[oklch(0.673_0.182_276.935)]" },
  { id: "emerald", label: "Emerald Ops", swatchClass: "bg-[oklch(0.696_0.17_162.48)]" },
  { id: "amber", label: "Amber Signal", swatchClass: "bg-[oklch(0.769_0.188_70.08)]" },
  { id: "rose", label: "Rose Alert", swatchClass: "bg-[oklch(0.645_0.246_16.439)]" },
]

export function getStoredThemeMode(): ThemeMode {
  const saved = localStorage.getItem(MODE_KEY)
  return saved === "light" ? "light" : "dark"
}

export function getStoredColorPreset(): ColorPreset {
  const saved = localStorage.getItem(PRESET_KEY) as ColorPreset | null
  if (saved && COLOR_PRESETS.some((p) => p.id === saved)) {
    return saved
  }
  return "indigo"
}

export function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement
  if (mode === "dark") {
    root.classList.add("dark")
  } else {
    root.classList.remove("dark")
  }
  localStorage.setItem(MODE_KEY, mode)
}

export function applyColorPreset(preset: ColorPreset) {
  const root = document.documentElement
  if (preset === "default") {
    root.removeAttribute("data-color-theme")
  } else {
    root.setAttribute("data-color-theme", preset)
  }
  localStorage.setItem(PRESET_KEY, preset)
}

export function initTheme() {
  applyThemeMode(getStoredThemeMode())
  applyColorPreset(getStoredColorPreset())
}
