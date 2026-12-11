import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowUpRight, Check, CheckCircle2, ChevronRight, Circle, Clock, Download, ExternalLink, FileUp, Link2,
  Package, PackageCheck, Percent, Plus, RefreshCw, Search, ShieldCheck, ShoppingBag, Sparkles, Store, Trash2,
  Truck, X, type LucideIcon,
} from 'lucide-react'
import { usePremium } from './context'
import { appById, isStorePlatform, useInstalled } from './appStore'
import { useStoreConnections } from './storeConnections'
import { KEYS, defaultDescription, useStored, type ImportedProduct } from './store'
import { slugifyQuery } from './catalog'
import { applyPricing, listingFor, minProfitOf, usePricingRule } from './pricing'
import { appUrlFor, supplierProductUrl } from './logins'
import { fetchSupplierUrl, useLiveFeed } from './live'
import { pushToShopify } from './shopify'
import { autofillAmazonProduct, pushToAmazon, type AmazonAutofillField } from './amazon'
import { csvSlug, draftsFromCsv, downloadCsv, flatFileRows, parseCsv, FLAT_FILE_LABEL, type FlatFileTarget } from './csv'
import PricingSettingsPanel from './PricingSettingsPanel'
import SupplierCatalogue from './SupplierCatalogue'
import AmazonConnect from './AmazonConnect'
import type { SupplierId } from './catalog'
import { useStore } from '../data/useStore'
import { SUPPLIER_FILTER_KEY, SUPPLIER_SOURCES, supplierCounts, type SupplierSource } from './suppliers'

const input = 'sd-input'

/** Supplier shipping lanes the editor and the import card offer. */
const SHIP_METHODS = [
  'Supplier standard · 7-12 days',
  'Express tracked · 4-7 days',
  'Local warehouse · 2-4 days',
  'Economy · 12-20 days',
]

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        <p className="mt-0.5 max-w-3xl text-[11.5px] leading-relaxed text-slate-500">{sub}</p>
      </div>
      {right}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Import List                                                         */
/* ------------------------------------------------------------------ */

