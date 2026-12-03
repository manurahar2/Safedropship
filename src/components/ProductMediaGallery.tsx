import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Download, Film, FileArchive, Image as ImageIcon,
  Maximize2, Pause, Play, RotateCcw, ShieldCheck, Timer, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import type { Product } from '../data/products'
import { productMedia, videoPoster, type MediaShot } from '../data/productMedia'
import { downloadAdClip } from '../lib/adClip'
import { downloadZip } from '../lib/zip'

const usd = (value: number) => `$${value.toFixed(2)}`

export default function ProductMediaGallery({ product }: { product: Product }) {
  const media = useMemo(() => productMedia(product), [product])
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<'photo' | 'video'>('photo')
  const [zoomOpen, setZoomOpen] = useState(false)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [busy, setBusy] = useState<'clip' | 'zip' | ''>('')
  const [note, setNote] = useState('')

  const shot = media[Math.min(index, media.length - 1)]
  const photos = media.filter(item => item.kind !== 'chart' && item.kind !== 'warehouse')

  const say = (message: string) => {
    setNote(message)
    window.setTimeout(() => setNote(''), 4200)
  }

  const step = (direction: number) => {
    setIndex(current => (current + direction + media.length) % media.length)
  }

  const saveZip = async () => {
    setBusy('zip')
    const seen = new Map<string, string>()
    media.forEach((item, position) => {
      if (seen.has(item.src)) return
      const extension = item.src.startsWith('data:image/svg') ? 'svg' : 'jpg'
      seen.set(item.src, `${product.sku}-${String(position + 1).padStart(2, '0')}-${item.kind}.${extension}`)
    })
    const files = [...seen.entries()].map(([url, name]) => ({ url, name }))
    try {
      const count = await downloadZip(files, `${product.sku}-supplier-media.zip`)
      say(count ? `Downloaded ${count} files as .ZIP` : 'Archive could not be built in this browser')
    } catch {
      say('Archive could not be built in this browser')
    } finally {
      setBusy('')
    }
  }

  const saveClip = async () => {
    setBusy('clip')
    try {
      const ok = await downloadAdClip({
        images: [videoPoster(product), ...photos.map(item => item.src)].slice(0, 4),
        title: product.name,
        price: `${usd(product.price)} · cost ${usd(product.cost)}`,
        filename: `${product.sku}-ad-clip.webm`,
        seconds: 6,
      })
      say(ok ? 'Ad clip rendered and downloaded (.webm)' : 'This browser blocked video recording — try Chrome or Edge')
    } catch {
      say('Ad clip could not be rendered in this browser')
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    if (!zoomOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoomOpen(false)
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="font-semibold flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-maroon-500" /> Supplier photo &amp; video gallery
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <span className="px-2 py-0.5 rounded-full bg-navy-800 border border-glassborder">{media.length} media files</span>
          <span className="px-2 py-0.5 rounded-full bg-navy-800 border border-glassborder">1 supplier clip</span>
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 font-bold">
            <ShieldCheck className="w-3 h-3" /> No supplier link
          </span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden bg-navy-950 aspect-[4/3] group">
        {mode === 'video' ? (
          <SupplierClip product={product} shots={media.slice(0, 4)} />
        ) : (
          <>
            <button
              onClick={() => setZoomOpen(true)}
              className="absolute inset-0 w-full h-full cursor-zoom-in"
              aria-label="Open full-screen zoom"
            >
              <img
                src={shot.src}
                alt={`${product.name} — ${shot.label}`}
                className="w-full h-full object-cover transition-transform duration-500"
                style={{ transform: `scale(${shot.zoom})${shot.flip ? ' scaleX(-1)' : ''}`, objectPosition: shot.pos }}
              />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-navy-950/85 to-transparent" />
            <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-full bg-navy-950/80 border border-glassborder text-[10px] font-semibold text-slate-200">
              {shot.label} · HD supplier upload
            </div>
            <div className="pointer-events-none absolute top-3 right-3 px-2 py-1 rounded bg-navy-950/80 border border-glassborder text-[10px] font-bold text-emerald-400">
              {index + 1} / {media.length}
            </div>
            <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
              <span className="pointer-events-none text-[10px] text-slate-300 bg-navy-950/75 px-2 py-1 rounded max-w-[70%] truncate">{shot.caption}</span>
              <button
                onClick={() => setZoomOpen(true)}
                className="shrink-0 flex items-center gap-1 px-2 py-1 rounded bg-navy-950/80 border border-glassborder text-[10px] font-semibold text-slate-200 hover:border-maroon-600/60"
              >
                <Maximize2 className="w-3 h-3" /> Zoom
              </button>
            </div>
            <button onClick={() => step(-1)} aria-label="Previous image"
              className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy-950/70 border border-glassborder text-white opacity-0 group-hover:opacity-100 transition">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => step(1)} aria-label="Next image"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy-950/70 border border-glassborder text-white opacity-0 group-hover:opacity-100 transition">
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
        {media.map((item, position) => (
          <button
            key={item.id}
            onClick={() => { setIndex(position); setMode('photo') }}
            className={`relative shrink-0 w-[86px] rounded-lg overflow-hidden aspect-[4/3] border transition ${
              position === index && mode === 'photo' ? 'border-maroon-600/70 ring-1 ring-maroon-600/50' : 'border-glassborder hover:border-slate-500/50'
            }`}
            title={item.caption}
          >
            <img src={item.src} alt={item.label} className="w-full h-full object-cover" style={{ objectPosition: item.pos }} loading="lazy" />
            <span className="absolute inset-x-0 bottom-0 bg-navy-950/80 text-[8.5px] py-0.5 px-1 truncate text-slate-200">{item.label}</span>
          </button>
        ))}
        <button
          onClick={() => setMode('video')}
          className={`relative shrink-0 w-[86px] rounded-lg overflow-hidden aspect-[4/3] border transition ${
            mode === 'video' ? 'border-maroon-600/70 ring-1 ring-maroon-600/50' : 'border-glassborder hover:border-slate-500/50'
          }`}
          title="Supplier product video"
        >
          <img src={videoPoster(product)} alt="Supplier product video" className="w-full h-full object-cover opacity-60" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-7 h-7 rounded-full bg-maroon-700/90 border border-white/30 flex items-center justify-center">
              <Play className="w-3 h-3 text-white fill-white" />
            </span>
          </span>
          <span className="absolute inset-x-0 bottom-0 bg-navy-950/80 text-[8.5px] py-0.5 px-1 truncate text-slate-200">Video</span>
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() => setMode(mode === 'video' ? 'photo' : 'video')}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-glassborder bg-navy-900/60 text-[11px] font-semibold text-slate-200 hover:border-maroon-600/60 transition"
        >
          <Film className="w-3.5 h-3.5 text-maroon-500" /> {mode === 'video' ? 'Back to photos' : 'Play supplier clip'}
        </button>
        <button
          onClick={saveClip}
          disabled={busy === 'clip'}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-glassborder bg-navy-900/60 text-[11px] font-semibold text-slate-200 hover:border-maroon-600/60 transition disabled:opacity-60"
        >
          {busy === 'clip' ? <Timer className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-emerald-400" />}
          {busy === 'clip' ? 'Rendering 6s clip…' : 'Download Video for Ads'}
        </button>
        <button
          onClick={saveZip}
          disabled={busy === 'zip'}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-glassborder bg-navy-900/60 text-[11px] font-semibold text-slate-200 hover:border-maroon-600/60 transition disabled:opacity-60"
        >
          {busy === 'zip' ? <Timer className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5 text-slateblue-400" />}
          {busy === 'zip' ? 'Zipping…' : `Download All Images (.ZIP · ${media.length})`}
        </button>
      </div>

      {note && (
        <div className="mt-2 text-[10.5px] text-emerald-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3 h-3" /> {note}
        </div>
      )}

      <p className="text-[10px] text-slate-500 mt-2">
        {photos.length} supplier photos · size chart · blind packaging · warehouse proof. Hosted natively — clicking any product never leaves SafeDropship.
      </p>

      {zoomOpen && (
        <div className="fixed inset-0 z-[80] bg-navy-950/97 backdrop-blur flex flex-col" onClick={() => setZoomOpen(false)}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-glassborder" onClick={event => event.stopPropagation()}>
            <div className="text-xs font-semibold text-slate-200 truncate">{product.name} · {shot.label}</div>
            <div className="flex items-center gap-2">
              <button onClick={() => setZoomLevel(level => Math.max(1, Number((level - 0.4).toFixed(1))))} className="p-2 rounded-lg bg-navy-800 border border-glassborder text-slate-200"><ZoomOut className="w-4 h-4" /></button>
              <span className="text-[11px] w-10 text-center text-slate-300">{Math.round(zoomLevel * 100)}%</span>
              <button onClick={() => setZoomLevel(level => Math.min(3, Number((level + 0.4).toFixed(1))))} className="p-2 rounded-lg bg-navy-800 border border-glassborder text-slate-200"><ZoomIn className="w-4 h-4" /></button>
              <button onClick={() => setZoomLevel(1)} className="p-2 rounded-lg bg-navy-800 border border-glassborder text-slate-200"><RotateCcw className="w-4 h-4" /></button>
              <button onClick={() => setZoomOpen(false)} className="p-2 rounded-lg bg-navy-800 border border-glassborder text-slate-200"><X className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="flex-1 overflow-auto flex items-center justify-center p-4" onClick={event => event.stopPropagation()}>
            <img
              src={shot.src}
              alt={shot.label}
              className="max-h-[82vh] max-w-full object-contain transition-transform duration-200 rounded-lg"
              style={{ transform: `scale(${zoomLevel})` }}
            />
          </div>
          <div className="flex items-center justify-center gap-3 pb-5" onClick={event => event.stopPropagation()}>
            <button onClick={() => step(-1)} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-navy-800 border border-glassborder text-xs"><ChevronLeft className="w-4 h-4" /> Previous</button>
            <span className="text-[11px] text-slate-400">{index + 1} of {media.length} · {shot.caption}</span>
            <button onClick={() => step(1)} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-navy-800 border border-glassborder text-xs">Next <ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
      )}
    </div>
  )
}

function SupplierClip({ product, shots }: { product: Product; shots: MediaShot[] }) {
  const duration = 12
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => {
      setTime(current => {
        if (current + 0.1 >= duration) {
          setPlaying(false)
          return duration
        }
        return current + 0.1
      })
    }, 100)
    return () => window.clearInterval(id)
  }, [playing, duration])

  const per = duration / Math.max(shots.length, 1)
  const active = Math.min(shots.length - 1, Math.floor(time / per))
  const shot = shots[active]
  const local = (time % per) / per

  return (
    <div className="relative w-full h-full bg-navy-950">
      <img
        src={shot.src}
        alt={`${product.name} supplier clip frame`}
        className="w-full h-full object-cover"
        style={{ transform: `scale(${1.04 + local * 0.1})`, objectPosition: shot.pos, transition: 'opacity .4s' }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/20 to-transparent" />
      <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2 py-1 rounded bg-navy-950/80 border border-glassborder text-[10px] font-semibold text-slate-200">
        <Film className="w-3 h-3 text-maroon-500" /> Supplier clip · {duration}s
      </div>
      <div className="absolute bottom-3 left-3 right-3">
        <div className="text-xs font-semibold text-white truncate">{product.name}</div>
        <div className="text-[11px] text-emerald-400 font-bold">{usd(product.price)} · blind-shipped · 24–48h dispatch</div>
        <div className="mt-2 h-1 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full bg-maroon-600" style={{ width: `${(time / duration) * 100}%` }} />
        </div>
        <div className="flex items-center justify-between mt-2">
          <button
            onClick={() => { if (time >= duration) setTime(0); setPlaying(value => !value) }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-navy-950/85 border border-glassborder text-[10px] font-semibold text-white"
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-white" />} {playing ? 'Pause' : time >= duration ? 'Replay' : 'Play'}
          </button>
          <span className="text-[10px] text-slate-300">{Math.floor(time)}s / {duration}s</span>
        </div>
      </div>
    </div>
  )
}
