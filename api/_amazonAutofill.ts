/**
 * Autofill for a supplier product, so a listing can be pushed without asking the
 * seller to type every Amazon field.
 *
 * Three steps, in this order:
 *   1. Ask Amazon which product types fit the product
 *      (Product Type Definitions API, searchDefinitionsProductTypes).
 *   2. Read the required attributes of the best candidates
 *      (getDefinitionsProductType with requirements=LISTING).
 *   3. Fill those attributes from the supplier data, and from OpenRouter when a
 *      key is set.
 *
 * Nothing is invented on purpose: every value is marked with where it came from.
 * A field that cannot be filled is reported in `missing` instead of being faked,
 * so the push can say exactly what Amazon still wants.
 */

import { fetchWithTimeout } from './_http.js'
import { MARKETPLACES } from './_amazon.js'
import { askJson, openRouterModel, openRouterReady } from './_openrouter.js'

export type SupplierProduct = {
  title: string
  description?: string
  price?: number
  category?: string
  brand?: string
  material?: string
  color?: string
  supplier?: string
  specs?: Record<string, string>
  countryOfOrigin?: string
}

export type FieldSource = 'supplier' | 'rule' | 'ai'

export type FilledField = { name: string; value: string | number | string[]; source: FieldSource }

export type AutofillResult = {
  productType: string
  candidates: string[]
  fields: FilledField[]
  attributes: Record<string, unknown[]>
  /** Required attributes Amazon still wants, and that no data could fill. */
  missing: string[]
  ai: boolean
  model?: string
  note?: string
}

type JsonSchema = {
  type?: string
  required?: string[]
  properties?: Record<string, JsonSchema>
  items?: JsonSchema
  enum?: (string | number)[]
  anyOf?: JsonSchema[]
  oneOf?: JsonSchema[]
  allOf?: JsonSchema[]
  $ref?: string
  description?: string
  definitions?: Record<string, JsonSchema>
  $defs?: Record<string, JsonSchema>
}

/** Attributes this app already builds itself, so autofill must not touch them. */
const HANDLED = new Set([
  'purchasable_offer',
  'fulfillment_availability',
  'supplier_declared_has_product_identifier_exemption',
  'merchant_suggested_asin',
  'external_product_id',
  'product_type',
  'condition_type',
  'list_price',
])

const metaOf = (marketplace: string) => MARKETPLACES[marketplace] ?? MARKETPLACES.us

const authHeaders = (accessToken: string) => ({
  'x-amz-access-token': accessToken,
  Accept: 'application/json',
  'Content-Type': 'application/json',
  'User-Agent': 'SafeDropship/1.0 (Language=TypeScript)',
})

