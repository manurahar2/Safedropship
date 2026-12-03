import { useEffect, useState } from 'react'
import { CheckCircle2, Edit3, Power, Save } from 'lucide-react'
import type { Product } from '../data/products'
import { productAxes } from '../data/productMedia'

export type VariantRow = {
  id: string
  label: string
  sku: string
  price: number
  cost: number
  active: boolean
  moq: number
}

export default function VariantEditor({ product, onSave }: { product: Product; onSave?: (rows: VariantRow[]) => void }) {
  const axes = productAxes(product)
  const colorAxis = axes.find(a => a.key === 'color')
  const storageKey = `safedropship.variants.${product.id}`
  const [rows, setRows] = useState<VariantRow[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) return JSON.parse(raw) as VariantRow[]
    } catch { /* ignore */ }
    return product.variants.map(v => ({
      id: v.id,
      label: v.label,
      sku: `${product.sku}-${v.id.toUpperCase().slice(0, 3)}`,
      price: product.price + v.costDelta * 2.35,
      cost: product.cost + v.costDelta,
      active: true,
      moq: v.costDelta > 0 ? 1 : 1,
    }))
  })
  useEffect(() => {
    try { window.localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* ignore */ }
  }, [storageKey, rows])
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Partial<VariantRow>>({})

  const startEdit = (row: VariantRow) => {
    setEditing(row.id)
    setDraft({ price: row.price, cost: row.cost, sku: row.sku, moq: row.moq })
  }
  const saveEdit = (id: string) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...draft } as VariantRow : r)))
    setEditing(null)
    setDraft({})
    onSave?.(rows)
  }
  const toggle = (id: string) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, active: !r.active } : r)))
  }

  const axesLabel = axes.map(a => a.label).join(' · ')

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="font-semibold flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-maroon-500" /> Full variant editor
        </div>
        <span className="text-[10px] text-slate-400">{axesLabel} · {rows.length} variants</span>
      </div>
      <p className="text-[11px] text-slate-400 mb-3">Select, edit prices, toggle active/inactive and map SKUs for every variant (Color, Size, Material, Plug Type, Bundle Pack).</p>

      <div className="overflow-x-auto rounded-xl border border-glassborder">
        <table className="w-full text-[11px] min-w-[640px]">
          <thead className="bg-navy-900/60 text-slate-400">
            <tr>
              <th className="p-2.5 text-left">Variant</th>
              <th className="p-2.5 text-left">SKU mapping</th>
              <th className="p-2.5 text-right">Cost</th>
              <th className="p-2.5 text-right">Sell price</th>
              <th className="p-2.5 text-center">MOQ</th>
              <th className="p-2.5 text-center">Active</th>
              <th className="p-2.5 text-center">Edit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const isEditing = editing === row.id
              return (
                <tr key={row.id} className={`border-t border-glassborder ${row.active ? '' : 'opacity-50'}`}>
                  <td className="p-2.5 font-semibold text-slate-200 flex items-center gap-1.5">
                    {colorAxis?.options.find(o => o.id === row.id)?.hex && (
                      <span className="w-3 h-3 rounded-full border border-white/30" style={{ background: colorAxis.options.find(o => o.id === row.id)?.hex }} />
                    )}
                    {row.label}
                  </td>
                  <td className="p-2.5">
                    {isEditing ? (
                      <input value={draft.sku ?? row.sku} onChange={e => setDraft(d => ({ ...d, sku: e.target.value }))} className="w-full bg-navy-950/70 border border-glassborder rounded px-2 py-1 text-[10px] outline-none" />
                    ) : (
                      <span className="font-mono text-slate-300">{row.sku}</span>
                    )}
                  </td>
                  <td className="p-2.5 text-right">
                    {isEditing ? (
                      <input type="number" value={draft.cost ?? row.cost} onChange={e => setDraft(d => ({ ...d, cost: Number(e.target.value) }))} className="w-16 bg-navy-950/70 border border-glassborder rounded px-2 py-1 text-[10px] outline-none text-right" />
                    ) : (
                      `$${row.cost.toFixed(2)}`
                    )}
                  </td>
                  <td className="p-2.5 text-right">
                    {isEditing ? (
                      <input type="number" value={draft.price ?? row.price} onChange={e => setDraft(d => ({ ...d, price: Number(e.target.value) }))} className="w-16 bg-navy-950/70 border border-glassborder rounded px-2 py-1 text-[10px] outline-none text-right" />
                    ) : (
                      `$${row.price.toFixed(2)}`
                    )}
                  </td>
                  <td className="p-2.5 text-center">
                    {isEditing ? (
                      <input type="number" value={draft.moq ?? row.moq} onChange={e => setDraft(d => ({ ...d, moq: Number(e.target.value) }))} className="w-12 bg-navy-950/70 border border-glassborder rounded px-2 py-1 text-[10px] outline-none text-center" />
                    ) : (
                      row.moq
                    )}
                  </td>
                  <td className="p-2.5 text-center">
                    <button onClick={() => toggle(row.id)} className={`p-1 rounded ${row.active ? 'text-emerald-400' : 'text-slate-500'}`}>
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </td>
                  <td className="p-2.5 text-center">
                    {isEditing ? (
                      <button onClick={() => saveEdit(row.id)} className="text-emerald-400 hover:text-emerald-300">
                        <Save className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button onClick={() => startEdit(row)} className="text-slate-400 hover:text-white">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 text-[10px] text-slate-500 flex items-center gap-1.5">
        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Changes persist to the product record · {rows.filter(r => r.active).length} active variants
      </div>
    </div>
  )
}