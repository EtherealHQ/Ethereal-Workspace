import React, { createContext, useCallback, useContext, useState } from "react"
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react"

export type ToastVariant = "success" | "error" | "info"

interface ToastItem {
  id: number
  title: string
  description?: string
  variant: ToastVariant
}

interface ToastContextValue {
  toast: (opts: { title: string; description?: string; variant?: ToastVariant }) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    ({
      title,
      description,
      variant = "info",
    }: {
      title: string
      description?: string
      variant?: ToastVariant
    }) => {
      const id = Date.now() + Math.floor(Math.random() * 1000)
      setItems((prev) => [...prev.slice(-3), { id, title, description, variant }])
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id))
      }, 3800)
    },
    [],
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {items.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 lg:bottom-5"
        >
          {items.map((item) => (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-card p-3.5 text-card-foreground shadow-xl ring-1 ring-border ${
                item.variant === "error"
                  ? "border-destructive/40"
                  : item.variant === "success"
                    ? "border-emerald-500/40"
                    : "border-border"
              }`}
            >
              {item.variant === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
              ) : item.variant === "error" ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider")
  }
  return ctx
}
