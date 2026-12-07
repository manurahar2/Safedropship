import { useState } from 'react'
import { Package } from 'lucide-react'
import { useLiteMode } from './network'

/**
 * Every product photo on the app goes through this one image.
 *
 * On a weak connection it asks the image proxy for a 240px JPEG instead of a
 * 600px one (the proxy, not the supplier, does the resize), and it always loads
 * lazily with a light placeholder. A photo that never arrives — blocked, slow or
 * dead — is replaced by a small labelled block, so a card never collapses into a
 * blank hole and never keeps the page waiting.
 */
function thumbnailUrl(url: string | undefined, lite: boolean): string {
  if (!url) return ''
  if (!lite || !url.includes('images.weserv.nl')) return url
  return url
    .replace(/([?&])w=\d+/, '$1w=240')
    .replace(/([?&])q=\d+/, '$1q=55')
}

export default function ProductImage({
  src,
  alt,
  className = '',
  supplier,
  priority = false,
  icon = true,
}: {
  src?: string
  alt: string
  className?: string
  supplier?: string
  /** Above-the-fold art: load it eagerly, but still at low fetch priority. */
  priority?: boolean
  icon?: boolean
}) {
  const lite = useLiteMode()
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const url = thumbnailUrl(src, lite)

  if (!url || failed) {
    return (
      <div className={`sd-img-fallback ${className}`} role="img" aria-label={alt}>
        {icon && <Package className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
        {supplier && <span className="sd-img-fallback-label">{supplier}</span>}
      </div>
    )
  }

  return (
    <img
      src={url}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'low'}
      draggable={false}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} ${loaded ? 'sd-img-ready' : 'sd-img-pending'}`}
    />
  )
}
