const STRENGTHS = [
  'Ultra Premium Dropshipping • Zero Account Risk  ★  Automated Multi-Supplier Sourcing',
  'Ultra Premium Dropshipping • Zero Account Risk  ★  Guaranteed Profit & Commission Lock',
  'Ultra Premium Dropshipping • Zero Account Risk  ★  1-Click Global Store Fulfillment',
]

/** Continuous marquee between the brand and the search bar. */
export default function TrustTicker() {
  const track = [...STRENGTHS, ...STRENGTHS]
  return (
    <div
      className="relative hidden min-w-0 flex-1 overflow-hidden rounded-lg border border-white/15 bg-white/10 py-1.5 md:block"
      aria-label="Safe Dropship trust highlights"
    >
      <div className="marquee-track flex w-max items-center">
        {track.map((line, index) => (
          <span key={index} className="flex items-center whitespace-nowrap px-4 text-[11px] font-semibold tracking-wide text-white/90">
            {line}
            <span className="pl-4 text-amber-300">★</span>
          </span>
        ))}
      </div>
    </div>
  )
}
