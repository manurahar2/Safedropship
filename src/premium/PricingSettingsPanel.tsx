import { useState } from 'react'
import { Percent, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { usePremium } from './context'
import {
  DEFAULT_PRICING, applyPricing, usePricingRule, type PricingRule,
} from './pricing'

const input = 'sd-input'
const card = 'rounded-xl border border-slate-200 p-3'

function Toggle({ label, on, onChange, note }: { label: string; on: boolean; onChange: () => void; note?: string }) {
  return (
    <button type="button" onClick={onChange} className="flex w-full items-start gap-2 text-left">
      <span className={`mt-0.5 flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}>
        <span className={`h-3 w-3 rounded-full bg-white transition-transform ${on ? 'translate-x-3' : ''}`} />
      </span>
      <span>
        <span className="block text-[11px] font-semibold text-slate-800">{label}</span>
        {note && <span className="block text-[10px] leading-snug text-slate-500">{note}</span>}
      </span>
    </button>
  )
}

/**
 * Basic + tiered pricing rules, compared-at formula and the guaranteed
 * commission lock. Shared by Seller Control Center → Pricing Settings and the
 * “Set Pricing Rule” shortcut in the Import List.
 */
export default function PricingSettingsPanel({ compact = false }: { compact?: boolean }) {
  const { notify, fmt } = usePremium()
  const [rule, setRule] = usePricingRule()
  const [previewCost, setPreviewCost] = useState('8.00')
  const set = <K extends keyof PricingRule>(key: K, value: PricingRule[K]) => setRule({ ...rule, [key]: value })
  const priced = applyPricing({ cost: Number(previewCost) || 0, retail: (Number(previewCost) || 0) * 2.4 }, rule)

  const updateTier = (id: string, patch: Partial<PricingRule['tiers'][number]>) =>
    set('tiers', rule.tiers.map(row => (row.id === id ? { ...row, ...patch } : row)))

  return (
    <div className={compact ? 'space-y-3' : 'space-y-3'}>
      <div className={card}>
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
          <Percent className="h-3.5 w-3.5" /> Pricing rule
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {([
            ['basic', 'Basic Pricing Rule'],
            ['advanced', 'Advanced Tiered Rules'],
            ['none', 'No Pricing Rule'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => set('mode', id)}
              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold ${rule.mode === id ? 'border-[color:var(--sd-s)] bg-slate-50 text-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              <span className={`mb-1 block h-3 w-3 rounded-full border-2 ${rule.mode === id ? 'border-[color:var(--sd-s)] bg-[color:var(--sd-s)]' : 'border-slate-300'}`} />
              {label}
            </button>
          ))}
        </div>

        {rule.mode === 'basic' && (
          <div className="mt-3 grid gap-2 sm:grid-cols-[1.3fr_.7fr_.8fr]">
            <label className="block"><span className="sd-label">Base</span>
              <select value={rule.base} onChange={event => set('base', event.target.value as PricingRule['base'])} className={`${input} mt-1`}>
                <option value="cost">Product Cost</option>
                <option value="cost-shipping">Product Cost + Shipping</option>
              </select>
            </label>
            <label className="block"><span className="sd-label">Operation</span>
              <select value={rule.op} onChange={event => set('op', event.target.value as 'x' | '+')} className={`${input} mt-1`}>
                <option value="x">× Multiply</option>
                <option value="+">+ Fixed Add</option>
              </select>
            </label>
            <label className="block"><span className="sd-label">Value</span>
              <input value={rule.value} onChange={event => set('value', event.target.value)} inputMode="decimal" className={`${input} mt-1`} placeholder="2.5" /></label>
          </div>
        )}

        {rule.mode === 'advanced' && (
          <div className="mt-3 space-y-2">
            <div className="hidden text-[9px] font-bold uppercase tracking-wide text-slate-400 sm:grid sm:grid-cols-[1fr_1fr_64px_1fr_28px] sm:gap-1.5">
              <span>From ($)</span><span>To ($)</span><span>Op</span><span>Value</span><span />
            </div>
            {rule.tiers.map(row => (
              <div key={row.id} className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_1fr_64px_1fr_28px] sm:items-center sm:border-0 sm:p-0">
                <input value={row.from} onChange={event => updateTier(row.id, { from: event.target.value })} inputMode="decimal" placeholder="0" className={`${input} !py-1`} aria-label="From cost" />
                <input value={row.to} onChange={event => updateTier(row.id, { to: event.target.value })} inputMode="decimal" placeholder="No limit" className={`${input} !py-1`} aria-label="To cost" />
                <select value={row.op} onChange={event => updateTier(row.id, { op: event.target.value as 'x' | '+' })} className={`${input} !py-1`} aria-label="Operation">
                  <option value="x">×</option>
                  <option value="+">+</option>
                </select>
                <input value={row.value} onChange={event => updateTier(row.id, { value: event.target.value })} inputMode="decimal" placeholder="2.5" className={`${input} !py-1`} aria-label="Value" />
                <button onClick={() => set('tiers', rule.tiers.filter(item => item.id !== row.id))} className="justify-self-start p-1 text-slate-400 hover:text-rose-600" aria-label="Remove cost range"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <button
              onClick={() => set('tiers', [...rule.tiers, { id: `tier-${Date.now()}`, from: '', to: '', op: 'x', value: '' }])}
              className="sd-btn sd-btn-ghost !py-1 !text-[10.5px]"
            ><Plus className="h-3 w-3" /> Add Cost Range</button>
          </div>
        )}
      </div>

      <div className={card}>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block"><span className="sd-label">Assign cents</span>
            <select value={rule.cents} onChange={event => set('cents', event.target.value)} className={`${input} mt-1`}>
              <option value="">Natural cents</option>
              <option value="99">.99</option>
              <option value="95">.95</option>
              <option value="00">.00</option>
            </select>
          </label>
          <label className="block"><span className="sd-label">Compared-at operation</span>
            <select value={rule.compareOp} onChange={event => set('compareOp', event.target.value as 'x' | '+')} className={`${input} mt-1`}>
              <option value="x">× Multiply</option>
              <option value="+">+ Fixed Add</option>
            </select>
          </label>
          <label className="block"><span className="sd-label">Compared-at value</span>
            <input value={rule.compareValue} onChange={event => set('compareValue', event.target.value)} inputMode="decimal" className={`${input} mt-1`} />
          </label>
        </div>
      </div>

      <div className={`${card} border-emerald-200 bg-emerald-50/40`}>
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" /> Guaranteed commission lock
        </div>
        <Toggle
          label="Never sell below my minimum net profit"
          note="Raises the selling price automatically after supplier cost and marketplace fees."
          on={rule.lock}
          onChange={() => set('lock', !rule.lock)}
        />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block"><span className="sd-label">Minimum $ net profit / order</span>
            <input value={rule.minProfit} onChange={event => set('minProfit', event.target.value)} inputMode="decimal" className={`${input} mt-1`} /></label>
          <label className="block"><span className="sd-label">Minimum % net margin</span>
            <input value={rule.minProfitPct} onChange={event => set('minProfitPct', event.target.value)} inputMode="decimal" className={`${input} mt-1`} /></label>
        </div>
      </div>

      <div className={card}>
        <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">Live price simulator</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
          <span>Supplier cost</span>
          <input value={previewCost} onChange={event => setPreviewCost(event.target.value)} className={`${input} !w-20 !py-1`} aria-label="Simulator cost" />
          <span className="text-slate-400">→</span>
          <span className="text-base font-extrabold" style={{ color: 'var(--sd-s)' }}>{fmt(priced.price)}</span>
          <span className="text-[10px] text-slate-400 line-through">{fmt(priced.compareAt)}</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${priced.profit >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
            Net {fmt(priced.profit)} · {priced.margin}%
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => { notify(rule.mode === 'none' ? 'Pricing rule disabled · catalogue returned to supplier pricing' : `Pricing rule applied to every product · ${fmt(priced.price)} on a ${fmt(Number(previewCost) || 0)} cost`) }}
          className="sd-btn sd-btn-primary text-white"
          style={{ background: 'var(--sd-s)' }}
        ><Save className="h-3.5 w-3.5" /> Save &amp; Apply to All Products</button>
        <button onClick={() => { setRule(DEFAULT_PRICING); notify('Pricing rule reset to defaults') }} className="sd-btn sd-btn-ghost !text-[10.5px]">Reset</button>
      </div>
    </div>
  )
}
