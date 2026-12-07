import { useEffect, useRef } from 'react'

/**
 * Full-screen live backdrop for the login/landing page and the dashboard.
 *
 * Two royalty-free Pexels clips of young founders working on laptops in a modern
 * cafe; the second is only used if the first cannot be fetched. A warm CSS
 * gradient sits under the video, so the page never flashes blank while the clip
 * buffers (or when a network blocks pexels.com entirely).
 */
const SOURCES = [
  'https://videos.pexels.com/video-files/6828729/6828729-hd_1280_720_25fps.mp4',
  'https://videos.pexels.com/video-files/5387351/5387351-hd_1280_720_30fps.mp4',
]

export default function BackdropVideo({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const video = useRef<HTMLVideoElement | null>(null)

  /* Autoplay everywhere, but a reader who asked for reduced motion keeps a still frame. */
  useEffect(() => {
    const element = video.current
    if (!element) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      if (reduced.matches) element.pause()
      else void element.play().catch(() => { /* autoplay blocked: the gradient stays */ })
    }
    apply()
    reduced.addEventListener('change', apply)
    return () => reduced.removeEventListener('change', apply)
  }, [])

  return (
    <div className={`sd-backdrop sd-backdrop-${tone}`} aria-hidden="true">
      <video ref={video} autoPlay muted loop playsInline preload="auto" tabIndex={-1}>
        {SOURCES.map(source => <source key={source} src={source} type="video/mp4" />)}
      </video>
      <div className="sd-backdrop-glass" />
    </div>
  )
}
