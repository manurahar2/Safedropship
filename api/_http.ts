/**
 * Minimal request/response helpers shared by the serverless functions.
 *
 * The files in `api/` are compiled by Vercel's Node runtime, not by the Vite
 * build, so they are kept dependency-free and only use `node:` built-ins.
 */

export type ApiRequest = {
  method?: string
  query?: Record<string, string | string[] | undefined>
  body?: unknown
  headers: Record<string, string | string[] | undefined>
}

export type ApiResponse = {
  status: (code: number) => ApiResponse
  setHeader: (name: string, value: string) => void
  json: (body: unknown) => void
  end: (body?: string) => void
}

export function send(res: ApiResponse, code: number, body: unknown) {
  res.status(code)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.json(body)
}

export function readBody<T>(req: ApiRequest): T | null {
  if (!req.body) return null
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T
    } catch {
      return null
    }
  }
  if (typeof req.body === 'object') return req.body as T
  return null
}

/** Rejects anything that is not a plain http(s) URL, so the fetcher cannot be used as an SSRF proxy. */
export function parseHttpUrl(raw: string | undefined | null): URL | null {
  if (!raw) return null
  try {
    const url = new URL(String(raw).trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url
  } catch {
    return null
  }
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 9000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}
