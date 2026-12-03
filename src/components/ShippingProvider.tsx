import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowRightLeft, Calculator, CheckCircle2, Clock, MapPin, ShieldCheck, Truck, X } from 'lucide-react'
import {
  countries, countryOf, couriers, quote, routeFactor, usd,
  type CountryCode,
} from '../data/marketplace'
import { ShippingContext, defaultParcel, useShipping, type ShippingContextValue } from './shippingContext'

export function ShippingProvider({ children }: { children: ReactNode }) {
  const [from, setFrom] = useState<CountryCode>('CN')
  const [to, setTo] = useState<CountryCode>('US')
  const [calculator, setCalculator] = useState<{ open: boolean; courierId: string }>({ open: false, courierId: 'sd-express' })

  const rateFor = useCallback(
    (courierId: string) => quote({ from, to, courierId, ...defaultParcel }),
    [from, to],
  )

  const value = useMemo<ShippingContextValue>(
    () => ({
      from, to, setFrom, setTo,
      swap: () => { setFrom(to); setTo(from) },
      openCalculator: (courierId = 'sd-express') => setCalculator({ open: true, courierId }),
      rateFor,
    }),
    [from, to, rateFor],
  )

  return (
    <ShippingContext.Provider value={value}>
      {children}
      {calculator.open && (
        <ShippingModal
          from={from}
          to={to}
          initialCourier={calculator.courierId}
          onClose={() => setCalculator(prev => ({ ...prev, open: false }))}
        />
      )}
    </ShippingContext.Provider>
  )
}

function CountrySelect({ value, onChange, label, testId }: {
  value: CountryCode
  onChange: (code: CountryCode) => void
  label: string
  testId?: string
}) {
  return (
    <label className="flex-1 min-w-0">
      <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-400 mb-1.5">{label}</span>
      <div className="relative">
        <select
          data-route={testId}
          value={value}
          onChange={event => onChange(event.target.value as CountryCode)}
          className="w-full appearance-none rounded-lg bg-navy-950/80 border border-glassborder pl-3 pr-9 py-2.5 text-sm font-semibold text-white outline-none focus:border-maroon-600/70 transition"
        >
          {countries.map(country => (
            <option key={country.code} value={country.code} className="bg-navy-900">
              {country.flag}  {country.name}
            </option>
          ))}
        </select>
        <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </label>
  )
}

/** The prominent "Ship From → Ship To" bar shown above the catalog and in the top bar. */
export function ShipFromToBar({ compact = false }: { compact?: boolean }) {
  const { from, to, setFrom, setTo, swap, openCalculator, rateFor } = useShipping()
  return (
    <div className={`glass-card rounded-xl border-maroon-600/25 ${compact ? 'p-3' : 'p-4'} flex flex-col lg:flex-row lg:items-end gap-3`}>
      <div className="flex items-end gap-2 flex-1">
        <CountrySelect value={from} onChange={setFrom} label="Ship From" testId="from" />
        <button
          onClick={swap}
          aria-label="Swap origin and destination"
          className="mb-0.5 p-2.5 rounded-lg bg-navy-800 border border-glassborder text-slate-300 hover:text-white hover:border-maroon-600/60 transition"
        >
          <ArrowRightLeft className="w-4 h-4" />
        </button>
        <CountrySelect value={to} onChange={setTo} label="Ship To" testId="to" />
      </div>
      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        <Truck className="w-4 h-4 text-emerald-400" />
        <span>{countryOf(from).flag} → {countryOf(to).flag} · {couriers.length} couriers · from {usd(rateFor('local').total)}</span>
      </div>
      <button
        onClick={() => openCalculator('sd-express')}
        className="maroon-btn text-white text-sm font-semibold px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 shrink-0"
      >
        <Calculator className="w-4 h-4" /> Shipping Calculation
      </button>
    </div>
  )
}

/** Compact route pill for headers. */
export function RoutePill() {
  const { from, to, openCalculator } = useShipping()
  return (
    <button
      onClick={() => openCalculator('sd-express')}
      className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-navy-800 border border-glassborder text-xs font-semibold text-slate-200 hover:border-maroon-600/60 transition"
      title="Ship from → ship to · open shipping calculator"
    >
      {countryOf(from).flag}
      <ArrowRight className="w-3 h-3 text-slate-500" />
      {countryOf(to).flag}
      <span className="text-slate-400 hidden lg:inline">{from}→{to}</span>
    </button>
  )
}

