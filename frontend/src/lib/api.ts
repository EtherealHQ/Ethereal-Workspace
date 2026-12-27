const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "/api/v1"

const TOKEN_KEY = "ethereal.auth.token"

export function getAuthToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setAuthToken(token: string | null) {
  // Always clear any legacy localStorage token so closing Chrome logs out cleanly.
  localStorage.removeItem(TOKEN_KEY)
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token)
  } else {
    sessionStorage.removeItem(TOKEN_KEY)
  }
}

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface ApiEnvelope<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getAuthToken()
  const headers = new Headers(options.headers)
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json")
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...options,
    headers,
  })

  const text = await response.text()
  let parsed: ApiEnvelope<T> | null = null
  if (text) {
    try {
      parsed = JSON.parse(text) as ApiEnvelope<T>
    } catch {
      throw new ApiError(response.status, "INVALID_RESPONSE", "Unexpected server response")
    }
  }

  if (!response.ok || !parsed?.success) {
    throw new ApiError(
      response.status,
      parsed?.code || "REQUEST_FAILED",
      parsed?.message || `Request failed with status ${response.status}`,
    )
  }

  return parsed.data as T
}
