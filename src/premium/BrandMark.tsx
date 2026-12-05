/**
 * Safe Dropship brand mark: a Royal Navy falcon wing sweeping into a bold
 * stylised “S” while wrapping a faceted metallic-gold diamond. Drawn inline on
 * a transparent background so it sits cleanly on the gradient header.
 */
export function BrandEmblem({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Safe Dropship falcon wing S and gold diamond emblem">
      <defs>
        <linearGradient id="sd-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7E39A" />
          <stop offset="45%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#A67C00" />
        </linearGradient>
        <linearGradient id="sd-navy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#16305C" />
          <stop offset="100%" stopColor="#0B1D3A" />
        </linearGradient>
      </defs>
      {/* Sweeping falcon wing */}
      <path
        d="M3.5 34.5C11 27.5 17.5 17.5 27 10.5c-2.4 6.2-5.4 10.6-8.6 14.1 5.1-2.6 9.9-6.5 14.6-11.6-1.6 6.4-4.6 11.6-8.4 15.4 4.4-1.3 8.6-3.7 12.9-7.4-2.6 8.5-8.1 14-15.8 16.8-2.7 1-5.6 1.5-8.5 1.4 2.9-1.9 5.1-4.4 6.7-7.3-5.3 1.4-10.2 2.1-16.4 2.6Z"
        fill="url(#sd-gold)"
        stroke="#F7E39A"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      {/* Stylised S wrapping the diamond */}
      <path
        d="M31 13.2c-2.4-1.6-5.4-2.2-8.2-1.2-2.6.9-3.9 3.4-2.6 5.1 1.1 1.4 3.4 1.8 5.7 2.3 3.2.7 5.6 2 5.9 4.7.4 3.4-2.6 6.2-7.3 6.3-2.9.1-5.6-.8-7.7-2.2l1.7-3.8c1.7 1.2 3.6 1.9 5.6 1.8 2.1-.1 3.2-1 3.1-2.2-.1-1.1-1.5-1.6-3.6-2.1-3-.7-6.4-1.9-6.7-5.2-.4-3.8 3.2-6.6 8.2-6.6 2.9 0 5.4.7 7.5 2.1l-1.6 3Z"
        fill="url(#sd-navy)"
        stroke="#F7E39A"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      {/* Faceted gold diamond */}
      <g transform="translate(33 24.5) rotate(45)">
        <rect x="0" y="0" width="13" height="13" rx="1.6" fill="url(#sd-gold)" stroke="#FFF3C4" strokeWidth="0.7" />
        <path d="M0 6.5h13M6.5 0v13" stroke="#FFF7D6" strokeWidth="0.7" opacity="0.9" />
        <path d="M0 0l13 13" stroke="#8A6500" strokeWidth="0.5" opacity="0.6" />
      </g>
    </svg>
  )
}

export default function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <BrandEmblem className="h-9 w-9 shrink-0" />
      {!compact && (
        <span className="min-w-0">
          <span className="block text-base font-extrabold leading-tight tracking-tight text-white">
            Safe<span style={{ color: '#D4AF37' }}>Dropship</span>
          </span>
          <span className="hidden text-[10px] text-white/65 sm:block">Account-safe global sourcing</span>
        </span>
      )}
    </span>
  )
}
