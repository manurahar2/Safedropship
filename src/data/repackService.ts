import { getValidSession, supabasePublishableKey, supabaseUrl } from './authService'
import type { Order, ShippingAddress } from './apiService'

export type RepackWarehouse = {
  id: string
  /** Warehouse / hub display name, e.g. SafeDropship US Repack Hub */
  name: string
  /** Short market code shown on labels: US, UK, EU… */
  hub: string
  line1: string
  line2?: string
  city: string
  state?: string
  postal: string
  country: string
  contact: string
  phone?: string
}

export type RepackRouting = {
  enabled: boolean
  activeWarehouseId: string | null
  warehouses: RepackWarehouse[]
  /** Store branding printed on the secondary blind label. */
  storeBrand: string
}

export type RepackLabel = {
  orderId: string
  routeId: string
  barcode: string
  brand: string
  store: string
  warehouse: RepackWarehouse
  shipTo: ShippingAddress
  weight: string
  inboundAddress: string[]
  outboundAddress: string[]
  generatedAt: string
}

const METADATA_KEY = 'repack_routing'
const localKey = (userId?: string) => (userId ? `safedropship.repack.${userId}` : 'safedropship.repack.local')

export const REPACK_PRESETS: RepackWarehouse[] = [
  {
    id: 'hub-us-de',
    name: 'SafeDropship US Repack Hub',
    hub: 'US',
    line1: '1201 Hares Corner',
    line2: 'Bay 4 · Receiving Dock B',
    city: 'New Castle',
    state: 'DE',
    postal: '19720',
    country: 'United States',
    contact: 'US Repack Receiving',
    phone: '+1 302 555 0147',
  },
  {
    id: 'hub-uk-mcr',
    name: 'SafeDropship UK Repack Hub',
    hub: 'UK',
    line1: 'Unit 7, Trafford Park Road',
    line2: 'Bay 2',
    city: 'Manchester',
    postal: 'M17 1AB',
    country: 'United Kingdom',
    contact: 'UK Repack Receiving',
    phone: '+44 161 555 0132',
  },
]

export const DEFAULT_REPACK_ROUTING: RepackRouting = {
  enabled: false,
  activeWarehouseId: null,
  warehouses: [],
  storeBrand: 'Your Store',
}