/** Right-column / inline directory of every courier and its transit window. */
export function CourierDirectory({ dense = false }: { dense?: boolean }) {
  const { from, to, openCalculator, rateFor } = useShipping()
  return (
    <div className="glass-card rounded-xl p-4">
      <div className="flex items-center justify-between mb-1">
        <div className="text-sm font-semibold flex items-center gap-2">
          <Truck className="w-4 h-4 text-maroon-500" /> Shipping Method & Courier Delivery Time
        </div>
      </div>
      <div className="text-[11px] text-slate-400 mb-3">
        {countryOf(from).flag} {countryOf(from).name} → {countryOf(to).flag} {countryOf(to).name} · lane factor ×{routeFactor(from, to).toFixed(2)}
      </div>
      <div className={dense ? 'space-y-1' : 'space-y-1.5'}>
        {couriers.map(courier => (
          <button
            key={courier.id}
            onClick={() => openCalculator(courier.id)}
            className="w-full text-left px-2.5 py-2 rounded-lg border border-transparent hover:border-maroon-600/40 hover:bg-navy-800/70 transition group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100 truncate">
                {courier.name}
                {courier.blind && <span className="ml-1.5 text-[9px] font-bold text-emerald-400">BLIND-SAFE</span>}
              </span>
              <span className="text-[11px] font-bold text-maroon-500 shrink-0">{courier.minDays}–{courier.maxDays} Days</span>
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">{courier.note}</span>
              <span className="text-[10px] text-slate-400 shrink-0">{usd(rateFor(courier.id).total)}</span>
            </div>
          </button>
        ))}
      </div>
      <button
        onClick={() => openCalculator('sd-express')}
        className="mt-3 w-full py-2 rounded-lg border border-glassborder text-xs font-semibold text-slate-200 hover:bg-white/5 transition flex items-center justify-center gap-2"
      >
        <Calculator className="w-3.5 h-3.5" /> Calculate exact rate by weight & size
      </button>
    </div>
  )
}

function ShippingModal({ from, to, initialCourier, onClose }: {
  from: CountryCode
  to: CountryCode
  initialCourier: string
  onClose: () => void
}) {
  const [grams, setGrams] = useState(defaultParcel.grams)
  const [l, setL] = useState(defaultParcel.l)
  const [w, setW] = useState(defaultParcel.w)
  const [h, setH] = useState(defaultParcel.h)
  const [declared, setDeclared] = useState(defaultParcel.declared)
  const [courierId, setCourierId] = useState(initialCourier)
  const [booked, setBooked] = useState<string | null>(null)

  const input = { from, to, grams, l, w, h, declared, courierId }
  const results = couriers.map(courier => quote({ ...input, courierId: courier.id }))
  const selected = quote(input)

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button aria-label="Close shipping calculator" onClick={onClose} className="absolute inset-0 bg-navy-950/80 backdrop-blur-sm" />
      <div className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-glassborder bg-navy-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-glassborder bg-navy-900/95 backdrop-blur">
          <div>
            <div className="text-sm font-bold flex items-center gap-2"><Calculator className="w-4 h-4 text-maroon-500" /> Shipping Calculation</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {countryOf(from).flag} {countryOf(from).name} → {countryOf(to).flag} {countryOf(to).name} · all 8 lanes priced live
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { label: 'Weight (g)', value: grams, set: setGrams, min: 50 },
              { label: 'Length (cm)', value: l, set: setL, min: 1 },
              { label: 'Width (cm)', value: w, set: setW, min: 1 },
              { label: 'Height (cm)', value: h, set: setH, min: 1 },
              { label: 'Order value ($)', value: declared, set: setDeclared, min: 0 },
            ].map(field => (
              <label key={field.label} className="block">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">{field.label}</span>
                <input
                  type="number"
                  min={field.min}
                  value={field.value}
                  onChange={event => field.set(Math.max(field.min, Number(event.target.value) || field.min))}
                  className="w-full rounded-lg bg-navy-950/80 border border-glassborder px-3 py-2 text-sm font-semibold outline-none focus:border-maroon-600/70"
                />
              </label>
            ))}
          </div>

          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>Actual { (grams / 1000).toFixed(2) } kg</span>
            <span>Volumetric { ((l * w * h) / 5000).toFixed(2) } kg</span>
            <span className="text-emerald-400 font-semibold">Chargeable {selected.chargeableKg.toFixed(2)} kg</span>
          </div>

          <div className="rounded-xl border border-glassborder overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-navy-950/60 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="text-left p-2.5">Courier</th>
                  <th className="p-2.5">Transit</th>
                  <th className="p-2.5">Freight</th>
                  <th className="p-2.5">Fuel + ins.</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {results.map(result => {
                  const active = result.courier.id === courierId
                  return (
                    <tr
                      key={result.courier.id}
                      onClick={() => setCourierId(result.courier.id)}
                      className={`border-t border-glassborder cursor-pointer transition ${active ? 'bg-maroon-700/20' : 'hover:bg-white/5'}`}
                    >
                      <td className="p-2.5">
                        <div className="font-semibold text-slate-100">{result.courier.name}</div>
                        <div className="text-[10px] text-slate-500">{result.courier.blind ? 'Neutral carton · blind-safe' : 'Standard commercial'} · {result.courier.tracking}</div>
                      </td>
                      <td className="p-2.5 text-center whitespace-nowrap">{result.days}</td>
                      <td className="p-2.5 text-center">{usd(result.freight)}</td>
                      <td className="p-2.5 text-center">{usd(result.fuel + result.insurance)}</td>
                      <td className="p-2.5 text-right font-bold text-white">{usd(result.total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-emerald-300 flex items-center gap-2">
              <Clock className="w-4 h-4" /> {selected.courier.name} · {selected.days} · arriving {selected.eta}
            </div>
            <div className="text-sm font-bold text-white">{usd(selected.total)} total</div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 flex items-center gap-3">
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> Door-to-door</span>
              <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Customs docs handled</span>
            </div>
            <button
              onClick={() => setBooked(`Lane booked · ${selected.courier.name} · ${usd(selected.total)} · arriving ${selected.eta}`)}
              className="maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg"
            >
              Book this lane
            </button>
          </div>

          {booked && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> {booked}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

