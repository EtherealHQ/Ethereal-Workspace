import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { initTheme } from "@/lib/theme"
import { App } from "@/App"
import "@/styles/globals.css"

initTheme()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
