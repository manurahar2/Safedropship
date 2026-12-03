import { useEffect, useState } from 'react'
import {
  BadgeCheck, Building2, Check, Copy, Download, Loader2, MapPin, Package,
  Plus, ShieldCheck, Truck, X,
} from 'lucide-react'
import type { Order } from '../data/apiService'
import { usePlan } from '../data/planContext'
import {
  REPACK_PRESETS, blankWarehouse, buildBlindLabelSvg, buildRepackRoute,
  downloadBlindLabel, loadRepackRouting, saveRepackRouting, supplierRoutingNote,
  type RepackRouting, type RepackWarehouse,
} from '../data/repackService'

export default function RepackRoutingPanel({
  orders,
  notify,
  onClose,
}: {
  orders: Order[]
  notify: (message: string) => void
  onClose: () => void
}) {
  const [routing, setRouting] = useState<RepackRouting | null>(null)
  const [source, setSource] = useState<'supabase' | 'local' | 'none'>('none')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<RepackWarehouse | null>(null)
  const [labelOrder, setLabelOrder] = useState<Order | null>(null)
  const { plan, requestUpgrade } = usePlan()

  useEffect(() => {
    let cancelled = false
    loadRepackRouting()
      .then(result => {
        if (cancelled) return
        setRouting(result.routing)
        setSource(result.source)
      })
      .catch(() => { if (!cancelled) setError('Could not load warehouse routing.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const activeWarehouse = routing
    ? routing.warehouses.find(item => item.id === routing.activeWarehouseId) ?? routing.warehouses[0] ?? null
    : null

  const persist = async (next: RepackRouting, message: string) => {
    setRouting(next)
    setSaving(true)
    setError('')
    try {
      const savedTo = await saveRepackRouting(next)
      setSource(savedTo)
      notify(savedTo === 'supabase'
        ? `${message} · saved to your Supabase account`
        : `${message} · saved in this browser (sign in to sync to Supabase)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save warehouse routing.')
    } finally {
      setSaving(false)
    }
  }

  const toggleRouting = () => {
    if (!routing) return
    if (!routing.enabled && !plan.features.includes('repackRouting')) {
      requestUpgrade(undefined, 'repackRouting')
      return
    }
    const next: RepackRouting = {
      ...routing,
      enabled: !routing.enabled,
      activeWarehouseId: activeWarehouse?.id ?? null,
    }
    void persist(next, next.enabled ? '3PL repack routing enabled' : '3PL repack routing disabled')
  }

  const selectWarehouse = (warehouse: RepackWarehouse) => {
    if (!routing) return
    const existing = routing.warehouses.some(item => item.id === warehouse.id)
    if (!existing && routing.warehouses.length >= plan.max3plWarehouses) {
      requestUpgrade(`The ${plan.name} plan allows ${plan.max3plWarehouses} 3PL warehouse${plan.max3plWarehouses === 1 ? '' : 's'}. Upgrade to add another hub.`)
      return
    }
    void persist({ ...routing, activeWarehouseId: warehouse.id, enabled: true }, `${warehouse.name} set as repack hub`)
  }

  const startBlank = (hub: string) => {
    setError('')
    setEditing(blankWarehouse(hub))
  }

  const saveWarehouse = () => {
    if (!routing || !editing) return
    const required: [keyof RepackWarehouse, string][] = [
      ['name', 'warehouse name'], ['line1', 'street address'], ['city', 'city'], ['postal', 'postal code'], ['country', 'country'],
    ]
    const missing = required.find(([key]) => !String(editing[key] ?? '').trim())
    if (missing) {
      setError(`Add the ${missing[1]} before saving this repack warehouse.`)
      return
    }
    const isNew = !routing.warehouses.some(item => item.id === editing.id)
    if (isNew && routing.warehouses.length >= plan.max3plWarehouses) {
      requestUpgrade(`The ${plan.name} plan allows ${plan.max3plWarehouses} 3PL warehouse${plan.max3plWarehouses === 1 ? '' : 's'}. Upgrade to add this hub.`)
      return
    }
    const next: RepackRouting = {
      ...routing,
      warehouses: [...routing.warehouses.filter(item => item.id !== editing.id), editing],
      activeWarehouseId: editing.id,
      enabled: true,
    }
    setEditing(null)
    void persist(next, `${editing.name} saved as repack hub`)
  }

  const saveBrand = (brand: string) => {
    if (!routing) return
    void persist({ ...routing, storeBrand: brand }, 'Store branding updated')
  }

  const copySupplierNote = async (order: Order) => {
    if (!activeWarehouse || !routing) return
    const note = supplierRoutingNote(buildRepackRoute(order, activeWarehouse, routing.storeBrand))
    try {
      await navigator.clipboard.writeText(note)
      notify(`Supplier routing for ${order.id} copied — address points to ${activeWarehouse.hub} hub`)
    } catch {
      notify('Clipboard blocked by the browser — open the blind label instead')
    }
  }

  if (loading) {
    return (
      <div className="glass-card rounded-xl p-8 flex items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading 3PL warehouse routing…
      </div>
    )
  }

  if (!routing) {
    return (
      <div className="glass-card rounded-xl p-6 text-sm text-slate-400">
        Warehouse routing is unavailable right now. {error}
      </div>
    )
  }

  const label = labelOrder && activeWarehouse ? buildRepackRoute(labelOrder, activeWarehouse, routing.storeBrand) : null

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 transition ${routing.enabled ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-glassborder bg-navy-900/50'}`}>
        <div className="flex flex-wrap items-start gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${routing.enabled ? 'bg-emerald-500/20' : 'bg-navy-800'}`}>
            <Building2 className={`w-5 h-5 ${routing.enabled ? 'text-emerald-400' : 'text-slate-400'}`} />
          </div>
          <div className="flex-1 min-w-[220px]">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-maroon-500" /> 3PL Warehouse Routing
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Supplier labels are re-pointed to your repack hub. A secondary blind label with the customer address and your store branding is generated at the hub.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
              <span className={`px-2 py-0.5 rounded-full border font-bold ${routing.enabled ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-navy-800 border-glassborder text-slate-400'}`}>
                {routing.enabled ? 'Routing active' : 'Routing off'}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-glassborder bg-navy-900/60 text-slate-300">
                {source === 'supabase' ? 'Synced from Supabase' : source === 'local' ? 'Saved in this browser' : 'Not saved yet'}
              </span>
              {saving && <span className="text-slate-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> saving…</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-2.5 py-1.5 rounded-lg border border-glassborder text-[11px] font-semibold text-slate-300 hover:bg-white/5">Back to orders</button>
            <button
              onClick={toggleRouting}
              className={`relative w-11 h-6 rounded-full transition shrink-0 ${routing.enabled ? 'bg-emerald-500' : 'bg-slate-600'}`}
              aria-label="Toggle 3PL warehouse routing"
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${routing.enabled ? 'left-5' : 'left-0.5'}`} />
            </button>
          </div>
        </div>
        {error && <div className="mt-3 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">{error}</div>}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-xl p-4">
          <div className="font-semibold text-sm flex items-center gap-2 mb-3"><MapPin className="w-4 h-4 text-maroon-500" /> Repack warehouses</div>
          <div className="space-y-2">
            {routing.warehouses.map(warehouse => {
              const selected = warehouse.id === activeWarehouse?.id
              return (
                <div key={warehouse.id} className={`rounded-lg border p-3 ${selected ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-glassborder bg-navy-900/50'}`}>
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        {selected ? <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Building2 className="w-3.5 h-3.5 text-slate-500" />}
                        {warehouse.name}
                        <span className="px-1.5 py-0.5 rounded bg-slateblue-600/20 border border-slateblue-500/30 text-[9px] font-bold text-slate-200">{warehouse.hub || 'HUB'}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-1 leading-relaxed">
                        {warehouse.line1}{warehouse.line2 ? `, ${warehouse.line2}` : ''}<br />
                        {warehouse.city}{warehouse.state ? `, ${warehouse.state}` : ''} {warehouse.postal} · {warehouse.country}
                        {warehouse.contact ? ` · ${warehouse.contact}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {selected
                        ? <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1"><Check className="w-3 h-3" /> Active hub</span>
                        : <button onClick={() => selectWarehouse(warehouse)} className="px-2.5 py-1 rounded-lg border border-maroon-600/40 text-maroon-400 text-[10px] font-bold hover:bg-maroon-700/20">Use this hub</button>}
                      <button onClick={() => setEditing({ ...warehouse })} className="px-2 py-1 rounded-lg border border-glassborder text-slate-300 text-[10px] font-bold hover:bg-white/5">Edit</button>
                    </div>
                  </div>
                </div>
              )
            })}
            {routing.warehouses.length === 0 && (
              <div className="text-[11px] text-slate-400 p-3 rounded-lg border border-dashed border-glassborder">
                No repack warehouse yet. Add your US or UK hub below.
              </div>
            )}
          </div>

          {editing ? (
            <div className="mt-3 rounded-lg border border-maroon-600/40 bg-navy-900/60 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold flex items-center gap-1.5"><Plus className="w-3.5 h-3.5 text-maroon-500" /> {routing.warehouses.some(item => item.id === editing.id) ? 'Edit repack warehouse' : 'New repack warehouse'}</div>
                <button onClick={() => setEditing(null)} className="p-1 rounded hover:bg-white/10" aria-label="Cancel"><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <RepackField label="Warehouse name" value={editing.name} onChange={v => setEditing({ ...editing, name: v })} placeholder="SafeDropship US Repack Hub" />
                <RepackField label="Market / hub code" value={editing.hub} onChange={v => setEditing({ ...editing, hub: v.toUpperCase().slice(0, 3) })} placeholder="US" />
                <RepackField label="Street address" value={editing.line1} onChange={v => setEditing({ ...editing, line1: v })} placeholder="1201 Hares Corner" />
                <RepackField label="Suite / bay (optional)" value={editing.line2 ?? ''} onChange={v => setEditing({ ...editing, line2: v })} placeholder="Bay 4 · Receiving Dock B" />
                <RepackField label="City" value={editing.city} onChange={v => setEditing({ ...editing, city: v })} placeholder="New Castle" />
                <RepackField label="State / region (optional)" value={editing.state ?? ''} onChange={v => setEditing({ ...editing, state: v })} placeholder="DE" />
                <RepackField label="Postal code" value={editing.postal} onChange={v => setEditing({ ...editing, postal: v })} placeholder="19720" />
                <RepackField label="Country" value={editing.country} onChange={v => setEditing({ ...editing, country: v })} placeholder="United States" />
                <RepackField label="Receiving contact" value={editing.contact} onChange={v => setEditing({ ...editing, contact: v })} placeholder="US Repack Receiving" />
                <RepackField label="Phone (optional)" value={editing.phone ?? ''} onChange={v => setEditing({ ...editing, phone: v })} placeholder="+1 302 555 0147" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={saveWarehouse} disabled={saving} className="px-3 py-2 rounded-lg maroon-btn text-white text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-60">
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save warehouse
                </button>
                <button onClick={() => setEditing(null)} className="px-3 py-2 rounded-lg border border-glassborder text-slate-300 text-[11px] font-semibold">Cancel</button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => startBlank('US')} className="px-3 py-2 rounded-lg border border-maroon-600/40 text-maroon-400 text-[11px] font-bold hover:bg-maroon-700/20 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Add US hub</button>
              <button onClick={() => startBlank('UK')} className="px-3 py-2 rounded-lg border border-maroon-600/40 text-maroon-400 text-[11px] font-bold hover:bg-maroon-700/20 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Add UK hub</button>
              {REPACK_PRESETS.filter(preset => !routing.warehouses.some(item => item.id === preset.id)).map(preset => (
                <button key={preset.id} onClick={() => selectWarehouse({ ...preset })} className="px-3 py-2 rounded-lg border border-glassborder text-slate-300 text-[11px] font-semibold hover:bg-white/5">
                  Use preset · {preset.hub} ({preset.city})
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-xl p-4 space-y-3">
          <div className="font-semibold text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Label branding</div>
          <label className="block text-[10px] uppercase tracking-wide text-slate-500">
            Store name printed on the blind label
            <input
              value={routing.storeBrand}
              onChange={event => setRouting({ ...routing, storeBrand: event.target.value })}
              onBlur={event => saveBrand(event.target.value)}
              placeholder="Your Store"
              className="mt-1 w-full px-3 py-2 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600"
            />
          </label>
          <div className="rounded-lg border border-glassborder bg-navy-900/50 p-3 text-[11px] text-slate-400 space-y-1.5">
            <div className="font-semibold text-slate-200">How routing works</div>
            <div>1. Supplier label → {activeWarehouse ? activeWarehouse.name : 'your repack hub'}</div>
            <div>2. Hub strips supplier box, logo and invoice</div>
            <div>3. Secondary blind label → real customer address, {routing.storeBrand || 'your store'} branding</div>
            <div>4. Tracking scans stay valid — no supplier identity on the parcel</div>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-xl overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-glassborder">
          <Truck className="w-4 h-4 text-maroon-500" />
          <div className="text-sm font-semibold">Routed orders</div>
          <span className="text-[10px] text-slate-500 ml-auto">
            {routing.enabled && activeWarehouse ? `Supplier address → ${activeWarehouse.city}, ${activeWarehouse.country}` : 'Enable routing to generate labels'}
          </span>
        </div>
        <div className="divide-y divide-glassborder">
          {orders.map(order => {
            const route = activeWarehouse ? buildRepackRoute(order, activeWarehouse, routing.storeBrand) : null
            return (
              <div key={order.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-[190px] flex-1">
                  <div className="text-xs font-semibold">{order.id} · {order.store}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 truncate">{order.product} · Qty {order.qty}</div>
                </div>
                <div className="text-[10.5px] text-slate-400 min-w-[160px]">
                  {route ? <>Blind label → {route.shipTo.city}, {route.shipTo.country}<div className="text-slate-500">Route {route.routeId}</div></> : '—'}
                </div>
                <div className="text-[10px] font-mono text-slate-500 min-w-[110px]">{order.tracking}</div>
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    onClick={() => void copySupplierNote(order)}
                    disabled={!activeWarehouse || !routing.enabled}
                    className="px-2.5 py-1.5 rounded-lg border border-glassborder text-slate-300 text-[10px] font-bold hover:bg-white/5 disabled:opacity-40 flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Supplier routing
                  </button>
                  <button
                    onClick={() => setLabelOrder(order)}
                    disabled={!activeWarehouse || !routing.enabled}
                    className="px-2.5 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold disabled:opacity-40 flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> Blind label
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {label && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setLabelOrder(null)}>
          <div className="glass-card rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto" onClick={event => event.stopPropagation()}>
            <div className="flex items-start justify-between px-5 pt-5">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-maroon-500 font-bold">Secondary blind repack label</div>
                <h3 className="text-lg font-bold mt-1">{label.orderId} · {label.store}</h3>
                <p className="text-[11px] text-slate-400 mt-1">Customer address + your branding. Supplier identity is removed at the hub.</p>
              </div>
              <button onClick={() => setLabelOrder(null)} className="p-1 rounded hover:bg-white/10" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="rounded-lg overflow-hidden border border-glassborder bg-white" dangerouslySetInnerHTML={{ __html: buildBlindLabelSvg(label, true) }} />
              <div className="rounded-lg border border-glassborder bg-navy-900/60 p-3 text-[10.5px] text-slate-400 space-y-1">
                <div><span className="text-slate-200 font-semibold">Supplier ships to:</span> {label.inboundAddress.join(' · ')}</div>
                <div><span className="text-slate-200 font-semibold">Hub ships to:</span> {label.outboundAddress.join(' · ')}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => { downloadBlindLabel(label); notify(`Blind label ${label.routeId} downloaded`) }}
                  className="flex-1 px-3 py-2.5 rounded-lg maroon-btn text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download label
                </button>
                <button
                  onClick={() => { if (labelOrder) void copySupplierNote(labelOrder) }}
                  className="px-3 py-2.5 rounded-lg border border-glassborder text-slate-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-white/5"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy supplier route
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function RepackField({ label, value, onChange, placeholder }: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <label className="block text-[10px] uppercase tracking-wide text-slate-500">
      {label}
      <input
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full px-2.5 py-2 rounded-lg bg-navy-900/70 border border-glassborder text-xs outline-none placeholder-slate-600"
      />
    </label>
  )
}
