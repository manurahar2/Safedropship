import { currentAuthUser } from './authService'

/**
 * Every /api call carries the signed-in user's Firebase ID token in the
 * Authorization header. The server verifies the signature before doing anything,
 * so no endpoint can be driven by an anonymous caller or a client-side role flag.
 */

export async function idToken(forceRefresh = false): Promise<string | null> {
  const user = currentAuthUser()
  if (!user) return null
  try {
    return await user.getIdToken(forceRefresh)
  } catch {
    return null
  }
}

export async function authHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const token = await idToken()
  return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

/** Authenticated fetch. `forceToken` retries once with a refreshed token on 401. */
export async function apiFetch(
  input: string,
  init: RequestInit = {},
  forceToken = false,
): Promise<Response> {
  const headers = await authHeaders({
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  })
  const response = await fetch(input, { ...init, headers })
  if (response.status === 401 && !forceToken) {
    const refreshed = await idToken(true)
    if (refreshed) {
      return fetch(input, { ...init, headers: { ...headers, Authorization: `Bearer ${refreshed}` } })
    }
  }
  return response
}

export type ApiError = { status: number; message: string }

export async function readApiError(response: Response): Promise<ApiError> {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null
  return {
    status: response.status,
    message: payload?.error || `Request failed (${response.status}).`,
  }
}
