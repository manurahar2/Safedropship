import { saveBlob } from './zip'

/**
 * Renders a short vertical-free ad clip from the supplier photos and records it
 * to WebM using canvas + MediaRecorder, so "Download Video for Ads" produces a
 * real video file without any server or ffmpeg dependency.
 */
export async function recordAdClip(options: {
  images: string[]
  title: string
  price: string
  seconds?: number
}): Promise<Blob | null> {
  const { images, title, price } = options

  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return null
  if (typeof document === 'undefined') return null

  const loaded = await Promise.all(
    images.map(
      src =>
        new Promise<HTMLImageElement | null>(resolve => {
          const image = new Image()
          image.onload = () => resolve(image)
          image.onerror = () => resolve(null)
          image.src = src
        }),
    ),
  )
  const frames = loaded.filter((image): image is HTMLImageElement => Boolean(image))
  if (!frames.length) return null

  const width = 720
  const height = 480
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const seconds = options.seconds ?? 6
  const stream = canvas.captureStream(30)
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type))
  if (!mime) return null

  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 })
  const chunks: Blob[] = []
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }

  const done = new Promise<Blob | null>(resolve => {
    recorder.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: 'video/webm' }) : null)
  })

  const per = seconds / frames.length
  const started = performance.now()
  try {
    recorder.start()
  } catch {
    return null
  }

  await new Promise<void>(resolve => {
    const draw = () => {
      const elapsed = (performance.now() - started) / 1000
      if (elapsed >= seconds) { resolve(); return }
      const slot = Math.min(frames.length - 1, Math.floor(elapsed / per))
      const local = (elapsed % per) / per
      const image = frames[slot]
      const scale = 1.06 + local * 0.1
      const drawW = width * scale
      const drawH = (drawW / image.width) * image.height
      ctx.fillStyle = '#0B132B'
      ctx.fillRect(0, 0, width, height)
      ctx.globalAlpha = 1
      ctx.drawImage(image, (width - drawW) / 2, (height - drawH) / 2 - 20, drawW, drawH)

      const gradient = ctx.createLinearGradient(0, height * 0.45, 0, height)
      gradient.addColorStop(0, 'rgba(11,19,43,0)')
      gradient.addColorStop(1, 'rgba(11,19,43,0.94)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, height * 0.45, width, height * 0.55)

      ctx.fillStyle = '#F8FAFC'
      ctx.font = '600 24px Inter, Segoe UI, Arial'
      ctx.fillText(title.length > 42 ? `${title.slice(0, 42)}…` : title, 32, height - 74)
      ctx.fillStyle = '#F43F5E'
      ctx.font = '800 30px Inter, Segoe UI, Arial'
      ctx.fillText(price, 32, height - 36)
      ctx.fillStyle = '#94A3B8'
      ctx.font = '500 15px Inter, Segoe UI, Arial'
      ctx.fillText('Supplier media · SafeDropship', 32, 36)
      ctx.fillStyle = '#34D399'
      ctx.fillText('✔ blind-shipped  ·  24–48h dispatch', width - 300, height - 36)

      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.fillRect(0, height - 6, width, 6)
      ctx.fillStyle = '#BE123C'
      ctx.fillRect(0, height - 6, width * (elapsed / seconds), 6)

      window.setTimeout(draw, 33)
    }
    draw()
  })

  if (recorder.state !== 'inactive') recorder.stop()
  stream.getTracks().forEach(track => track.stop())

  // Never leave the caller hanging if the recorder never flushes.
  return Promise.race([
    done,
    new Promise<Blob | null>(resolve => window.setTimeout(() => resolve(null), 25_000)),
  ])
}

export async function downloadAdClip(options: { images: string[]; title: string; price: string; filename: string; seconds?: number }) {
  const { filename, ...clip } = options
  const blob = await recordAdClip(clip)
  if (!blob) return false
  saveBlob(blob, filename)
  return true
}