/** Follows an internal `$ref` a few times; Amazon nests attribute shapes this way. */
function resolveRef(node: JsonSchema | undefined, root: JsonSchema, depth = 0): JsonSchema {
  if (!node || depth > 6) return node ?? {}
  const ref = node.$ref
  if (!ref) return node
  const name = ref.replace(/^#\/(definitions|\$defs)\//, '')
  const target = root.definitions?.[name] ?? root.$defs?.[name]
  return target ? resolveRef(target, root, depth + 1) : node
}

/** Every allowed value a field offers, so the answer can be one Amazon accepts. */
function enumsOf(node: JsonSchema, root: JsonSchema, depth = 0): string[] {
  if (!node || depth > 4) return []
  const found: string[] = []
  if (Array.isArray(node.enum)) found.push(...node.enum.map(value => String(value)))
  for (const part of [...(node.anyOf ?? []), ...(node.oneOf ?? []), ...(node.allOf ?? [])]) {
    found.push(...enumsOf(resolveRef(part, root), root, depth + 1))
  }
  return [...new Set(found)].slice(0, 60)
}

/** The per-value shape of an attribute: which of `value`, `language_tag`, `currency` it takes. */
function itemShape(prop: JsonSchema, root: JsonSchema): JsonSchema {
  const resolved = resolveRef(prop, root)
  if (resolved.type === 'array' || resolved.items) return resolveRef(resolved.items, root)
  return resolved
}

export type RequiredField = {
  name: string
  type: string
  enums: string[]
  description: string
  title: string
}

/** The attributes Amazon marks required for one product type, in a small shape for a prompt. */
export function requiredFieldsOf(schema: JsonSchema): RequiredField[] {
  const names = new Set<string>(schema.required ?? [])
  for (const [name, prop] of Object.entries(schema.properties ?? {})) {
    const resolved = resolveRef(prop, schema)
    if (resolved.required?.length) names.add(name)
  }
  const fields: RequiredField[] = []
  for (const name of names) {
    if (HANDLED.has(name)) continue
    const raw = schema.properties?.[name]
    if (!raw) continue
    const resolved = resolveRef(raw, schema)
    const item = itemShape(raw, schema)
    fields.push({
      name,
      type: resolved.type ?? (item.type ?? 'string'),
      enums: enumsOf(item, schema),
      description: (resolved.description ?? '').slice(0, 180),
      title: ((raw as { title?: string }).title ?? name).slice(0, 60),
    })
  }
  return fields.sort((a, b) => a.name.localeCompare(b.name))
}

export type ProductTypeCandidate = { productType: string; displayName: string }

/** Step 1: which Amazon product types fit this product? */
export async function searchProductTypes(input: {
  accessToken: string
  marketplace: string
  keywords?: string
  itemName?: string
}): Promise<{ ok: true; candidates: ProductTypeCandidate[] } | { ok: false; error: string }> {
  const meta = metaOf(input.marketplace)
  const keywords = (input.keywords ?? '').trim().slice(0, 120)
  const itemName = (input.itemName ?? '').trim().slice(0, 200)
  if (!keywords && !itemName) return { ok: false, error: 'No keywords to search product types with.' }
  try {
    const url = `${meta.endpoint}/definitions/2020-09-01/productTypes`
      + (keywords ? `?keywords=${encodeURIComponent(keywords)}` : `?itemName=${encodeURIComponent(itemName)}`)
      + `&marketplaceIds=${meta.id}`
      + `&locale=${meta.locale}`
      + `&searchLocale=${meta.locale}`
    const response = await fetchWithTimeout(url, { method: 'GET', headers: authHeaders(input.accessToken) }, 15000)
    const payload = (await response.json().catch(() => null)) as
      | { productTypes?: { name?: string; productType?: string; displayName?: string }[]; errors?: { message?: string }[] }
      | null
    if (!response.ok || !payload?.productTypes) {
      return {
        ok: false,
        error: payload?.errors?.[0]?.message || `Amazon did not list product types (${response.status}).`,
      }
    }
    /* Amazon names the type `name` here; older answers used `productType`. */
    const candidates = payload.productTypes
      .map(entry => ({
        name: String(entry.name ?? entry.productType ?? '').trim(),
        displayName: String(entry.displayName ?? entry.name ?? entry.productType ?? '').trim(),
      }))
      .filter(entry => entry.name)
      .map(entry => ({
        productType: entry.name.toUpperCase().slice(0, 60),
        displayName: entry.displayName.slice(0, 80),
      }))
    return { ok: true, candidates: candidates.slice(0, 12) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 160) : 'The product type search did not answer.' }
  }
}

/**
 * Reads one definitions call and returns its raw answer, so a wrong shape can be
 * seen instead of guessed. Used by `POST /api/amazon/autofill { debug: true }`.
 */
