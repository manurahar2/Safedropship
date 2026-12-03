import type { DisputeTicket } from '../components/DisputeCenter'
import { getAccessToken } from './authService'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function isSupabaseConfigured() {
  return Boolean(supabaseUrl && supabaseAnonKey)
}

async function headers() {
  const token = await getAccessToken()
  return {
    apikey: supabaseAnonKey!,
    Authorization: `Bearer ${token ?? supabaseAnonKey!}`,
    'Content-Type': 'application/json',
  }
}

export async function fetchDisputeTickets(): Promise<DisputeTicket[] | null> {
  if (!isSupabaseConfigured()) return null
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/dispute_tickets?select=*`, { headers: await headers() })
    if (!res.ok) return null
    const data = await res.json()
    return Array.isArray(data) ? data : null
  } catch {
    return null
  }
}

export async function insertDisputeTicket(ticket: DisputeTicket): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/dispute_tickets`, {
      method: 'POST',
      headers: { ...(await headers()), Prefer: 'return=minimal' },
      body: JSON.stringify(ticket),
    })
    return res.ok
  } catch {
    return false
  }
}
