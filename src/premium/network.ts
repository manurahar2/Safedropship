import { useEffect, useSyncExternalStore } from 'react'

/**
 * One answer for "can this connection afford photos, video and animation?".
 *
 * Lite mode turns on when the seller asks for it, or — while it is left on
 * "auto" — when the browser reports Save-Data, a 2G/3G link, a slow downlink
 * estimate, or `prefers-reduced-data`. The shell reads this single value, so the
 * video, the frosted blur, the transitions and the full-size thumbnails all stand
 * down together instead of each deciding for itself. The manual switch exists
 * because a connection estimate is only a guess: someone on a metered plan but a
 * fast link wants the thumbnails, and someone who sees a wrong "4g" wants them off.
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

/** 'auto' follows the connection; 'on' and 'off' are the seller's own answer. */
export type DataSaverPref = 'auto' | 'on' | 'off'

const PREF_KEY = 'safedropship.dataSaver'
/* Used only when localStorage refuses to write, so the switch still works. */
let memoryPref: DataSaverPref | null = null

function readPref(): DataSaverPref {
  if (memoryPref) return memoryPref
  if (typeof window === 'undefined') return 'auto'
  try {
    const raw = window.localStorage.getItem(PREF_KEY)
    return raw === 'on' || raw === 'off' ? raw : 'auto'
  } catch {
    return 'auto'
  }
}

/** Stores the seller's choice and re-renders everything that reads the mode. */
export function setDataSaverPref(pref: DataSaverPref) {
  memoryPref = pref === 'auto' ? null : pref
  if (typeof window !== 'undefined') {
    try {
      if (pref === 'auto') window.localStorage.removeItem(PREF_KEY)
      else window.localStorage.setItem(PREF_KEY, pref)
    } catch {
      /* storage disabled: the choice still holds for this page */
    }
  }
  notify()
}

/** The raw preference, so a control can say whether it is following the link. */
export function useDataSaverPref(): DataSaverPref {
  return useSyncExternalStore(subscribe, readPref, () => 'auto')
}

export function isLiteMode(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false
  /* The seller's own answer wins over the connection estimate, in both
     directions: forced on for a metered plan, forced off when the estimate is
     wrong and the video and big thumbnails are wanted anyway. */
  const pref = readPref()
  if (pref === 'on') return true
  if (pref === 'off') return false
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
  /* Another tab flipping the switch updates this one too. */
  window.addEventListener('storage', notify)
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