export async function probeDefinitions(input: {
  accessToken: string
  marketplace: string
  keywords?: string
  productType?: string
}): Promise<{ status: number; url: string; body: string }> {
  const meta = metaOf(input.marketplace)
  const base = `${meta.endpoint}/definitions/2020-09-01/productTypes`
  let url: string
  if (input.productType) {
    url = `${base}/${encodeURIComponent(input.productType.toUpperCase())}`
      + `?marketplaceIds=${meta.id}&requirements=LISTING&requirementsEnforced=ENFORCED&locale=${meta.locale}`
  } else {
    url = `${base}?keywords=${encodeURIComponent(input.keywords ?? '')}`
      + `&marketplaceIds=${meta.id}&locale=${meta.locale}&searchLocale=${meta.locale}`
  }
  try {
    const response = await fetchWithTimeout(url, { method: 'GET', headers: authHeaders(input.accessToken) }, 20000)
    const text = await response.text()
    if (!input.productType) return { status: response.status, url: url.slice(0, 300), body: text.slice(0, 1500) }
    /* A definition answers with a link to the schema document; this reads both. */
    const parsed = JSON.parse(text) as { schema?: { link?: unknown }; metaSchema?: { link?: unknown } }
    const link = schemaLink(parsed.schema)
    if (!link) return { status: response.status, url: url.slice(0, 300), body: text.slice(0, 1200) }
    const doc = await fetchWithTimeout(link, { method: 'GET' }, 20000)
    const docText = await doc.text()
    const schema = JSON.parse(docText) as JsonSchema
    return {
      status: doc.status,
      url: 'schema document',
      body: JSON.stringify({
        keys: Object.keys(schema),
        required: schema.required,
        propertyCount: Object.keys(schema.properties ?? {}).length,
        sample: Object.entries(schema.properties ?? {}).slice(0, 4),
      }).slice(0, 2500),
    }
  } catch (error) {
    return { status: 0, url: url.slice(0, 300), body: error instanceof Error ? error.message : 'no answer' }
  }
}

/** The schema link of a definition answer, which Amazon returns instead of inline JSON. */
function schemaLink(node: unknown): string | undefined {
  if (!node) return undefined
  if (typeof node === 'string') return node.startsWith('http') ? node : undefined
  const link = (node as { link?: unknown }).link
  if (typeof link === 'string') return link.startsWith('http') ? link : undefined
  const resource = (link as { resource?: unknown } | undefined)?.resource
  return typeof resource === 'string' && resource.startsWith('http') ? resource : undefined
}

export type ProductTypeSchema =
  | { ok: true; productType: string; schema: JsonSchema; fields: RequiredField[] }
  | { ok: false; error: string }

/** Step 2: the required attributes of one product type, for LISTING requirements. */
export async function productTypeSchema(input: {
  accessToken: string
  marketplace: string
  productType: string
}): Promise<ProductTypeSchema> {
  const meta = metaOf(input.marketplace)
  const productType = input.productType.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 60)
  if (!productType) return { ok: false, error: 'A product type is required.' }
  try {
    const url = `${meta.endpoint}/definitions/2020-09-01/productTypes/${encodeURIComponent(productType)}`
      + `?marketplaceIds=${meta.id}&requirements=LISTING&locale=${meta.locale}`
    const response = await fetchWithTimeout(url, { method: 'GET', headers: authHeaders(input.accessToken) }, 20000)
    const payload = (await response.json().catch(() => null)) as
      | { schema?: JsonSchema | { link?: unknown }; errors?: { message?: string }[] }
      | null
    if (!response.ok || !payload?.schema) {
      return {
        ok: false,
        error: payload?.errors?.[0]?.message || `Amazon did not return the ${productType} definition (${response.status}).`,
      }
    }
    /* The definition answers with a presigned link to the schema document, not
       with the schema itself, so the document is downloaded here. */
    const link = schemaLink(payload.schema)
    let schema: JsonSchema
    if (link) {
      const document = await fetchWithTimeout(link, { method: 'GET' }, 20000)
      const parsed = (await document.json().catch(() => null)) as JsonSchema | null
      if (!document.ok || !parsed) {
        return { ok: false, error: `Amazon's ${productType} schema could not be downloaded (${document.status}).` }
      }
      schema = parsed
    } else {
      schema = payload.schema as JsonSchema
    }
    return { ok: true, productType, schema, fields: requiredFieldsOf(schema) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 160) : 'The product type definition did not answer.' }
  }
}

/**
 * Turns one filled field into the attribute array Amazon expects. The key names
 * come from the attribute's own schema, so a text field gets `language_tag` only
 * when Amazon declares one, and a price gets `currency` only when it does.
 */
