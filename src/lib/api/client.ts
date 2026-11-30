// API client. In "live" mode every service call goes to the FastAPI backend
// (NEXT_PUBLIC_API_URL, /api/v1) with the Supabase access token. In "mock"
// mode the same functions run against the in-browser sample database.

export const DATA_MODE = (process.env.NEXT_PUBLIC_DATA_MODE ?? 'mock') as 'mock' | 'live'
export const isLive = DATA_MODE === 'live'
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1'

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code?: string,
  ) {
    super(message)
  }
}

async function accessToken(): Promise<string | null> {
  try {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) return null
    const { data } = await sb.auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}

export async function apiFetch<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const token = await accessToken()
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.json !== undefined) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  })
  if (!res.ok) {
    let message = 'Something went wrong. Please try again.'
    let code: string | undefined
    try {
      const body = await res.json()
      message = body.detail ?? body.message ?? message
      code = body.code
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(typeof message === 'string' ? message : 'Request failed', res.status, code)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

/** Small artificial latency in mock mode so loading states are exercised, but kept snappy. */
export function mockDelay(ms = 120) {
  return new Promise(r => setTimeout(r, ms + Math.random() * 60))
}