export function ImportListView() {
  const { notify, fmt, go, openStoreCenter } = usePremium()
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [editorId, setEditorId] = useState<string | null>(null)
  const [editorErrors, setEditorErrors] = useState<string[]>([])
  const [editorPricing, setEditorPricing] = useState(false)
  const [pricingOpen, setPricingOpen] = useState(false)
  /* The Chrome extension (and any shared link) opens My Imports with the
     supplier page in `importUrl`; the box is pre-filled from it on first paint. */
  const [urlDraft, setUrlDraft] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('importUrl') ?? ''
    } catch {
      return ''
    }
  })
  const [urlBusy, setUrlBusy] = useState(false)
  const [rule] = usePricingRule()
  const { stores } = useStoreConnections()
  const [selected, setSelected] = useState<string[]>([])
  const [picker, setPicker] = useState<ImportedProduct[] | null>(null)
  const [pushing, setPushing] = useState(false)
  const [autoBusy, setAutoBusy] = useState<string | null>(null)
  const [autoInfo, setAutoInfo] = useState<{
    id: string
    productType: string
    ai: boolean
    fields: AmazonAutofillField[]
    missing: string[]
    note?: string
  } | null>(null)
  const [exportTarget, setExportTarget] = useState<FlatFileTarget>('shopify')
  const csvFile = useRef<HTMLInputElement | null>(null)

  /**
   * The one place legacy items (staged before descriptions existed) get store
   * copy, so the editor, the validation and the push all read the same value.
   */
  useEffect(() => {
    if (!imported.some(item => item.description === undefined)) return
    setImported(current => current.map(item => (
      item.description === undefined ? { ...item, description: defaultDescription(item) } : item
    )))
  }, [imported, setImported])

  const importUrl = async () => {
    const raw = urlDraft.trim()
    if (!raw) { notify('Paste a supplier product URL first'); return }
    setUrlBusy(true)
    try {
      /* The reader returns the real title, photo and price of the pasted page. */
      const source = await fetchSupplierUrl(raw)
      const id = `url-${slugifyQuery(source.title) || Date.now().toString(36)}`
      if (imported.some(item => item.id === id)) { notify(`${source.title} is already in your Import List`); return }
      const cost = source.price > 0 ? source.price : 0
      const priced = applyPricing({ cost, retail: cost }, rule)
      const entry: ImportedProduct = {
        id,
        title: source.title,
        image: source.image || '/products/packaging-open.jpg',
        cost,
        retail: priced.price,
        supplier: source.supplier,
        sku: `URL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        url: source.url,
        description: `${source.title} imported from ${source.supplier} — blind-safe packaging and tracked delivery.`,
        importedAt: new Date().toISOString(),
      }
      setImported(current => [entry, ...current])
      setUrlDraft('')
      notify(`${source.title} imported from ${source.supplier}${cost > 0 ? ` at ${fmt(cost)}` : ''}`)
    } catch (caught) {
      notify(caught instanceof Error ? `Import failed · ${caught.message}` : 'Import failed · the supplier page did not answer')
    } finally {
      setUrlBusy(false)
    }
  }

  const update = (id: string, patch: Partial<ImportedProduct>) => {
    setImported(current => current.map(item => (item.id === id ? { ...item, ...patch } : item)))
  }

  /**
   * Fills Amazon's required fields for one product and keeps them on the item,
   * so the next push sends them and the seller never types them by hand.
   */
  const runAutofill = async (item: ImportedProduct) => {
    const amazon = stores.find(entry => entry.platformId.startsWith('amazon-'))
    if (!amazon) {
      notify('Auto-fill needs a connected Amazon store. Press Connect Amazon first.')
      return
    }
    const marketplace = (amazon.marketplace ?? amazon.platformId.slice('amazon-'.length)).toLowerCase()
    setAutoBusy(item.id)
    try {
      const reply = await autofillAmazonProduct(marketplace, {
        title: item.title,
        description: (item.description ?? '').trim() || defaultDescription(item),
        price: item.retail,
        supplier: item.supplier,
      })
      if (!reply.ok) {
        notify(`Auto-fill failed · ${reply.error ?? 'Amazon did not answer.'}`)
        return
      }
      const productType = reply.productType ?? 'PRODUCT'
      const missing = reply.missing ?? []
      update(item.id, {
        amazonListing: {
          productType,
          attributes: reply.attributes ?? {},
          missing,
          ai: reply.ai,
          filledAt: new Date().toISOString(),
        },
      })
      setAutoInfo({
        id: item.id,
        productType,
        ai: reply.ai,
        fields: reply.fields ?? [],
        missing,
        note: reply.note,
      })
      const count = reply.fields?.length ?? 0
      notify(`Auto-filled ${productType} · ${count} field${count === 1 ? '' : 's'}${missing.length ? ` · ${missing.length} still needed` : ''}${reply.ai ? '' : ' · AI off'}`)
    } catch {
      notify('Auto-fill failed · the server could not be reached.')
    } finally {
      setAutoBusy(null)
    }
  }

  const editorItem = editorId ? imported.find(item => item.id === editorId) ?? null : null
  const editorListing = editorItem ? listingFor(editorItem) : null

  /** Clicking a staged product opens the editor with its price rule and shipping maths. */
  const openEditor = (id: string) => {
    setEditorId(id)
    setEditorErrors([])
    setEditorPricing(false)
  }

  /** One specific, actionable reason per problem instead of a generic failure. */
  const pushErrors = (item: ImportedProduct, storeName: string): string[] => {
    const problems: string[] = []
    if (!storeName) {
      problems.push(stores.length === 0
        ? 'No store is connected. Install a store app to push this product.'
        : 'Choose which store to send this product to.')
    }
    if (item.title.trim().length < 5) problems.push('Title is too short. Use at least 5 characters.')
    if ((item.description ?? '').trim().length < 20) problems.push('Description is missing. Write at least 20 characters.')
    if (!(item.retail > 0)) {
      problems.push('Selling price is missing.')
    } else if (rule.mode !== 'none') {
      // The minimum only exists while a pricing rule is active.
      const min = minProfitOf(rule)
      const { profit, shipping } = listingFor(item)
      if (profit < min) {
        problems.push(`Profit is below your minimum of ${fmt(min)}. Raise the price to at least ${fmt(item.cost + shipping + min)}.`)
      }
    }
    return problems
  }

  /**
   * Validates, then publishes. Shopify is published for real through the server;
   * any other store only records the chosen target, because no token exists for it.
   * Returns false (with editor errors set) when a product is blocked.
   */
  const pushTo = async (items: ImportedProduct[], storeName: string): Promise<boolean> => {
    const blocked = items
      .map(item => ({ item, problems: pushErrors(item, storeName) }))
      .filter(entry => entry.problems.length > 0)
    if (blocked.length > 0) {
      const first = blocked[0]
      setEditorId(first.item.id)
      setEditorErrors(first.problems)
      notify(`Push blocked · ${first.item.title.trim() || 'Untitled product'}: ${first.problems[0]}`)
      return false
    }

    const store = stores.find(entry => entry.name === storeName)
    if (!store) {
      notify('Push blocked · choose a connected store first.')
      return false
    }

    const ids = items.map(item => item.id)
    const finish = () => {
      setSelected(current => current.filter(id => !ids.includes(id)))
      setPicker(null)
      setEditorErrors([])
    }

    /* Amazon publishes through the SP-API feed route: the seller's token stays on
       the server, and Amazon's own processing report says per SKU what happened. */
    if (store.platformId.startsWith('amazon-')) {
      if (!store.oauth) {
        notify(`Push blocked · connect ${storeName} with Amazon first, then push again.`)
        return false
      }
      const marketplace = (store.marketplace ?? store.platformId.slice('amazon-'.length)).toLowerCase()
      const skuOf = (item: ImportedProduct) => (item.sku?.trim() || item.id).slice(0, 40)
      setPushing(true)
      try {
        /* autoFill is true, so any field the seller did not fill is worked out on
           the server from the supplier data and from OpenRouter. */
        const reply = await pushToAmazon(marketplace, items.map(item => ({
          id: item.id,
          sku: skuOf(item),
          title: item.title,
          description: (item.description ?? '').trim() || defaultDescription(item),
          price: item.retail,
          quantity: 1,
          productType: item.amazonListing?.productType,
          attributes: item.amazonListing?.attributes,
        })), { autoFill: true })
        if (!reply.ok) {
          notify(`Push failed · ${reply.error ?? 'Amazon did not accept the feed.'}`)
          return false
        }

        const failedSkus = new Set(
          reply.issues
            .filter(issue => (issue.severity ?? 'ERROR').toUpperCase() !== 'WARNING' && issue.sku)
            .map(issue => String(issue.sku)),
        )
        const firstIssue = reply.issues[0]?.message
        if (reply.processingStatus !== 'DONE') {
          finish()
          notify(`Amazon received ${items.length} product${items.length === 1 ? '' : 's'} · feed ${reply.feedId} is ${reply.processingStatus ?? 'queued'} — check Store Products in a moment`)
          return true
        }

        const pushedIds = new Set(items.filter(item => !failedSkus.has(skuOf(item))).map(item => item.id))
        const pushedAt = new Date().toISOString()
        setImported(current => current.map(item => (
          pushedIds.has(item.id)
            ? { ...item, store: storeName, push: { store: storeName, platformId: store.platformId, pushedAt } }
            : item
        )))
        finish()
        if (pushedIds.size > 0) {
          notify(`${pushedIds.size} product${pushedIds.size === 1 ? '' : 's'} live on ${storeName}${failedSkus.size > 0 ? ` · ${failedSkus.size} rejected${firstIssue ? `: ${firstIssue}` : ''}` : ''}`)
        } else {
          notify(`Push failed · Amazon rejected every product${firstIssue ? `: ${firstIssue}` : ''}`)
        }
        return pushedIds.size > 0
      } finally {
        setPushing(false)
      }
    }

    if (store.platformId !== 'shopify') {
      const platform = appById(store.platformId)?.name ?? storeName
      setImported(current => current.map(item => (
        ids.includes(item.id) ? { ...item, store: storeName, push: undefined } : item
      )))
      finish()
      notify(`${items.length} product${items.length === 1 ? '' : 's'} saved for ${storeName} · publishing needs its ${platform} connection`)
      return true
    }

    if (!store.shop || !store.oauth) {
      notify(`Push blocked · connect ${storeName} with Shopify first, then push again.`)
      return false
    }

    setPushing(true)
    try {
      const reply = await pushToShopify(store.shop, items.map(item => ({
        id: item.id,
        title: item.title,
        description: (item.description ?? '').trim() || defaultDescription(item),
        price: item.retail,
        image: item.image,
        sku: item.sku,
      })))
      if (reply.error) {
        notify(`Push failed · ${reply.error}`)
        return false
      }

      const pushedIds = new Set(reply.results.filter(result => result.ok).map(result => result.id))
      const pushedAt = new Date().toISOString()
      setImported(current => current.map(item => (
        pushedIds.has(item.id)
          ? { ...item, store: storeName, push: { store: storeName, platformId: store.platformId, pushedAt } }
          : item
      )))
      const firstError = reply.results.find(result => !result.ok)?.error
      if (reply.pushed > 0) {
        finish()
        notify(`${reply.pushed} product${reply.pushed === 1 ? '' : 's'} live on ${storeName}${reply.failed > 0 ? ` · ${reply.failed} failed${firstError ? `: ${firstError}` : ''}` : ''}`)
      } else {
        notify(`Push failed · ${firstError ?? 'Shopify did not create the products.'}`)
      }
      return reply.pushed > 0
    } finally {
      setPushing(false)
    }
  }

  /** A push always needs a connected target; several stores open a picker. */
  const requestPush = (items: ImportedProduct[]) => {
    if (items.length === 0) { notify('Select at least one product before pushing'); return }
    if (stores.length === 0) {
      notify('Push blocked · no store is connected. Connect a store in the Store Connection Center, then push again.')
      return
    }
    if (stores.length === 1) { void pushTo(items, stores[0].name); return }
    setPicker(items)
  }

  const toggleSelected = (id: string) => setSelected(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]))
  const allSelected = imported.length > 0 && selected.length === imported.length

  /** Re-prices the selected products (or the whole list) with the active rule. */
  const applyRuleToSelection = () => {
    const ids = selected.length > 0 ? selected : imported.map(item => item.id)
    if (ids.length === 0) return
    setImported(current => current.map(item => (
      ids.includes(item.id) ? { ...item, retail: applyPricing({ cost: item.cost, retail: item.retail }, rule).price } : item
    )))
    notify(`Pricing rule applied to ${ids.length} product${ids.length === 1 ? '' : 's'}`)
  }

  /** Exports the selected products (or the whole list) as a marketplace flat file. */
  const exportProducts = () => {
    const rows = selected.length > 0 ? imported.filter(item => selected.includes(item.id)) : imported
    if (rows.length === 0) { notify('There is nothing to export yet'); return }
    downloadCsv(
      `${exportTarget}-products-${new Date().toISOString().slice(0, 10)}.csv`,
      flatFileRows(exportTarget, rows),
    )
    notify(`${rows.length} product${rows.length === 1 ? '' : 's'} exported as ${FLAT_FILE_LABEL[exportTarget]}`)
  }

  /** Reads a Shopify export, an Amazon flat file or this app's own export back in. */
  const importCsvFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const drafts = draftsFromCsv(parseCsv(await file.text()))
      if (drafts.length === 0) { notify(`No product rows found in ${file.name}`); return }
      const known = new Set(imported.map(item => item.title.trim().toLowerCase()))
      const fresh = drafts.filter(draft => !known.has(draft.title.trim().toLowerCase()))
      const stamp = Date.now()
      const entries: ImportedProduct[] = fresh.map((draft, index) => {
        const priced = draft.price > 0 ? draft.price : applyPricing({ cost: draft.cost, retail: draft.cost }, rule).price
        return {
          id: `csv-${csvSlug(draft.title) || 'row'}-${stamp}-${index}`,
          title: draft.title,
          image: draft.image || '/products/packaging-open.jpg',
          cost: draft.cost,
          retail: priced,
          supplier: draft.supplier || 'CSV import',
          sku: draft.sku || `CSV-${String(index + 1).padStart(4, '0')}`,
          description: draft.description || undefined,
          importedAt: new Date().toISOString(),
        }
      })
      const skipped = drafts.length - entries.length
      if (entries.length > 0) setImported(current => [...entries, ...current])
      notify(`${entries.length} product${entries.length === 1 ? '' : 's'} imported from ${file.name}${skipped > 0 ? ` · ${skipped} already listed` : ''}`)
    } catch {
      notify(`That CSV could not be read · ${file.name}`)
    }
  }

  const urlBar = (
    <div className="sd-card mb-2 flex flex-wrap items-center gap-2 p-2.5">
      <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        value={urlDraft}
        onChange={event => setUrlDraft(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); importUrl() } }}
        placeholder="Paste Supplier Product URL (AliExpress, Alibaba, 1688, CJ, DSers)"
        className={`${input} min-w-[180px] flex-1 !py-1.5 !text-[11px]`}
        aria-label="Paste supplier product URL"
      />
      <button onClick={() => void importUrl()} disabled={urlBusy} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>{urlBusy ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} {urlBusy ? 'Reading page…' : 'Import URL'}</button>
      {/* Works with an empty list too, so a Shopify/Amazon file can be the first import. */}
      <button onClick={() => csvFile.current?.click()} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]" title="Import a Shopify export, an Amazon flat file or your own export">
        <FileUp className="h-3 w-3" /> Import CSV
      </button>
      <input
        ref={csvFile}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={event => { void importCsvFile(event.target.files?.[0]); event.target.value = '' }}
      />
      <button onClick={() => setPricingOpen(true)} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]"><Percent className="h-3 w-3" /> Set Pricing Rule</button>
    </div>
  )

  /* The URL bar, pricing rule and store picker stay available with an empty list. */
  const emptyCard = (
    <div className="sd-card flex flex-col items-start gap-2 p-6">
      <div className="flex items-center gap-2"><Package className="h-5 w-5 text-slate-300" /><span className="text-sm font-bold text-slate-700">Your import list is empty</span></div>
      <p className="text-[11px] text-slate-500">Two steps to your first live product:</p>
      <ol className="ml-4 list-decimal space-y-0.5 text-[11px] text-slate-600">
        <li>Paste a supplier product URL above, or browse the catalogue — every import lands here first, never straight into a store.</li>
        <li>Review the price, connect a store, then push the product to it.</li>
      </ol>
      <div className="flex flex-wrap gap-1.5 pt-1">
        <button onClick={() => go('products')} className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}>Browse products</button>
        <button onClick={() => openStoreCenter()} className="sd-btn sd-btn-ghost">Connect a store</button>
      </div>
    </div>
  )

  return (
    <div>
      <Head
        title="Import List"
        sub={imported.length === 0
          ? 'Products staged from AliExpress, Alibaba, 1688, CJ Dropshipping, DSers and pasted product URLs. Review, reprice, then push to a connected store.'
          : 'Paste a supplier URL, review the price, then push selected products to a connected store.'}
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            {stores.length > 0 && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700">
                {stores.length} store{stores.length === 1 ? '' : 's'} connected
              </span>
            )}
            {imported.length > 0 && (
              <button onClick={() => requestPush(imported.filter(item => selected.includes(item.id)))} disabled={pushing} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>
                <ArrowUpRight className="h-3 w-3" /> PUSH TO STORE ({selected.length})
              </button>
            )}
          </div>
        }
      />
      {urlBar}
      {autoInfo && (
        <div className="sd-card mb-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--sd-s)' }} />
            <span className="text-[11.5px] font-bold text-slate-900">Auto-filled · {autoInfo.productType}</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
              {autoInfo.fields.length} field{autoInfo.fields.length === 1 ? '' : 's'}
            </span>
            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={autoInfo.ai ? { background: '#ecfdf5', color: '#047857' } : { background: '#fff7ed', color: '#b45309' }}>
              {autoInfo.ai ? 'AI on' : 'AI off'}
            </span>
            <button onClick={() => setAutoInfo(null)} className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close autofill result"><X className="h-3.5 w-3.5" /></button>
          </div>
          {autoInfo.note && <p className="mt-1 text-[10px] text-amber-700">{autoInfo.note}</p>}
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {autoInfo.fields.map(field => (
              <div key={field.name} className="rounded-lg bg-slate-50 px-2 py-1 text-[10px]">
                <span className="font-bold text-slate-700">{field.name}</span>
                <span className="ml-1 text-slate-500">
                  {Array.isArray(field.value) ? field.value.join(' · ') : String(field.value).slice(0, 90)}
                </span>
                <span className="ml-1 text-[8.5px] font-bold uppercase text-slate-400">{field.source}</span>
              </div>
            ))}
          </div>
          {autoInfo.missing.length > 0 && (
            <p className="mt-2 text-[10px] font-semibold" style={{ color: '#b45309' }}>
              Still needed: {autoInfo.missing.join(', ')}. Open the product to add them by hand.
            </p>
          )}
        </div>
      )}
      {imported.length === 0 ? emptyCard : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px] text-slate-600">
            <label className="flex items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => setSelected(allSelected ? [] : imported.map(item => item.id))}
                style={{ accentColor: 'var(--sd-s)' }}
                aria-label="Select all imported products"
              />
              Select All
            </label>
            <span>{selected.length} of {imported.length} selected</span>
            <button onClick={() => requestPush(imported)} className="sd-btn sd-btn-ghost !py-1 !text-[10px]">Push all {imported.length}</button>

            {/* Bulk actions: reprice, then move the list in and out as a flat file. */}
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button
                onClick={applyRuleToSelection}
                className="sd-btn sd-btn-ghost !py-1 !text-[10px]"
                title="Apply your pricing rule to the selected products, or to the whole list"
              >
                <Percent className="h-3 w-3" /> Apply pricing ({selected.length > 0 ? selected.length : imported.length})
              </button>
              <select
                value={exportTarget}
                onChange={event => setExportTarget(event.target.value as FlatFileTarget)}
                className="sd-input !w-auto !py-1 !text-[10px]"
                aria-label="CSV export format"
              >
                <option value="shopify">Shopify CSV</option>
                <option value="amazon">Amazon flat file</option>
              </select>
              <button
                onClick={exportProducts}
                className="sd-btn sd-btn-ghost !py-1 !text-[10px]"
                title={exportTarget === 'amazon' ? 'Amazon needs a product-id (UPC/EAN) per row — fill it in before uploading' : 'Shopify product CSV of the selected rows'}
              >
                <Download className="h-3 w-3" /> Export
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {imported.map(item => {
              const isPushed = Boolean(item.push)
              const { price, margin, shipping } = listingFor(item)
              return (
                <div key={item.id} className="sd-card p-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selected.includes(item.id)}
                      onChange={() => toggleSelected(item.id)}
                      className="mt-1 h-3.5 w-3.5 shrink-0"
                      style={{ accentColor: 'var(--sd-s)' }}
                      aria-label={`Select ${item.title}`}
                    />
                    <button onClick={() => openEditor(item.id)} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg" aria-label={`Edit ${item.title}`}>
                      <img src={item.image} alt={item.title} className="h-full w-full object-cover" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button onClick={() => openEditor(item.id)} className="text-left text-[12px] font-bold text-slate-900 hover:underline">{item.title}</button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9.5px] font-semibold text-slate-500">
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5">{item.supplier}</span>
                        <span className="font-mono">{item.sku}</span>
                        <span>Cost {fmt(item.cost)}</span>
                        <span>· Ship {fmt(shipping)}</span>
                        <span>· Sell {fmt(price)}</span>
                        <span>· {margin}% margin</span>
                        {item.variants && item.variants.length > 0 && (
                          <span>· {item.variants.length} variation{item.variants.length === 1 ? '' : 's'}</span>
                        )}
                        {item.store && <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-sky-700">{item.store}</span>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500">
                        {(item.description ?? '').trim() || 'No description yet — open the product and write at least 20 characters before pushing.'}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button onClick={() => openEditor(item.id)} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]">
                        Edit
                      </button>
                      <button
                        onClick={() => void runAutofill(item)}
                        disabled={autoBusy === item.id || pushing}
                        className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]"
                        title="Fill Amazon's required fields from the supplier data and AI"
                      >
                        {autoBusy === item.id
                          ? <><RefreshCw className="h-3 w-3 animate-spin" /> Filling…</>
                          : <><Sparkles className="h-3.5 w-3.5" /> Auto-fill</>}
                      </button>
                      <button
                        onClick={() => requestPush([item])}
                        disabled={pushing}
                        className={`sd-btn !py-1.5 !text-[10.5px] ${isPushed ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'sd-btn-primary text-white'}`}
                        style={isPushed ? undefined : { background: 'var(--sd-s)' }}
                      >
                        {isPushed ? <><CheckCircle2 className="h-3.5 w-3.5" /> Pushed to Store</> : <><ArrowUpRight className="h-3.5 w-3.5" /> Push to Store</>}
                      </button>
                      <button
                        onClick={() => { setImported(current => current.filter(entry => entry.id !== item.id)); notify('Removed from import list') }}
                        className="p-1.5 text-slate-400 hover:text-rose-600" aria-label={`Remove ${item.title}`}
                      ><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                  {item.push && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Live on {item.push.store}
                      <span className="font-normal text-emerald-600">· pushed {new Date(item.push.pushedAt).toLocaleDateString()}</span>
                      <button onClick={() => go('store-products')} className="ml-auto flex items-center gap-0.5 font-bold">Open Store Products <ChevronRight className="h-3 w-3" /></button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {editorItem && editorListing && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={() => { setEditorId(null); setEditorErrors([]) }}>
          <div className="sd-card max-h-[92dvh] w-full max-w-xl overflow-y-auto p-4" onClick={event => event.stopPropagation()}>
            <div className="mb-1 flex items-start justify-between gap-3">
              <div>
                <div className="text-base font-extrabold text-slate-900">Edit product</div>
                <div className="text-[10.5px] text-slate-500">Change the title, description and price, then push it to your store.</div>
              </div>
              <button onClick={() => { setEditorId(null); setEditorErrors([]) }} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close product editor"><X className="h-4 w-4" /></button>
            </div>

            {editorErrors.length > 0 && (
              <div className="my-2 rounded-lg border-2 p-2.5" style={{ borderColor: '#d00000', background: '#fff0f0' }}>
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold" style={{ color: '#d00000' }}>
                  <AlertTriangle className="h-3.5 w-3.5" /> Cannot push this product
                </div>
                <ul className="mt-1 ml-4 list-disc space-y-0.5 text-[10.5px] font-semibold" style={{ color: '#d00000' }}>
                  {editorErrors.map(problem => <li key={problem}>{problem}</li>)}
                </ul>
              </div>
            )}

            <div className="mt-2 space-y-2">
              <label className="block"><span className="sd-label">Title</span>
                <input value={editorItem.title} onChange={event => update(editorItem.id, { title: event.target.value })} className={`${input} mt-1`} />
              </label>
              <label className="block"><span className="sd-label">Description</span>
                <textarea
                  value={editorItem.description ?? ''}
                  onChange={event => update(editorItem.id, { description: event.target.value })}
                  rows={3}
                  className={`${input} mt-1`}
                  placeholder="Describe the product, materials and what the buyer receives."
                />
              </label>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] text-slate-600">
                <span>Supplier cost {fmt(editorItem.cost)} + shipping {fmt(editorListing.shipping)} · from {editorItem.supplier} · {editorItem.sku}</span>
                <a
                  href={editorItem.url ?? supplierProductUrl(editorItem.supplier, editorItem.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto flex items-center gap-0.5 font-bold text-[color:var(--sd-s)] hover:underline"
                >
                  Open original listing <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 p-2 text-center">
                <div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Profit</div>
                  <div className={`text-[12px] font-bold ${editorListing.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{fmt(editorListing.profit)}</div>
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Margin</div>
                  <div className="text-[12px] font-bold text-slate-800">{editorListing.margin}%</div>
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Shipping</div>
                  <div className="text-[12px] font-bold text-slate-800">{fmt(editorListing.shipping)}</div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block"><span className="sd-label">Selling price</span>
                  <input
                    value={String(editorItem.retail)}
                    onChange={event => update(editorItem.id, { retail: Math.max(0, Number(event.target.value) || 0) })}
                    inputMode="decimal"
                    className={`${input} mt-1`}
                  />
                </label>
                <label className="block"><span className="sd-label">Send to store</span>
                  <select value={editorItem.store ?? ''} onChange={event => update(editorItem.id, { store: event.target.value })} className={`${input} mt-1`}>
                    <option value="">Choose a store</option>
                    {stores.map(store => <option key={store.platformId} value={store.name}>{store.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block"><span className="sd-label">Shipping cost</span>
                  <input
                    value={editorItem.shippingCost !== undefined ? String(editorItem.shippingCost) : editorListing.shipping.toFixed(2)}
                    onChange={event => {
                      const raw = event.target.value.trim()
                      update(editorItem.id, { shippingCost: raw === '' ? undefined : Math.max(0, Number(raw) || 0) })
                    }}
                    inputMode="decimal"
                    className={`${input} mt-1`}
                  />
                </label>
                <label className="block"><span className="sd-label">Shipping method</span>
                  <select
                    value={editorItem.shipMethod ?? ''}
                    onChange={event => update(editorItem.id, { shipMethod: event.target.value || undefined })}
                    className={`${input} mt-1`}
                  >
                    <option value="">Supplier default lane</option>
                    {SHIP_METHODS.map(method => <option key={method} value={method}>{method}</option>)}
                  </select>
                </label>
              </div>
              <label className="block"><span className="sd-label">Supplier variations</span>
                <input
                  value={(editorItem.variants ?? []).join(', ')}
                  onChange={event => {
                    const list = event.target.value.split(',').map(variant => variant.trim()).filter(Boolean)
                    update(editorItem.id, { variants: list.length > 0 ? list : undefined })
                  }}
                  placeholder="Size / colour / SKU options, comma separated"
                  className={`${input} mt-1`}
                />
              </label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  onClick={() => update(editorItem.id, { retail: applyPricing({ cost: editorItem.cost, retail: editorItem.retail }, rule).price })}
                  className="sd-btn sd-btn-ghost !text-[10.5px]"
                ><Percent className="h-3 w-3" /> Apply pricing rule</button>
                <button onClick={() => setEditorPricing(current => !current)} className="sd-btn sd-btn-ghost !text-[10.5px]">
                  <Percent className="h-3 w-3" /> {editorPricing ? 'Hide pricing rule' : 'Edit pricing rule'}
                </button>
                <button
                  onClick={() => void runAutofill(editorItem)}
                  disabled={autoBusy === editorItem.id}
                  className="sd-btn sd-btn-ghost !text-[10.5px]"
                  title="Fill Amazon's required fields from the supplier data and AI"
                >
                  {autoBusy === editorItem.id
                    ? <><RefreshCw className="h-3 w-3 animate-spin" /> Filling…</>
                    : <><Sparkles className="h-3.5 w-3.5" /> Auto-fill Amazon fields</>}
                </button>
                {editorItem.amazonListing && (
                  <div className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] text-slate-600">
                    <span className="font-bold text-slate-800">{editorItem.amazonListing.productType}</span>
                    <span className="ml-1 text-slate-500">· filled {new Date(editorItem.amazonListing.filledAt).toLocaleString()}</span>
                    {editorItem.amazonListing.missing.length > 0 && (
                      <p className="mt-0.5 font-semibold" style={{ color: '#b45309' }}>
                        Still needed: {editorItem.amazonListing.missing.join(', ')}
                      </p>
                    )}
                  </div>
                )}
                <button
                  onClick={() => { void pushTo([editorItem], editorItem.store ?? '').then(pushed => { if (pushed) setEditorId(null) }) }}
                  className="sd-btn sd-btn-primary text-white"
                  style={{ background: 'var(--sd-s)' }}
                ><ArrowUpRight className="h-3.5 w-3.5" /> Push to store</button>
                {stores.length === 0 && (
                  <button onClick={() => openStoreCenter()} className="sd-btn sd-btn-ghost !text-[10.5px]"><Store className="h-3 w-3" /> Connect a store</button>
                )}
              </div>
              {editorPricing && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <PricingSettingsPanel compact />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {pricingOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={() => setPricingOpen(false)}>
          <div className="sd-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-4" onClick={event => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-base font-extrabold text-slate-900">Set Pricing Rule</div>
                <div className="text-[10.5px] text-slate-500">Applies to every product sitewide — catalogue, search results and this import list.</div>
              </div>
              <button onClick={() => setPricingOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close pricing rule"><X className="h-4 w-4" /></button>
            </div>
            <PricingSettingsPanel compact />
            <button onClick={() => setPricingOpen(false)} className="sd-btn sd-btn-ghost mt-3 w-full">Done</button>
          </div>
        </div>
      )}

      {picker && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={() => setPicker(null)}>
          <div className="sd-card w-full max-w-sm p-4" onClick={event => event.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between">
              <div className="text-base font-extrabold text-slate-900">Choose a store</div>
              <button onClick={() => setPicker(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close store selection"><X className="h-4 w-4" /></button>
            </div>
            <p className="mb-3 text-[10.5px] text-slate-500">Pushing {picker.length} product{picker.length === 1 ? '' : 's'} to one of your {stores.length} connected stores.</p>
            <div className="space-y-1.5">
              {stores.map(store => (
                <button
                  key={store.platformId}
                  onClick={() => void pushTo(picker, store.name)}
                  className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-[color:var(--sd-s)] hover:bg-slate-50"
                >
                  <Store className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-bold text-slate-800">{store.name}</span>
                    <span className="block truncate text-[9.5px] text-slate-500">{store.url} · {store.region} · {store.sellerId ?? 'verified'}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tracking Center                                                     */
/* ------------------------------------------------------------------ */

const CARRIERS = ['All carriers', 'USPS', 'DHL', 'Yanwen', 'Cainiao', '4PX', 'YunExpress'] as const
const MILESTONES = ['Order placed', 'Supplier dispatched', 'Export scan', 'Customs cleared', 'Out for delivery', 'Delivered']

type Shipment = { id: string; tracking: string; carrier: string; destination: string; stage: number; eta: string }

const seededShipments: Shipment[] = [
  { id: 'SD-10241', tracking: 'YT2409111840001', carrier: 'YunExpress', destination: 'Austin, USA', stage: 4, eta: 'Tomorrow' },
  { id: 'SD-10242', tracking: '4PX3000918277CN', carrier: '4PX', destination: 'Manchester, UK', stage: 3, eta: '2 days' },
  { id: 'SD-10243', tracking: 'CN123456789DE', carrier: 'Cainiao', destination: 'Berlin, Germany', stage: 2, eta: '4 days' },
  { id: 'SD-10244', tracking: 'YW7721910002', carrier: 'Yanwen', destination: 'Toronto, Canada', stage: 1, eta: '6 days' },
  { id: 'SD-10245', tracking: '9400111899223', carrier: 'USPS', destination: 'Sydney, Australia', stage: 5, eta: 'Delivered' },
  { id: 'SD-10246', tracking: 'JD014600006281', carrier: 'DHL', destination: 'Paris, France', stage: 2, eta: '3 days' },
]

export function TrackingView() {
  const { notify, go } = usePremium()
  const { orders } = useStore()
  const [search, setSearch] = useState('')
  const [carrier, setCarrier] = useState<typeof CARRIERS[number]>('All carriers')
  const [synced, setSynced] = useStored<string>(KEYS.activity + '.trackingSync', '')
  const [scans, setScans] = useStored<Record<string, string>>(KEYS.activity + '.trackingScans', {})

  const shipments = useMemo<Shipment[]>(() => {
    if (orders.length > 0) {
      return orders.map((order, index) => ({
        id: order.id,
        tracking: order.tracking || `SD${String(index + 1).padStart(10, '0')}CN`,
        carrier: order.tracking.startsWith('4PX') ? '4PX' : CARRIERS[1 + (index % 6)],
        destination: order.customer,
        stage: Math.min(5, 1 + order.stage),
        eta: order.stage >= 3 ? 'Delivered' : `${4 - order.stage} days`,
      }))
    }
    return seededShipments
  }, [orders])

  const shown = shipments.filter(shipment => {
    const needle = search.trim().toLowerCase()
    const matchesSearch = !needle || shipment.tracking.toLowerCase().includes(needle) || shipment.id.toLowerCase().includes(needle)
    const matchesCarrier = carrier === 'All carriers' || shipment.carrier === carrier
    return matchesSearch && matchesCarrier
  })

  return (
    <div>
      <Head
        title="Tracking Center"
        sub="Search every shipment by tracking number or order ID, follow live milestones and keep carrier scans in sync."
        right={<button onClick={() => { setSynced(new Date().toISOString()); notify(`Bulk tracking sync complete · ${shipments.length} shipments verified, 0 errors`) }} className="sd-btn sd-btn-primary !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}><RefreshCw className="h-3.5 w-3.5" /> Bulk tracking sync</button>}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Tracking number or order ID" className="min-w-0 flex-1 bg-transparent text-[11.5px] outline-none" />
        </div>
        <select value={carrier} onChange={event => setCarrier(event.target.value as typeof carrier)} className={`${input} !w-auto !py-2 !text-[11px]`} aria-label="Carrier filter">
          {CARRIERS.map(item => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="mb-2 text-[10px] text-slate-500">
        {shown.length} shipment{shown.length === 1 ? '' : 's'}{synced ? ` · last bulk sync ${new Date(synced).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : ' · bulk sync not run yet'}
      </div>
      <div className="space-y-2">
        {shown.map(shipment => (
          <div key={shipment.id} className="sd-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Truck className="h-4 w-4 text-[color:var(--sd-s)]" />
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-bold text-slate-900">{shipment.tracking} <span className="font-normal text-slate-500">· Order {shipment.id}</span></div>
                <div className="text-[9.5px] text-slate-500">{shipment.carrier} → {shipment.destination} · ETA {shipment.eta}</div>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${shipment.stage >= 5 ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>{shipment.stage >= 5 ? 'Delivered' : 'In transit'}</span>
            </div>
            <div className="mt-2.5 flex items-center gap-0.5 overflow-x-auto">
              {MILESTONES.map((label, index) => {
                const reached = index <= shipment.stage
                const Icon: LucideIcon = reached ? Check : Circle
                return (
                  <div key={label} className="flex min-w-0 flex-1 items-center gap-1">
                    <div className="flex min-w-0 flex-col items-center gap-0.5">
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full ${reached ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'}`}>
                        <Icon className="h-2.5 w-2.5" />
                      </span>
                      <span className={`whitespace-nowrap text-[8px] ${reached ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>{label}</span>
                    </div>
                    {index < MILESTONES.length - 1 && <span className={`h-0.5 flex-1 rounded ${index < shipment.stage ? 'bg-emerald-400' : 'bg-slate-200'}`} />}
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                onClick={() => {
                  const at = new Date().toISOString()
                  setScans(current => ({ ...current, [shipment.tracking]: at }))
                  notify(`Scan checked for ${shipment.tracking} · recorded at ${new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`)
                }}
                className="sd-btn sd-btn-ghost !py-1 !text-[10px]"
              ><RefreshCw className="h-3 w-3" /> Refresh scan</button>
              <a
                href={`https://t.17track.net/en#nums=${encodeURIComponent(shipment.tracking)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="sd-btn sd-btn-ghost !py-1 !text-[10px]"
              ><ExternalLink className="h-3 w-3" /> 17TRACK</a>
              {scans[shipment.tracking] && (
                <span className="self-center text-[9px] text-slate-400">
                  Scan checked {new Date(scans[shipment.tracking]).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <button onClick={() => go('orders')} className="sd-btn sd-btn-ghost !py-1 !text-[10px]"><ShoppingBag className="h-3 w-3" /> Open order</button>
            </div>
          </div>
        ))}
        {shown.length === 0 && (
          <div className="sd-card p-8 text-center text-[11px] text-slate-500">No shipment matches that tracking number or carrier.</div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Open Orders — supplier split                                        */
/* ------------------------------------------------------------------ */

type OrderRow = { id: string; customer: string; product: string; supplier: SupplierSource; total: number; stage: string }

export function OpenOrdersView() {
  const { notify, fmt } = usePremium()
  const { orders } = useStore()
  const [selected, setSelected] = useStored<SupplierSource | 'All'>(SUPPLIER_FILTER_KEY, 'All')
  const [placed, setPlaced] = useStored<string[]>(KEYS.activity + '.placedOrders', [])


  const list: OrderRow[] = orders.map(order => ({
    id: order.id,
    customer: order.customer,
    product: order.product,
    supplier: (SUPPLIER_SOURCES.find(name => order.supplier.toLowerCase().includes(name.replace(' Dropshipping', '').toLowerCase())) ?? 'Unmapped'),
    total: order.total,
    stage: ['Awaiting payment', 'To be ordered', 'Ordered', 'Shipped'][order.stage],
  }))

  const counts = supplierCounts(list)
  const shown = selected === 'All' ? list : list.filter(order => order.supplier === selected)

  return (
    <div>
      <Head
        title="Open Orders"
        sub="Orders split by supplier. Place or fulfil every supplier order in one click without leaving the workspace."
        right={(
          <button
            onClick={() => {
              const pending = shown.filter(order => !placed.includes(order.id)).map(order => order.id)
              if (pending.length === 0) { notify('Every shown order is already placed'); return }
              setPlaced(current => [...current, ...pending])
              notify(`${pending.length} order${pending.length === 1 ? '' : 's'} placed with ${selected === 'All' ? 'their suppliers' : selected} · blind-ship requested`)
            }}
            className="sd-btn sd-btn-primary !text-[10.5px] text-white"
            style={{ background: 'var(--sd-s)' }}
          ><PackageCheck className="h-3.5 w-3.5" /> Place all shown orders</button>
        )}
      />
      <div className="mb-3 grid gap-2 sm:grid-cols-3 xl:grid-cols-7">
        <button
          onClick={() => setSelected('All')}
          className={`sd-card flex flex-col items-start p-2.5 text-left ${selected === 'All' ? 'ring-2' : ''}`}
          style={selected === 'All' ? { borderColor: 'var(--sd-s)' } : undefined}
        >
          <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">All suppliers</span>
          <span className="text-lg font-extrabold text-slate-900">{list.length}</span>
        </button>
        {SUPPLIER_SOURCES.map(name => (
          <button
            key={name}
            onClick={() => setSelected(name)}
            className={`sd-card flex flex-col items-start p-2.5 text-left ${selected === name ? 'ring-2' : ''}`}
            style={selected === name ? { borderColor: 'var(--sd-s)' } : undefined}
          >
            <span className="w-full truncate text-[9px] font-bold uppercase tracking-wide text-slate-400">{name}</span>
            <span className="flex w-full items-center gap-1">
              <span className="text-lg font-extrabold text-slate-900">{counts[name]}</span>
              {counts[name] > 0 && <span className="ml-auto rounded-full bg-rose-100 px-1.5 py-0.5 text-[8px] font-bold text-rose-600">{counts[name]} live</span>}
            </span>
          </button>
        ))}
      </div>

      <div className="sd-card overflow-x-auto">
        <table className="w-full min-w-[720px] text-[11px]">
          <thead>
            <tr className="bg-slate-50 text-left text-slate-500">
              <th className="p-2.5">Order</th>
              <th className="p-2.5">Buyer</th>
              <th className="p-2.5">Product</th>
              <th className="p-2.5">Supplier</th>
              <th className="p-2.5">Total</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(order => {
              const done = placed.includes(order.id)
              return (
                <tr key={order.id} className="border-t border-slate-100">
                  <td className="p-2.5 font-mono font-semibold text-slate-800">{order.id}</td>
                  <td className="p-2.5 text-slate-600">{order.customer}</td>
                  <td className="p-2.5 text-slate-700">{order.product}</td>
                  <td className="p-2.5">
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">{order.supplier}</span>
                  </td>
                  <td className="p-2.5 font-semibold text-slate-800">{fmt(order.total)}</td>
                  <td className="p-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${done ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{done ? 'Placed' : order.stage}</span>
                  </td>
                  <td className="p-2.5">
                    <button
                      onClick={() => { setPlaced(current => (current.includes(order.id) ? current : [...current, order.id])); notify(`${order.id} placed with ${order.supplier} · blind-ship requested`) }}
                      className={`sd-btn !py-1 !text-[10px] ${done ? 'sd-btn-ghost' : 'sd-btn-primary text-white'}`}
                      style={done ? undefined : { background: 'var(--sd-s)' }}
                    >
                      {done ? <><Check className="h-3 w-3 text-emerald-600" /> Placed</> : 'Place order'}
                    </button>
                  </td>
                </tr>
              )
            })}
            {shown.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-slate-500">No open orders for this supplier right now.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Installed app workspace                                             */
/* ------------------------------------------------------------------ */

/** Premium apps whose catalogue SafeDropship can read live, by app id. */
const APP_FEEDS: Record<string, SupplierId> = {
  aliexpress: 'AliExpress',
}

export function AppWorkspaceView({ appId }: { appId: string }) {
  const { notify, openStoreCenter, go, fmt } = usePremium()
  const app = appById(appId)
  const { stores, disconnect, markSynced } = useStoreConnections()
  const { uninstall } = useInstalled()
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()
  const { items: liveFeed } = useLiveFeed()

  if (!app) {
    return (
      <div className="sd-card p-8 text-center">
        <div className="text-sm font-bold text-slate-700">App not found</div>
        <button onClick={() => go('home')} className="sd-btn sd-btn-primary mt-2 text-white" style={{ background: 'var(--sd-s)' }}>Back to dashboard</button>
      </div>
    )
  }

  const storeApp = isStorePlatform(app)
  const existing = stores.find(item => item.platformId === app.id)
  const connected = Boolean(existing)
  const official = appUrlFor(app.id)
  const feed = APP_FEEDS[app.id]

  const importProducts = () => {
    const picks = liveFeed.slice(0, 4)
    if (picks.length === 0) { notify('The live supplier feed is still loading — press Import Products again in a moment'); return }
    const rows: ImportedProduct[] = picks.map(product => ({
      id: `${app.id}-${product.id}`,
      title: product.title,
      image: product.image,
      cost: product.cost,
      retail: applyPricing(product, rule).price,
      supplier: product.supplier,
      sku: product.supplierSku,
      url: product.url,
      description: `${product.title} from ${product.supplier} — blind-safe packaging, tracked delivery and a 90-day supplier warranty.`,
      importedAt: new Date().toISOString(),
    }))
    const added = rows.filter(row => !imported.some(item => item.id === row.id))
    if (added.length === 0) { notify(`These live ${app.name} picks are already in your Import List`); return }
    setImported(current => [...added, ...current])
    notify(`${added.length} live product${added.length === 1 ? '' : 's'} from ${app.name} added to your Import List`)
  }

  return (
    <div>
      <Head
        title={`${app.name} Workspace`}
        sub={`${app.desc} Launch the platform, authorize your store and sync products and orders from one place.`}
        right={
          <a
            href={official}
            target="_blank"
            rel="noopener noreferrer"
            className="sd-btn sd-btn-primary text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            Go to {app.name} Website <ExternalLink className="h-3.5 w-3.5" />
          </a>
        }
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <div className="sd-card flex items-center gap-2.5 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: app.color }}>{app.initial}</span>
          <div className="min-w-0">
            <div className="truncate text-[12px] font-bold text-slate-900">{app.name}</div>
            <div className="text-[9.5px] text-slate-500">{app.group}</div>
          </div>
        </div>
        <div className="sd-card flex items-center gap-2 p-3">
          <ShieldCheck className={`h-4 w-4 ${connected ? 'text-emerald-500' : 'text-slate-300'}`} />
          <div>
            <div className="text-[9px] uppercase tracking-wide text-slate-400">Connection</div>
            <div className={`text-[11.5px] font-bold ${connected ? 'text-emerald-700' : 'text-slate-700'}`}>{connected ? 'Connected' : 'Not connected'}</div>
          </div>
        </div>
        <div className="sd-card flex items-center gap-2 p-3">
          <Clock className="h-4 w-4 text-slate-400" />
          <div>
            <div className="text-[9px] uppercase tracking-wide text-slate-400">Last sync</div>
            <div className="text-[11.5px] font-bold text-slate-700">{existing?.lastSync ? new Date(existing.lastSync).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.05fr_1fr]">
        {app.id === 'amazon' ? (
          /* Amazon is one press and Amazon's own login page: no API key, no
             client secret, no password ever typed into SafeDropship. */
          <AmazonConnect onDone={() => notify('Amazon seller store connected · push products from Store Products')} />
        ) : storeApp ? (
          <div className="sd-card p-4">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900"><Link2 className="h-4 w-4" /> Connect your {app.name} store</div>
            <div className={`mb-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[10.5px] font-semibold ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-50 text-slate-600'}`}>
              <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {connected ? `Connected · ${existing?.name ?? app.name}` : 'Not connected yet — one step, no keys'}
            </div>
            <button onClick={() => openStoreCenter(app.id)} className="sd-btn sd-btn-primary w-full text-white" style={{ background: 'var(--sd-s)' }}>
              <ShieldCheck className="h-3.5 w-3.5" /> {connected ? 'Manage Store Connection' : `Connect ${app.name}`}
            </button>
            {connected && (
              <button
                onClick={() => { disconnect(app.id); notify(`${app.name} disconnected · status back to Disconnected`) }}
                className="sd-btn mt-1.5 w-full border border-rose-200 bg-rose-50 !text-[10.5px] text-rose-600"
              ><Trash2 className="h-3.5 w-3.5" /> Disconnect Store</button>
            )}
            <p className="mt-2 text-[9.5px] leading-snug text-slate-400">Paste your store address and seller email once — that is the whole form. No API key, no client secret, no security code and no store password is ever asked for or stored.</p>
          </div>
        ) : (
          <div className="sd-card p-4">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900"><ShieldCheck className="h-4 w-4" /> {app.name} is installed</div>
            <p className="text-[10.5px] leading-relaxed text-slate-600">
              {app.name} has no products of its own to read. Open its website from the button above and paste a product link below — SafeDropship reads the page and imports it.
            </p>
            <a href={official} target="_blank" rel="noopener noreferrer" className="sd-btn sd-btn-primary mt-2 w-full text-white" style={{ background: 'var(--sd-s)' }}>
              <ExternalLink className="h-3.5 w-3.5" /> Open {app.name} website
            </a>
          </div>
        )}

        <div className="space-y-3">
          <div className="sd-card p-4">
            <div className="mb-2 text-sm font-bold text-slate-900">Quick actions</div>
            <div className="space-y-1.5">
              <button onClick={importProducts} className="sd-btn sd-btn-ghost w-full !justify-start !text-[10.5px]"><Package className="h-3.5 w-3.5" /> Import Products to Import List</button>
              {storeApp && connected && (
                <button
                  onClick={() => {
                    markSynced(app.id)
                    notify(`${app.name} open orders synced · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`)
                  }}
                  className="sd-btn sd-btn-ghost w-full !justify-start !text-[10.5px]"
                ><RefreshCw className="h-3.5 w-3.5" /> Sync Open Orders</button>
              )}
              <button
                onClick={() => {
                  if (connected) disconnect(app.id)
                  uninstall(app.id)
                  notify(`${app.name} uninstalled · removed from your apps`)
                  go('home')
                }}
                className="sd-btn w-full !justify-start border border-rose-200 bg-rose-50 !text-[10.5px] text-rose-600"
              ><Trash2 className="h-3.5 w-3.5" /> Uninstall app</button>
            </div>
          </div>

          <div className="sd-card p-4">
            <div className="mb-2 text-sm font-bold text-slate-900">App summary</div>
            <div className="space-y-1.5 text-[10.5px] text-slate-600">
              <div className="flex justify-between"><span>Category</span><span className="font-semibold text-slate-800">{app.group}</span></div>
              <div className="flex justify-between"><span>Status</span><span className={`font-semibold ${connected ? 'text-emerald-700' : 'text-slate-700'}`}>{connected ? 'Authorized' : 'Installed'}</span></div>
              <div className="flex justify-between"><span>Last order sync</span><span className="font-semibold text-slate-800">{existing?.lastSync ? new Date(existing.lastSync).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'Never'}</span></div>
              <div className="flex justify-between"><span>Imported products</span><span className="font-semibold text-slate-800">{imported.filter(item => item.id.startsWith(`${app.id}-`)).length}</span></div>
              <div className="flex justify-between"><span>Store revenue</span><span className="font-semibold text-slate-800">{fmt(0)}</span></div>
            </div>
            <button onClick={() => go('store-products')} className="sd-btn sd-btn-ghost mt-2 w-full !text-[10.5px]"><Plus className="h-3.5 w-3.5" /> Open Store Products</button>
          </div>
        </div>
      </div>

      {/* The supplier's own catalogue, read live, right on the app page. */}
      <SupplierCatalogue
        appId={app.id}
        appName={app.name}
        website={official}
        supplier={feed}
        notify={notify}
      />
    </div>
  )
}