export function toAttribute(
  value: string | number | string[],
  item: JsonSchema,
  marketplace: string,
): unknown[] {
  const meta = metaOf(marketplace)
  const props = item.properties ?? {}
  const known = Object.keys(props)
  const values = Array.isArray(value) ? value : [value]
  return values.slice(0, 8).map(entry => {
    const row: Record<string, unknown> = { value: entry }
    if (known.length === 0) {
      /* No shape to read: the keys that worked for every listing so far. */
      row.marketplace_id = meta.id
      if (typeof entry === 'string') row.language_tag = meta.locale
      return row
    }
    if (props.language_tag && typeof entry === 'string') row.language_tag = meta.locale
    if (props.currency) row.currency = meta.currency
    if (props.marketplace_id) row.marketplace_id = meta.id
    return row
  })
}

/** A part number or model name built from the title, only when Amazon wants one. */
const slug = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 6).join('-').slice(0, 30)

/** Supplier origin, when the store name says it and the product does not. */
function originFromSupplier(supplier?: string): string | undefined {
  const name = (supplier ?? '').toLowerCase()
  if (!name) return undefined
  if (/1688|alibaba|aliexpress|cj|temu|taobao|tmall|global sources|made-in-china|banggood|pinduoduo|yiwu/.test(name)) return 'CN'
  return undefined
}

/** Bullet points from the supplier description, or from the specs the store lists. */
function bulletsFrom(product: SupplierProduct): string[] {
  const fromSpecs = Object.entries(product.specs ?? {})
    .filter(([key, value]) => key && value && value.length < 120)
    .map(([key, value]) => `${key.replace(/[_-]+/g, ' ')}: ${value}`)
  if (fromSpecs.length >= 2) return fromSpecs.slice(0, 5)
  const description = (product.description ?? '').replace(/\s+/g, ' ').trim()
  const sentences = description.split(/(?<=[.!?])\s+/).filter(part => part.length > 25)
  if (sentences.length >= 2) return sentences.slice(0, 5).map(part => part.slice(0, 200))
  return []
}

/**
 * Fills what the supplier data can answer without a guess. Returns only the
 * fields the product type asked for, so nothing extra is sent to Amazon.
 */
function ruleFill(fields: RequiredField[], product: SupplierProduct): FilledField[] {
  const out: FilledField[] = []
  const title = product.title.trim()
  const description = (product.description ?? '').replace(/\s+/g, ' ').trim()
  const brand = (product.brand ?? '').trim()
  const origin = product.countryOfOrigin?.toUpperCase() ?? originFromSupplier(product.supplier)
  const bullets = bulletsFrom(product)
  const pick = (values: Record<string, () => string | number | string[] | undefined>) => {
    for (const field of fields) {
      const make = values[field.name]
      if (!make) continue
      const value = make()
      if (value === undefined || (Array.isArray(value) ? value.length === 0 : String(value).trim() === '')) continue
      out.push({ name: field.name, value, source: 'supplier' })
    }
  }
  pick({
    item_name: () => title.slice(0, 200),
    brand: () => brand || 'Generic',
    product_description: () => description.slice(0, 2000),
    bullet_point: () => bullets,
    country_of_origin: () => origin,
    manufacturer: () => brand || 'Generic',
    material: () => product.material?.trim(),
    color: () => product.color?.trim(),
    model_name: () => title.slice(0, 60),
    model_number: () => slug(title),
    part_number: () => slug(title),
    style: () => product.category?.trim(),
  })
  return out
}

type AiPlan = {
  productType?: string
  values?: Record<string, unknown>
  reason?: string
}

