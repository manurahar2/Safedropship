import { useState } from 'react'
import { CheckCircle2, Package, Truck, ShieldCheck, Plus } from 'lucide-react'

export type SupplierProduct = {
  id: string
  title: string
  category: string
  price: number
  stock: number
  moq: number
  zones: string
  days: string
  images: string[]
  supplier: string
  verified: boolean
}

const CATEGORIES = ['Electronics', 'Home & Garden', 'Fashion', 'Beauty', 'Sports', 'Toys', 'Pet Supplies', 'Automotive']

const mockOrders = [
  { id: 'SO-2041', buyer: 'Dropshipper #184', product: 'Wireless Earbuds Pro', qty: 3, total: '$44.70', status: 'Pending' },
  { id: 'SO-2038', buyer: 'Dropshipper #221', product: 'LED Desk Lamp', qty: 12, total: '$143.40', status: 'Shipped' },
  { id: 'SO-2033', buyer: 'Dropshipper #099', product: 'Smart Watch Band', qty: 5, total: '$37.50', status: 'Delivered' },
]

export default function SupplierPortal({ products, onAddProduct }: { products: SupplierProduct[]; onAddProduct: (p: SupplierProduct) => void }) {
  const [tab, setTab] = useState<'register' | 'list' | 'catalog' | 'orders'>('register')
  const [agreed, setAgreed] = useState(false)
  const [registered, setRegistered] = useState(false)
  const [form, setForm] = useState({ title: '', category: CATEGORIES[0], price: '', stock: '', moq: '', zones: '', days: '', images: '' })

  const submitProduct = (e: React.FormEvent) => {
    e.preventDefault()
    const p: SupplierProduct = {
      id: 'sp-' + Date.now(),
      title: form.title,
      category: form.category,
      price: parseFloat(form.price) || 0,
      stock: parseInt(form.stock) || 0,
      moq: parseInt(form.moq) || 1,
      zones: form.zones,
      days: form.days,
      images: form.images.split(',').map(s => s.trim()).filter(Boolean),
      supplier: 'Verified Supplier Co.',
      verified: true,
    }
    onAddProduct(p)
    setForm({ title: '', category: CATEGORIES[0], price: '', stock: '', moq: '', zones: '', days: '', images: '' })
    setTab('catalog')
  }

  const tabs = [
    { id: 'register' as const, label: 'Register & Agreement' },
    { id: 'list' as const, label: 'List New Product' },
    { id: 'catalog' as const, label: 'My Catalog' },
    { id: 'orders' as const, label: 'Dropshipper Orders' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Supplier Portal</h1>
        <p className="text-sm text-slate-400 mt-1">Manufacturer & wholesaler workspace — list products for dropshippers worldwide.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${tab === t.id ? 'bg-maroon-700/20 text-maroon-500 border border-maroon-600/40' : 'border border-glassborder text-slate-300 hover:bg-white/5'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'register' && (
        <div className="glass-card rounded-2xl p-6 max-w-2xl">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-6 h-6 text-maroon-500" />
            <h2 className="text-lg font-semibold">Become a Verified Supplier</h2>
          </div>
          <p className="text-sm text-slate-300 mb-4">Accept the 5-Point Mutual Safety Agreement to get the "Direct Verified Supplier" badge on your products.</p>
          <ul className="space-y-2 text-sm text-slate-300 mb-5">
            {['Accurate stock & price sync within 15 min', 'Ship within declared shipping days', 'Provide tracking numbers for every order', 'Honor MOQ and wholesale tier pricing', 'No counterfeit or prohibited items'].map((p, i) => (
              <li key={i} className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" />{p}</li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-sm text-slate-300 mb-5 cursor-pointer">
            <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="accent-maroon-600" />
            I accept the 5-Point Mutual Safety Agreement
          </label>
          <button disabled={!agreed} onClick={() => setRegistered(true)}
            className="maroon-btn text-white font-semibold px-6 py-2.5 rounded-lg transition disabled:opacity-40">
            {registered ? 'Registered ✓' : 'Register as Verified Supplier'}
          </button>
          {registered && <p className="text-xs text-emerald-400 mt-3">You are now a Verified Supplier. Your products will carry the Direct Verified Supplier badge.</p>}
        </div>
      )}

      {tab === 'list' && (
        <form onSubmit={submitProduct} className="glass-card rounded-2xl p-6 max-w-2xl space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2"><Plus className="w-5 h-5 text-maroon-500" /> List New Product</h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Title</label>
            <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="Product title" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Category</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm">
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Wholesale Tier Price (USD)</label>
              <input required type="number" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="9.90" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Stock Qty</label>
              <input required type="number" value={form.stock} onChange={e => setForm(f => ({ ...f, stock: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="500" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">MOQ</label>
              <input required type="number" value={form.moq} onChange={e => setForm(f => ({ ...f, moq: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="1" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Shipping Zones</label>
              <input required value={form.zones} onChange={e => setForm(f => ({ ...f, zones: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="US, UK, EU, CA" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Shipping Days</label>
              <input required value={form.days} onChange={e => setForm(f => ({ ...f, days: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="3-7 days" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Product Image URLs (comma separated)</label>
            <input value={form.images} onChange={e => setForm(f => ({ ...f, images: e.target.value }))} className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm" placeholder="https://..." />
          </div>
          <button type="submit" className="maroon-btn text-white font-semibold px-6 py-2.5 rounded-lg transition">Publish to Marketplace</button>
        </form>
      )}

      {tab === 'catalog' && (
        <div className="glass-card rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><Package className="w-5 h-5 text-maroon-500" /> My Catalog ({products.length})</h2>
          {products.length === 0 ? (
            <p className="text-sm text-slate-400">No products listed yet. Use "List New Product".</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-400 border-b border-glassborder">
                    <th className="py-2 pr-4">Title</th><th className="py-2 pr-4">Category</th><th className="py-2 pr-4">Price</th><th className="py-2 pr-4">Stock</th><th className="py-2 pr-4">MOQ</th><th className="py-2 pr-4">Zones</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(p => (
                    <tr key={p.id} className="border-b border-glassborder/40">
                      <td className="py-2 pr-4 font-medium">{p.title}</td>
                      <td className="py-2 pr-4 text-slate-400">{p.category}</td>
                      <td className="py-2 pr-4">${p.price.toFixed(2)}</td>
                      <td className="py-2 pr-4">{p.stock}</td>
                      <td className="py-2 pr-4">{p.moq}</td>
                      <td className="py-2 pr-4 text-slate-400">{p.zones}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="glass-card rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><Truck className="w-5 h-5 text-maroon-500" /> Incoming Dropshipper Orders</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                                  <tr className="text-left text-slate-400 border-b border-glassborder">
                    <th className="py-2 pr-4">Order</th><th className="py-2 pr-4">Buyer</th><th className="py-2 pr-4">Product</th><th className="py-2 pr-4">Qty</th><th className="py-2 pr-4">Total</th><th className="py-2 pr-4">Protection</th><th className="py-2 pr-4">Status</th>
                  </tr>
              </thead>
              <tbody>
                {mockOrders.map(o => (
                  <tr key={o.id} className="border-b border-glassborder/40">
                    <td className="py-2 pr-4 font-medium">{o.id}</td>
                    <td className="py-2 pr-4 text-slate-400">{o.buyer}</td>
                    <td className="py-2 pr-4">{o.product}</td>
                    <td className="py-2 pr-4">{o.qty}</td>
                    <td className="py-2 pr-4">{o.total}</td>
                    <td className="py-2 pr-4"><span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30"><ShieldCheck className="w-3 h-3" /> Verified Buyer & Escrow</span></td>
                    <td className="py-2 pr-4"><span className={`px-2 py-0.5 rounded-full text-xs ${o.status === 'Delivered' ? 'bg-emerald-500/20 text-emerald-400' : o.status === 'Shipped' ? 'bg-slateblue-500/20 text-slateblue-500' : 'bg-amber-500/20 text-amber-400'}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}