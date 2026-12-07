import { useEffect, useRef, useState } from 'react'
import { useLiteMode } from '../premium/network'

/**
 * Full-screen live backdrop, one clip per surface — the login page and the
 * dashboard never share footage, because they are saying two different things.
 *
 *  - `login` (the sign-in page every visitor lands on first): a café table that
 *    cheers with raised glasses the moment good news arrives.
 *  - `dashboard`: two sellers at a café table, one either side of a laptop, who
 *    break into a delighted laugh when the order lands. Espresso menu on the
 *    wall, coffee on the table: unmistakably a café, not an office. It is drawn
 *    in the body pane only, so the header line above it never carries video.
 *
 * Each entry lists a fallback clip, used only when the first cannot be fetched.
 * The clip is never part of the critical path: lite mode (Save-Data, 2G/3G,
 * reduced data) and `prefers-reduced-motion` skip it entirely, and everywhere
 * else it starts a moment after the page has painted, so it cannot hold up a
 * search or a route. A warm gradient sits underneath, so the page never flashes
 * blank.
 */
export type BackdropVariant = 'login' | 'dashboard'

const CLIPS: Record<BackdropVariant, string[]> = {
  login: [
    'https://videos.pexels.com/video-files/8155850/8155850-hd_1920_1080_25fps.mp4',
    'https://videos.pexels.com/video-files/6684099/6684099-hd_1920_1080_25fps.mp4',
  ],
  dashboard: [
    'https://videos.pexels.com/video-files/6828712/6828712-hd_1920_1080_25fps.mp4',
    'https://videos.pexels.com/video-files/6828729/6828729-hd_1920_1080_25fps.mp4',
  ],
}

/** Let the page, its fonts and any first search start before the video does. */
const START_AFTER = 1200

export default function BackdropVideo({
  tone = 'dark',
  variant = 'login',
  scope = 'viewport',
}: {
  tone?: 'dark' | 'light'
  variant?: BackdropVariant
  /** `panel` clips the video to its own pane instead of the whole viewport. */
  scope?: 'viewport' | 'panel'
}) {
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
  }, [lite, variant])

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
    <div
      className={`sd-backdrop sd-backdrop-${tone}${scope === 'panel' ? ' sd-backdrop-panel' : ''}`}
      aria-hidden="true"
      data-backdrop={variant}
      data-scope={scope}
    >
      {show && (
        <video
          key={variant}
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
          {CLIPS[variant].map(source => <source key={source} src={source} type="video/mp4" />)}
        </video>
      )}
      <div className="sd-backdrop-glass" />
    </div>
  )
}
