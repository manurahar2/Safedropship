import { useEffect, useState } from 'react'

/**
 * The luxury palette engine.
 *
 * Every palette is applied to the document root as CSS custom properties, so the
 * whole premium shell — header, sidebar, buttons, links, cards, glows — morphs in
 * one transition instead of restyling components one by one.
 */
export type Palette = {
  id: string
  name: string
  short: string
  primary: string
  secondary: string
  accent: string
  bg: string
  card: string
  ink: string
  muted: string
  line: string
  glow: string
}

export const PALETTES: Palette[] = [
  { id: 'royal-navy', name: 'Royal Navy & Deep Maroon', short: 'Royal Navy', primary: '#0B1D3A', secondary: '#7A162E', accent: '#D4AF37', bg: '#F3F5FA', card: '#FFFFFF', ink: '#101B33', muted: '#5C6780', line: '#DFE4EE', glow: 'rgba(122,22,46,0.32)' },
  { id: 'emerald-gold', name: 'Emerald Forest & Burnished Gold', short: 'Emerald Gold', primary: '#093B2C', secondary: '#146C43', accent: '#D4AF37', bg: '#F2F7F3', card: '#FFFFFF', ink: '#0D241B', muted: '#51685C', line: '#DBE7DF', glow: 'rgba(20,108,67,0.30)' },
  { id: 'midnight-crimson', name: 'Midnight Indigo & Electric Crimson', short: 'Midnight Crimson', primary: '#161A4F', secondary: '#C81D45', accent: '#8B7CFF', bg: '#F4F4FB', card: '#FFFFFF', ink: '#141433', muted: '#5D5F7E', line: '#E0E0F0', glow: 'rgba(200,29,69,0.30)' },
  { id: 'obsidian-copper', name: 'Obsidian Black & Copper Rose', short: 'Obsidian Copper', primary: '#131313', secondary: '#9C5A4A', accent: '#E0A080', bg: '#F6F3F1', card: '#FFFFFF', ink: '#1B1715', muted: '#6E615B', line: '#E8E0DB', glow: 'rgba(156,90,74,0.32)' },
  { id: 'plum-teal', name: 'Deep Plum Purple & Cyber Teal', short: 'Plum Teal', primary: '#2A0A3D', secondary: '#5B1E7A', accent: '#00D1C1', bg: '#F5F2F9', card: '#FFFFFF', ink: '#241032', muted: '#655872', line: '#E5DCEE', glow: 'rgba(0,209,193,0.28)' },
  { id: 'sapphire-amber', name: 'Sapphire Blue & Sunset Amber', short: 'Sapphire Amber', primary: '#0A2A66', secondary: '#C2410C', accent: '#F59E0B', bg: '#F4F6FB', card: '#FFFFFF', ink: '#101E3A', muted: '#5A6780', line: '#DDE3EF', glow: 'rgba(194,65,12,0.30)' },
  { id: 'slate-coral', name: 'Dark Slate Charcoal & Neon Coral', short: 'Slate Coral', primary: '#1F2933', secondary: '#E1484E', accent: '#FFB400', bg: '#F5F5F4', card: '#FFFFFF', ink: '#1C232A', muted: '#616B74', line: '#E2E4E6', glow: 'rgba(225,72,78,0.30)' },
  { id: 'petrol-champagne', name: 'Ocean Petrol & Champagne Gold', short: 'Petrol Champagne', primary: '#063A44', secondary: '#0B5D6B', accent: '#E6C88A', bg: '#F1F7F7', card: '#FFFFFF', ink: '#0A2830', muted: '#4F6870', line: '#D9E7E8', glow: 'rgba(11,93,107,0.30)' },
  { id: 'burgundy-cyan', name: 'Burgundy Wine & Arctic Cyan', short: 'Burgundy Cyan', primary: '#3B0A1E', secondary: '#7A1B36', accent: '#4DD0E1', bg: '#F7F2F4', card: '#FFFFFF', ink: '#2A0E1A', muted: '#6B5560', line: '#EADCE2', glow: 'rgba(77,208,225,0.26)' },
  { id: 'violet-magenta', name: 'Velvet Violet & Ruby Magenta', short: 'Velvet Magenta', primary: '#2B0B3A', secondary: '#9D174D', accent: '#EC4899', bg: '#F8F2F7', card: '#FFFFFF', ink: '#27102F', muted: '#6B546F', line: '#EBDCEC', glow: 'rgba(157,23,77,0.30)' },
]

const INDEX_KEY = 'safedropship.theme.index'
const AUTO_KEY = 'safedropship.theme.auto'

export function applyPalette(palette: Palette) {
  const root = document.documentElement
  const vars: Record<string, string> = {
    '--sd-p': palette.primary,
    '--sd-s': palette.secondary,
    '--sd-a': palette.accent,
    '--sd-bg': palette.bg,
    '--sd-card': palette.card,
    '--sd-ink': palette.ink,
    '--sd-muted': palette.muted,
    '--sd-line': palette.line,
    '--sd-glow': palette.glow,
  }
  Object.entries(vars).forEach(([key, value]) => root.style.setProperty(key, value))
}

function readIndex(): number {
  if (typeof window === 'undefined') return 0
  const raw = Number(window.localStorage.getItem(INDEX_KEY))
  return Number.isInteger(raw) && raw >= 0 && raw < PALETTES.length ? raw : 0
}

function readAuto(): boolean {
  if (typeof window === 'undefined') return true
  return window.localStorage.getItem(AUTO_KEY) !== 'false'
}

/** Palette state + the global click-to-morph listener. */
export function useThemeEngine() {
  const [index, setIndex] = useState(readIndex)
  const [auto, setAuto] = useState(readAuto)

  useEffect(() => {
    applyPalette(PALETTES[index])
    try { window.localStorage.setItem(INDEX_KEY, String(index)) } catch { /* storage disabled */ }
  }, [index])

  useEffect(() => {
    try { window.localStorage.setItem(AUTO_KEY, String(auto)) } catch { /* storage disabled */ }
  }, [auto])

  useEffect(() => {
    if (!auto) return
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target || target.closest('[data-theme-lock]')) return
      if (!target.closest('button, a, [role="button"], input, select, textarea, label, summary, [data-theme-click]')) return
      setIndex(current => (current + 1) % PALETTES.length)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [auto])

  return {
    palette: PALETTES[index],
    index,
    auto,
    setAuto,
    cycle: () => setIndex(current => (current + 1) % PALETTES.length),
    choose: (next: number) => setIndex(Math.max(0, Math.min(PALETTES.length - 1, next))),
  }
}