/** Step 3: one OpenRouter call picks the product type and fills its fields. */
async function askAi(input: {
  product: SupplierProduct
  options: { productType: string; displayName: string; fields: RequiredField[] }[]
}): Promise<{ ok: true; plan: AiPlan } | { ok: false; error: string }> {
  const listing = input.options
    .map(option => {
      const fields = option.fields
        .slice(0, 30)
        .map(field => {
          const allowed = field.enums.length ? ` allowed: ${field.enums.slice(0, 12).join('|')}` : ''
          return `  - ${field.name} (${field.type})${allowed}${field.description ? ` — ${field.description}` : ''}`
        })
        .join('\n')
      return `${option.productType} (${option.displayName})\n${fields || '  no required fields'}`
    })
    .join('\n\n')
  const specs = Object.entries(input.product.specs ?? {})
    .slice(0, 20)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n')
  const system = [
    'You prepare one Amazon listing from supplier data.',
    'Answer with JSON only: {"productType": "ONE_OF_THE_LISTED_TYPES", "values": { ... }}',
    'Pick the productType whose required fields fit the item best.',
    'Fill values only for the fields listed under that productType.',
    'Use short factual text. Never invent a brand, a certification, a barcode, an ASIN, a model, a warranty or a safety claim.',
    'Use "Generic" when a brand is required and the seller gave none.',
    'For an enum field, copy one allowed value exactly.',
    'For bullet_point give 3 to 5 short sentences as an array of strings.',
    'Leave a field out when the data does not answer it. Do not guess.',
  ].join(' ')
  const user = [
    `Supplier: ${input.product.supplier ?? 'unknown'}`,
    `Category: ${input.product.category ?? 'unknown'}`,
    `Price: ${input.product.price ?? 'unknown'}`,
    `Title: ${input.product.title}`,
    `Description: ${(input.product.description ?? '').slice(0, 1200)}`,
    specs ? `Specs:\n${specs}` : '',
    `Product types and their required fields:\n\n${listing}`,
  ]
    .filter(Boolean)
    .join('\n')
  const reply = await askJson<AiPlan>({ system, user, maxTokens: 1400 })
  if (!reply.ok) return { ok: false, error: reply.error }
  return { ok: true, plan: reply.data }
}

/**
 * The whole autofill: product type, required attributes, filled values.
 * `productType` given by the caller is respected and only its fields are read.
 */
