import { useEffect, useRef, useState } from 'react'
import { useLiteMode } from '../premium/network'

/**
 * Full-screen live backdrop for the login/landing page and the dashboard.
 *
 * Two royalty-free Pexels clips of young founders working on laptops in a modern
 * cafe; the second is only used if the first cannot be fetched. The clip is never
 * part of the critical path: lite mode (Save-Data, 2G/3G, reduced data) and
 * `prefers-reduced-motion` skip it entirely, and everywhere else it starts a
 * moment after the page has painted, so it cannot hold up a search or a route.
 * A warm gradient sits underneath, so the page never flashes blank.
 */
const SOURCES = [
  'https://videos.pexels.com/video-files/6828729/6828729-hd_1280_720_25fps.mp4',
  'https://videos.pexels.com/video-files/5387351/5387351-hd_1280_720_30fps.mp4',
]

/** Let the page, its fonts and any first search start before the video does. */
const START_AFTER = 1200

export default function BackdropVideo({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const video = useRef<HTMLVideoElement | null>(null)
  const lite = useLiteMode()
  const [started, setStarted] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (lite) return
    let reduced = false
    try {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      /* older browser: treat as motion-friendly */
    }
    if (reduced) return
    const timer = window.setTimeout(() => setStarted(true), START_AFTER)
    return () => window.clearTimeout(timer)
  }, [lite])

  const show = started && !lite && !failed

  useEffect(() => {
    const element = video.current
    if (!element || !show) return
    /* A blocked autoplay is not a failure: the first frame still shows, and the
       clip starts on the first tap or key press instead of disappearing. */
    const attempt = () => { void element.play().catch(() => { /* stays on its first frame */ }) }
    attempt()
    window.addEventListener('pointerdown', attempt, { once: true })
    window.addEventListener('keydown', attempt, { once: true })
    return () => {
      window.removeEventListener('pointerdown', attempt)
      window.removeEventListener('keydown', attempt)
    }
  }, [show])

  return (
    <div className={`sd-backdrop sd-backdrop-${tone}`} aria-hidden="true">
      {show && (
        <video
          ref={video}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          controls={false}
          disablePictureInPicture
          tabIndex={-1}
          onError={() => setFailed(true)}
        >
          {SOURCES.map(source => <source key={source} src={source} type="video/mp4" />)}
        </video>
      )}
      <div className="sd-backdrop-glass" />
    </div>
  )
}
