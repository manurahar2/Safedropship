import { useState } from 'react'
import { Search, Download, ShieldCheck, Store } from 'lucide-react'
import type { SupplierProduct } from './SupplierPortal'

const SALES_TARGETS = ['Amazon US', 'Shopify Store', 'eBay UK', 'Etsy Shop', 'Flipkart']

export default function FindProducts({ products }: { products: SupplierProduct[] }) {
  const [q, setQ] = useState('')
  const [imported, setImported] = useState<Record<string, string>>({})
  const [target, setTarget] = useState('Amazon US')

  const filtered = products.filter(p => p.title.toLowerCase().includes(q.toLowerCase()) || p.category.toLowerCase().includes(q.toLowerCase()))

  const importProduct = (p: SupplierProduct) => {
    setImported(prev => ({ ...prev, [p.id]: target }))
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Find Products</h1>
        <p className="text-sm text-slate-400 mt-1">Source from AliExpress, CJ Dropshipping and Direct Verified Suppliers — import to any channel in 1 click.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search products or categories..." className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" />
        </div>
        <select value={target} onChange={e => setTarget(e.target.value)} className="px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm">
          {SALES_TARGETS.map(t => <option key={t}>{t}</option>)}
        </select>
      </div>

      {products.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-slate-400 text-sm">No supplier-listed products yet. Switch to Supplier Portal Mode and list a product — it will appear here with a Direct Verified Supplier badge.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(p => (
            <div key={p.id} className="glass-card rounded-xl p-5 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                {p.verified && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                    <ShieldCheck className="w-3 h-3" /> Direct Verified Supplier
                  </span>
                )}
              </div>
              <div className="font-semibold mb-1">{p.title}</div>
              <div className="text-xs text-slate-400 mb-3">{p.category} · {p.supplier}</div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 mb-4">
                <div>Wholesale: <span className="font-semibold text-white">${p.price.toFixed(2)}</span></div>
                <div>Stock: <span className="font-semibold text-white">{p.stock}</span></div>
                <div>MOQ: <span className="font-semibold text-white">{p.moq}</span></div>
                <div>Ship: <span className="font-semibold text-white">{p.days}</span></div>
              </div>
              <div className="text-xs text-slate-400 mb-4">Zones: {p.zones}</div>
              {imported[p.id] ? (
                <div className="mt-auto flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                  <Store className="w-4 h-4" /> Imported to {imported[p.id]}
                </div>
              ) : (
                <button onClick={() => importProduct(p)} className="mt-auto w-full maroon-btn text-white text-sm font-semibold py-2.5 rounded-lg transition flex items-center justify-center gap-2">
                  <Download className="w-4 h-4" /> Import to {target}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}