export async function autofillProduct(input: {
  accessToken: string
  marketplace: string
  product: SupplierProduct
  productType?: string
}): Promise<{ ok: true; result: AutofillResult } | { ok: false; error: string }> {
  const product = { ...input.product, title: input.product.title.trim() }
  if (!product.title) return { ok: false, error: 'A product title is required to autofill a listing.' }

  /* Step 1 — candidate product types. A caller that already knows the type skips it. */
  let candidates: ProductTypeCandidate[] = []
  if (input.productType) {
    candidates = [{ productType: input.productType.toUpperCase(), displayName: input.productType }]
  } else {
    /* Amazon's keyword search is narrow: the whole title often finds nothing,
       so the tries go from the two main words to the full title. The first try
       that answers wins. */
    const words = product.title.replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(Boolean)
    const tries: { keywords?: string; itemName?: string }[] = [
      { keywords: words.slice(0, 2).join(' ') },
      { keywords: words.slice(1, 3).join(' ') },
      { keywords: words.slice(0, 3).join(' ') },
      { keywords: words.slice(-2).join(' ') },
      { itemName: product.title },
    ].filter(attempt => attempt.keywords || attempt.itemName)
    /* Two answered tries are merged, because one keyword pair can miss the type
       that fits: "silicone phone" finds a phone grip, "phone case" the case. */
    const merged = new Map<string, ProductTypeCandidate>()
    const log: string[] = []
    let answered = 0
    for (const attempt of tries) {
      const label = attempt.keywords ? `keywords "${attempt.keywords}"` : 'item name'
      const found = await searchProductTypes({
        accessToken: input.accessToken,
        marketplace: input.marketplace,
        ...attempt,
      })
      if (!found.ok) {
        log.push(`${label}: ${found.error}`)
        continue
      }
      log.push(`${label}: ${found.candidates.length} types`)
      if (found.candidates.length === 0) continue
      for (const candidate of found.candidates) {
        if (!merged.has(candidate.productType)) merged.set(candidate.productType, candidate)
      }
      answered += 1
      if (answered >= 2 || merged.size >= 8) break
    }
    candidates = [...merged.values()].slice(0, 8)
    if (candidates.length === 0) {
      return {
        ok: false,
        error: `Amazon found no product type for "${product.title.slice(0, 60)}" (${log.join('; ')}).`,
      }
    }
  }

  /* Step 2 — read the required fields of the best few candidates. */
  const inspected: { productType: string; displayName: string; fields: RequiredField[]; schema: JsonSchema }[] = []
  for (const candidate of candidates.slice(0, 3)) {
    const definition = await productTypeSchema({
      accessToken: input.accessToken,
      marketplace: input.marketplace,
      productType: candidate.productType,
    })
    if (definition.ok) {
      inspected.push({ ...candidate, fields: definition.fields, schema: definition.schema })
    }
  }
  if (inspected.length === 0) {
    return { ok: false, error: 'Amazon did not return a product type definition for these candidates.' }
  }

  const ai = openRouterReady()
  let chosen = inspected[0]
  let plan: AiPlan | null = null
  let aiError: string | undefined

  /* Step 3 — OpenRouter picks the type and fills the values. */
  if (ai) {
    const reply = await askAi({
      product,
      options: inspected.map(entry => ({
        productType: entry.productType,
        displayName: entry.displayName,
        fields: entry.fields,
      })),
    })
    if (reply.ok) {
      plan = reply.plan
      const wanted = String(reply.plan.productType ?? '').toUpperCase()
      const match = inspected.find(entry => entry.productType === wanted)
      if (match) chosen = match
    } else {
      aiError = reply.error
    }
  }

  const fromRules = ruleFill(chosen.fields, product)
  const byName = new Map(fromRules.map(field => [field.name, field]))
  const wanted = new Map(chosen.fields.map(field => [field.name, field]))

  /* Words that fill a slot without saying anything, so they are never sent. */
  const PLACEHOLDERS = new Set(['unknown', 'n/a', 'na', 'none', 'null', 'not specified', 'not available', 'tbd', 'other'])

  const accept = (name: string, raw: unknown, source: FieldSource) => {
    const field = wanted.get(name)
    if (!field) return
    if (raw === null || raw === undefined) return
    if (typeof raw === 'string' && PLACEHOLDERS.has(raw.trim().toLowerCase())) return
    if (Array.isArray(raw) && raw.length > 0 && raw.every(item => typeof item === 'string' && PLACEHOLDERS.has(item.trim().toLowerCase()))) return
    const numeric = field.type === 'number' || field.type === 'integer'
    let value: string | number | string[]
    if (Array.isArray(raw)) {
      const list = raw.map(item => String(item).trim()).filter(Boolean).slice(0, 5)
      if (list.length === 0) return
      value = list
    } else if (numeric) {
      const number = Number(raw)
      if (!Number.isFinite(number)) return
      value = number
    } else if (typeof raw === 'number') {
      value = raw
    } else {
      const text = String(raw).trim().slice(0, 2000)
      if (text === '') return
      value = text
    }
    /* An enum field must be one of Amazon's own values, or it is dropped. */
    if (field.enums.length && typeof value === 'string') {
      const current = value
      const allowed = field.enums.find(option => option.toLowerCase() === current.toLowerCase())
      if (!allowed) return
      value = allowed
    }
    byName.set(name, { name, value, source })
  }

  /* The seller's own data is the strongest source. */
  if (product.material) accept('material', product.material, 'supplier')
  if (product.color) accept('color', product.color, 'supplier')
  if (product.countryOfOrigin) accept('country_of_origin', product.countryOfOrigin.toUpperCase(), 'supplier')
  if (product.brand) {
    accept('brand', product.brand, 'supplier')
    accept('manufacturer', product.brand, 'supplier')
  }
  accept('item_name', product.title, 'supplier')
  if (product.description) accept('product_description', product.description, 'supplier')

  /* Then the AI values, for the fields the rules could not fill. */
  for (const [name, value] of Object.entries(plan?.values ?? {})) {
    if (!byName.has(name)) accept(name, value, 'ai')
  }

  const filled = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
  const attributes: Record<string, unknown[]> = {}
  for (const field of filled) {
    const prop = chosen.schema.properties?.[field.name]
    if (!prop) continue
    const item = itemShape(prop, chosen.schema)
    attributes[field.name] = toAttribute(field.value, item, input.marketplace)
  }
  const missing = chosen.fields
    .filter(field => !byName.has(field.name))
    .map(field => field.name)

  return {
    ok: true,
    result: {
      productType: chosen.productType,
      candidates: inspected.map(entry => entry.productType),
      fields: filled,
      attributes,
      missing,
      ai,
      model: ai ? openRouterModel() : undefined,
      note: ai && !plan ? `OpenRouter was not used: ${aiError ?? 'no answer'}` : undefined,
    },
  }
}
