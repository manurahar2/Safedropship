import { useEffect, useSyncExternalStore } from 'react'

/**
 * One answer for "can this connection afford photos, video and animation?".
 *
 * Lite mode turns on when the browser reports Save-Data, a 2G/3G link, a slow
 * downlink estimate, or `prefers-reduced-data`. The shell reads this single value,
 * so the video, the frosted blur, the transitions and the full-size thumbnails all
 * stand down together instead of each deciding for itself.
 */
type ConnectionLike = {
  effectiveType?: string
  saveData?: boolean
  downlink?: number
  addEventListener?: (type: 'change', listener: () => void) => void
  removeEventListener?: (type: 'change', listener: () => void) => void
}

const connection = (): ConnectionLike | undefined =>
  (navigator as unknown as { connection?: ConnectionLike }).connection

const SLOW_TYPES = new Set(['slow-2g', '2g', '3g'])

export function isLiteMode(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false
  try {
    if (window.matchMedia('(prefers-reduced-data: reduce)').matches) return true
  } catch {
    /* the media query is not supported here */
  }
  const link = connection()
  if (!link) return false
  if (link.saveData) return true
  if (link.effectiveType && SLOW_TYPES.has(link.effectiveType)) return true
  /* A sub-1.5 Mbps estimate is a weak link even when it reports "4g". */
  if (typeof link.downlink === 'number' && link.downlink > 0 && link.downlink < 1.5) return true
  return false
}

const listeners = new Set<() => void>()
let wired = false

function notify() {
  listeners.forEach(listener => listener())
}

/** One set of native listeners, shared by every component that asks. */
function wire() {
  if (wired || typeof window === 'undefined') return
  wired = true
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  connection()?.addEventListener?.('change', notify)
}

function subscribe(listener: () => void) {
  wire()
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Re-renders when the connection quality changes; false before hydration. */
export function useLiteMode(): boolean {
  return useSyncExternalStore(subscribe, isLiteMode, () => false)
}

/** Applies the mode to <html>, so CSS can drop the video, blur and transitions. */
export function applyLiteAttribute(lite: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.sdLite = lite ? 'true' : 'false'
}

/** Reads the mode, keeps `<html data-sd-lite>` in step, and returns it. */
export function useLiteAttribute(): boolean {
  const lite = useLiteMode()
  useEffect(() => { applyLiteAttribute(lite) }, [lite])
  return lite
}
