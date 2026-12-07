/** Downloads rows as a CSV file the browser saves locally. */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const text = rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** A readable handle from a product title, used for Shopify and import ids. */
export function csvSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** RFC-4180 style parser: quoted cells, escaped quotes, CRLF or LF line ends. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const source = text.replace(/^\uFEFF/, '')

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') { cell += '"'; index += 1 }
        else quoted = false
      } else cell += char
      continue
    }
    if (char === '"') { quoted = true; continue }
    if (char === ',') { row.push(cell); cell = ''; continue }
    if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue }
    if (char === '\r') continue
    cell += char
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  return rows.filter(entries => entries.some(entry => entry.trim() !== ''))
}

export type FlatFileTarget = 'shopify' | 'amazon'

export const FLAT_FILE_LABEL: Record<FlatFileTarget, string> = {
  shopify: 'Shopify product CSV',
  amazon: 'Amazon flat file',
}

/** The row shapes these exports write, so the import list can feed them directly. */
export type FlatFileItem = {
  title: string
  description?: string
  retail: number
  cost: number
  sku: string
  image: string
  supplier: string
}

const stripHtml = (value: string) => value.replace(/<[^>]+>/g, '').trim()

function rowsFor(target: FlatFileTarget, items: FlatFileItem[]): (string | number)[][] {
  if (target === 'shopify') {
    const header = [
      'Handle', 'Title', 'Body (HTML)', 'Vendor', 'Type', 'Tags', 'Published',
      'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Price',
      'Variant Compare At Price', 'Variant Inventory Qty', 'Image Src', 'Image Alt Text', 'Status',
    ]
    return [header, ...items.map(item => {
      const handle = csvSlug(item.title) || item.sku.toLowerCase()
      const price = item.retail.toFixed(2)
      return [
        handle, item.title, `<p>${stripHtml(item.description ?? item.title)}</p>`, item.supplier,
        'Dropshipping', 'dropship', 'TRUE', 'Title', 'Default Title', item.sku, price,
        (item.retail * 1.35).toFixed(2), '', item.image, item.title, 'draft',
      ]
    })]
  }

  const header = [
    'sku', 'product-id', 'product-id-type', 'item-name', 'item-description',
    'standard-price', 'quantity', 'main-image-url', 'brand-name', 'supplier', 'cost',
  ]
  return [header, ...items.map(item => [
    item.sku,
    /* UPC/EAN/ASIN is the seller's own catalogue identifier — never invented here. */
    '', '',
    item.title,
    stripHtml(item.description ?? item.title),
    item.retail.toFixed(2),
    '',
    item.image,
    item.supplier,
    item.supplier,
    item.cost.toFixed(2),
  ])]
}

/** Ready-to-download CSV rows for the selected marketplace. */
export function flatFileRows(target: FlatFileTarget, items: FlatFileItem[]): (string | number)[][] {
  return rowsFor(target, items)
}

export type CsvDraft = {
  title: string
  description: string
  price: number
  cost: number
  sku: string
  image: string
  supplier: string
}

const headerKey = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
const money = (value: string) => Number(value.replace(/[^0-9.]/g, '')) || 0

/**
 * Reads a Shopify export, an Amazon flat file or this app's own export back into
 * product drafts. Headers are matched, not positions, so a reordered file works.
 */
export function draftsFromCsv(rows: string[][]): CsvDraft[] {
  if (rows.length < 2) return []
  const header = rows[0].map(headerKey)
  const column = (...names: string[]) => {
    for (const name of names) {
      const index = header.indexOf(name)
      if (index >= 0) return index
    }
    return -1
  }

  const at = {
    title: column('title', 'itemname', 'name', 'productname'),
    description: column('bodyhtml', 'itemdescription', 'description'),
    price: column('variantprice', 'standardprice', 'price', 'retail', 'sellingprice'),
    cost: column('cost', 'suppliercost', 'unitcost'),
    sku: column('variantsku', 'sku', 'sellersku'),
    image: column('imagesrc', 'mainimageurl', 'image', 'imageurl'),
    supplier: column('vendor', 'supplier', 'suppliername'),
  }
  if (at.title < 0) return []

  return rows.slice(1).map(cells => {
    const cell = (index: number) => (index >= 0 ? (cells[index] ?? '').trim() : '')
    return {
      title: cell(at.title),
      description: stripHtml(cell(at.description)),
      price: money(cell(at.price)),
      cost: money(cell(at.cost)),
      sku: cell(at.sku),
      image: cell(at.image),
      supplier: cell(at.supplier),
    }
  }).filter(draft => draft.title.length > 0)
}