export function blankWarehouse(hub = 'US'): RepackWarehouse {
  return {
    id: `hub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    hub,
    line1: '',
    line2: '',
    city: '',
    state: '',
    postal: '',
    country: hub === 'UK' ? 'United Kingdom' : 'United States',
    contact: '',
    phone: '',
  }
}

function sanitize(value: unknown): RepackRouting {
  const raw = (value ?? {}) as Partial<RepackRouting>
  const warehouses = Array.isArray(raw.warehouses)
    ? raw.warehouses.filter((item): item is RepackWarehouse => Boolean(item && typeof item.id === 'string'))
    : []
  const activeWarehouseId = typeof raw.activeWarehouseId === 'string' ? raw.activeWarehouseId : null
  return {
    enabled: Boolean(raw.enabled),
    activeWarehouseId: warehouses.some(item => item.id === activeWarehouseId) ? activeWarehouseId : warehouses[0]?.id ?? null,
    warehouses,
    storeBrand: typeof raw.storeBrand === 'string' && raw.storeBrand.trim() ? raw.storeBrand : 'Your Store',
  }
}

function readLocal(userId?: string): RepackRouting | null {
  try {
    const local = window.localStorage.getItem(localKey(userId))
    const fallback = local ?? (userId ? window.localStorage.getItem(localKey()) : null)
    return fallback ? sanitize(JSON.parse(fallback)) : null
  } catch {
    return null
  }
}

function writeLocal(routing: RepackRouting, userId?: string) {
  try {
    window.localStorage.setItem(localKey(userId), JSON.stringify(routing))
  } catch {
    /* ignore */
  }
}

function authHeaders(token: string) {
  return {
    apikey: supabasePublishableKey ?? '',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

/** Loads routing settings from Supabase (auth user_metadata) with a browser fallback. */
export async function loadRepackRouting(): Promise<{
  routing: RepackRouting
  source: 'supabase' | 'local' | 'none'
}> {
  const session = await getValidSession()
  if (session && supabaseUrl && supabasePublishableKey) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: authHeaders(session.access_token) })
      if (res.ok) {
        const user = await res.json()
        const stored = user?.user_metadata?.[METADATA_KEY]
        if (stored) {
          const routing = sanitize(stored)
          writeLocal(routing, session.user.id)
          return { routing, source: 'supabase' }
        }
        const local = readLocal(session.user.id)
        if (local) return { routing: local, source: 'local' }
        return { routing: { ...DEFAULT_REPACK_ROUTING, warehouses: REPACK_PRESETS.map(item => ({ ...item })) }, source: 'none' }
      }
    } catch {
      /* fall through to local */
    }
    const local = readLocal(session.user.id)
    return { routing: local ?? { ...DEFAULT_REPACK_ROUTING, warehouses: REPACK_PRESETS.map(item => ({ ...item })) }, source: local ? 'local' : 'none' }
  }

  const local = readLocal()
  return { routing: local ?? { ...DEFAULT_REPACK_ROUTING, warehouses: REPACK_PRESETS.map(item => ({ ...item })) }, source: local ? 'local' : 'none' }
}

/** Saves routing settings to Supabase for signed-in users; always mirrors to this browser. */
export async function saveRepackRouting(routing: RepackRouting): Promise<'supabase' | 'local'> {
  const next = sanitize(routing)
  const session = await getValidSession()
  if (!session) {
    writeLocal(next)
    return 'local'
  }
  writeLocal(next, session.user.id)
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'PUT',
      headers: authHeaders(session.access_token),
      body: JSON.stringify({ data: { [METADATA_KEY]: next } }),
    })
    return res.ok ? 'supabase' : 'local'
  } catch {
    return 'local'
  }
}

export function warehouseAddressLines(warehouse: RepackWarehouse): string[] {
  return [
    warehouse.name,
    warehouse.line1,
    warehouse.line2 ?? '',
    `${warehouse.city}${warehouse.state ? `, ${warehouse.state}` : ''} ${warehouse.postal}`.trim(),
    warehouse.country,
  ].filter(Boolean)
}

export function customerAddressLines(shipTo: ShippingAddress): string[] {
  return [
    shipTo.name,
    shipTo.line1,
    shipTo.line2 ?? '',
    `${shipTo.city}${shipTo.state ? `, ${shipTo.state}` : ''} ${shipTo.postal}`.trim(),
    shipTo.country,
  ].filter(Boolean)
}

function hash(value: string) {
  let h = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

function barcodeFor(orderId: string, warehouseId: string) {
  const digits = hash(`${orderId}:${warehouseId}`).toString().padStart(10, '0').slice(0, 10)
  return `${digits}${(hash(orderId) % 10).toString()}`
}

/**
 * Builds the two-leg route for an order:
 * 1. supplier label is re-pointed to the 3PL repack warehouse,
 * 2. secondary blind repack label carries the real customer address + seller branding.
 */
export function buildRepackRoute(order: Order, warehouse: RepackWarehouse, brand: string): RepackLabel {
  const shipTo: ShippingAddress = order.shipTo ?? {
    name: order.customer,
    line1: `${order.store} · address on file`,
    city: '—',
    postal: '—',
    country: '—',
  }
  const barcode = barcodeFor(order.id, warehouse.id)
  return {
    orderId: order.id,
    routeId: `RP-${order.id.replace(/[^A-Za-z0-9]/g, '')}-${(warehouse.hub || 'HUB').toUpperCase().slice(0, 3)}`,
    barcode,
    brand: brand.trim() || 'Your Store',
    store: order.store,
    warehouse,
    shipTo,
    weight: `${(0.2 + order.qty * 0.18).toFixed(2)} kg`,
    inboundAddress: warehouseAddressLines(warehouse),
    outboundAddress: customerAddressLines(shipTo),
    generatedAt: new Date().toISOString(),
  }
}

const esc = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function barcodeSvg(barcode: string, x: number, y: number, width: number, height: number) {
  const digits = barcode.split('').map(char => Number(char) || 0)
  const bars = digits.map((digit, index) => ({ w: 1 + (digit % 3), g: 1 + ((digit + index) % 2) }))
  const units = bars.reduce((sum, bar) => sum + bar.w + bar.g, 0) || 1
  const unit = width / units
  let cursor = x
  const rects = bars
    .map(bar => {
      const rect = `<rect x="${cursor.toFixed(2)}" y="${y}" width="${(bar.w * unit).toFixed(2)}" height="${height}" fill="#0B132B" />`
      cursor += (bar.w + bar.g) * unit
      return rect
    })
    .join('')
  return rects
}

function textLines(lines: string[], x: number, y: number, size: number, weight = 400, fill = '#0B132B') {
  return lines
    .map((line, index) => `<text x="${x}" y="${y + index * (size + 6)}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(line)}</text>`)
    .join('')
}

/** 4×6 in printable SVG label — neutral branding, no supplier identity. */
export function buildBlindLabelSvg(label: RepackLabel, responsive = false): string {
  const dimensions = responsive ? 'width="100%" height="auto"' : 'width="600" height="900"'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" ${dimensions}>
  <rect width="600" height="900" fill="#FFFFFF" />
  <rect width="600" height="96" fill="#0B132B" />
  <text x="32" y="42" font-family="Arial, Helvetica, sans-serif" font-size="15" letter-spacing="3" fill="#94A3B8">BLIND REPACK · OUTBOUND</text>
  <text x="32" y="76" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF">${esc(label.brand)}</text>
  <text x="568" y="76" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#9F1239">${esc(label.store)}</text>
  <text x="32" y="138" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="#64748B">SHIP TO · CUSTOMER</text>
  ${textLines(label.outboundAddress.slice(0, 1), 32, 176, 24, 700)}
  ${textLines(label.outboundAddress.slice(1), 32, 210, 18)}
  <line x1="32" y1="352" x2="568" y2="352" stroke="#CBD5E1" stroke-width="2" />
  <text x="32" y="388" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="#64748B">RETURN / REPACK ORIGIN</text>
  ${textLines(label.inboundAddress.slice(0, 1), 32, 418, 17, 700)}
  ${textLines(label.inboundAddress.slice(1), 32, 444, 15, 400, '#334155')}
  <line x1="32" y1="536" x2="568" y2="536" stroke="#CBD5E1" stroke-width="2" />
  ${barcodeSvg(label.barcode, 60, 566, 480, 96)}
  <text x="300" y="700" text-anchor="middle" font-family="Courier New, monospace" font-size="22" letter-spacing="4" fill="#0B132B">${esc(label.barcode)}</text>
  <text x="32" y="756" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#0B132B">Order ${esc(label.orderId)} · Route ${esc(label.routeId)}</text>
  <text x="32" y="780" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#0B132B">Weight ${esc(label.weight)} · ${esc(label.warehouse.hub)} hub</text>
  <text x="32" y="826" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#64748B">Repacked at ${esc(label.warehouse.name)}. No supplier invoice, logo or insert included.</text>
  <text x="32" y="848" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#64748B">Generated ${esc(new Date(label.generatedAt).toLocaleString())}</text>
  <rect x="0" y="872" width="600" height="28" fill="#800020" />
  <text x="300" y="891" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="12" letter-spacing="2" fill="#FFFFFF">SAFEDROPSHIP 3PL · BLIND-VERIFIED PARCEL</text>
</svg>`
}

export function downloadBlindLabel(label: RepackLabel) {
  const blob = new Blob([buildBlindLabelSvg(label)], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `blind-label-${label.orderId}-${label.warehouse.hub}.svg`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export function supplierRoutingNote(label: RepackLabel) {
  return [
    `Order ${label.orderId} · ${label.store}`,
    'Ship this order to our 3PL repack warehouse — do not print the buyer address:',
    ...label.inboundAddress,
    `Reference: ${label.routeId}`,
    'No supplier invoice, logo, price sheet or marketing insert inside the parcel.',
  ].join('\n')
}
