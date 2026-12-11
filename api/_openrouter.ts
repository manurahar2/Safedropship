/**
 * Small OpenRouter client for the serverless routes.
 *
 * OpenRouter speaks the OpenAI chat-completions shape, so one POST is enough.
 * The key is read from `OPENROUTER_API_KEY` on the server only: it is never sent
 * to the browser and never logged. Answers are forced to JSON so a listing field
 * can be filled without guessing at prose.
 */

import { fetchWithTimeout } from './_http.js'

export const openRouterKey = () => (process.env.OPENROUTER_API_KEY ?? '').trim().replace(/^['"`]|['"`]$/g, '').trim()

/** The model that answers. Any OpenRouter model id works; this one is cheap and fast. */
export const openRouterModel = () => (process.env.OPENROUTER_MODEL ?? '').trim() || 'openai/gpt-4o-mini'

export const openRouterReady = () => Boolean(openRouterKey())

type AskInput = {
  system: string
  user: string
  maxTokens?: number
  /** Some models answer better with a JSON schema hint; OpenRouter passes it through. */
  json?: boolean
}

export type AskResult<T> = { ok: true; data: T; model: string } | { ok: false; error: string }

/** Reads the first JSON object in a reply, in case the model wrapped it in text or fences. */
function firstJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return null
  }
}

export async function askJson<T>(input: AskInput): Promise<AskResult<T>> {
  const key = openRouterKey()
  if (!key) return { ok: false, error: 'OPENROUTER_API_KEY is not set on this deployment.' }
  const model = openRouterModel()
  try {
    const response = await fetchWithTimeout(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://www.safedropship.com',
          'X-Title': 'SafeDropship',
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: input.maxTokens ?? 1200,
          ...(input.json === false ? {} : { response_format: { type: 'json_object' } }),
          messages: [
            { role: 'system', content: input.system },
            { role: 'user', content: input.user },
          ],
        }),
      },
      25000,
    )
    const payload = (await response.json().catch(() => null)) as
      | { choices?: { message?: { content?: string } }[]; error?: { message?: string; code?: number } }
      | null
    if (!response.ok) {
      const reason = payload?.error?.message ?? `OpenRouter answered ${response.status}.`
      return { ok: false, error: reason.replace(/[^A-Za-z0-9 _.,:'()/-]/g, '').slice(0, 160) }
    }
    const text = payload?.choices?.[0]?.message?.content ?? ''
    const parsed = firstJson(text)
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'OpenRouter did not answer with JSON.' }
    return { ok: true, data: parsed as T, model }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 160) : 'OpenRouter did not answer.' }
  }
}
