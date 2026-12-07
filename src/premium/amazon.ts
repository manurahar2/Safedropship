import { apiFetch, readApiError } from '../data/apiClient'

/**
 * 1-click Amazon connect, from the browser's side.
 *
 * The customer only picks a marketplace and presses Connect Amazon: the server
 * signs a `state`, Amazon shows its own Seller Central login and consent screen,
 * and the callback writes the connected store into the seller's account. No API
 * key, client secret or password is ever typed into, or stored by, the browser.
 */

export type AmazonMarketplace = {
  id: 'us' | 'uk' | 'ca' | 'de' | 'in'
  label: string
  region: string
  storefront: string
  host: string
}

export const AMAZON_MARKETPLACES: AmazonMarketplace[] = [
  { id: 'us', label: 'Amazon US', region: 'United States', storefront: 'Amazon.com', host: 'sellercentral.amazon.com' },
  { id: 'uk', label: 'Amazon UK', region: 'United Kingdom', storefront: 'Amazon.co.uk', host: 'sellercentral-europe.amazon.com' },
  { id: 'ca', label: 'Amazon CA', region: 'Canada', storefront: 'Amazon.ca', host: 'sellercentral.amazon.ca' },
  { id: 'de', label: 'Amazon DE', region: 'Germany', storefront: 'Amazon.de', host: 'sellercentral-europe.amazon.com' },
  { id: 'in', label: 'Amazon IN', region: 'India', storefront: 'Amazon.in', host: 'sellercentral.amazon.in' },
]

export const marketplaceById = (id: string): AmazonMarketplace =>
  AMAZON_MARKETPLACES.find(item => item.id === id) ?? AMAZON_MARKETPLACES[0]

export const amazonPlatformId = (marketplace: string) => `amazon-${marketplaceById(marketplace).id}`

export type AmazonStart =
  | { mode: 'oauth'; url: string }
  | { mode: 'demo'; reason: string }

/**
 * Asks the server for Amazon's consent link. When this deployment has no SP-API
 * keys yet the seller is walked through the same two steps in a clearly labelled
 * demo dialog instead — no real Amazon account is ever contacted.
 */
export async function startAmazonConnect(marketplace: string): Promise<AmazonStart> {
  try {
    const response = await apiFetch('/api/amazon/connect', {
      method: 'POST',
      body: JSON.stringify({ origin: window.location.origin, marketplace }),
    })
    /* 503 is the server saying "no SP-API keys on this deployment"; 404 means the
       Amazon function is not served at all (e.g. a static preview). */
    if (response.status === 503 || response.status === 404) {
      return { mode: 'demo', reason: 'This deployment has no Amazon SP-API app keys yet, so Amazon cannot be contacted.' }
    }
    if (!response.ok) {
      const failure = await readApiError(response)
      return { mode: 'demo', reason: failure.message }
    }
    const payload = (await response.json()) as { url?: string }
    return payload.url
      ? { mode: 'oauth', url: payload.url }
      : { mode: 'demo', reason: 'The server did not return an Amazon consent link.' }
  } catch {
    return { mode: 'demo', reason: 'The server could not be reached to start the Amazon connection.' }
  }
}

export type AmazonReturn = {
  status: string
  marketplace: string
  sellingPartnerId: string
  message: string
}

const FAILURES: Record<string, string> = {
  declined: 'Amazon authorization was cancelled — nothing was connected.',
  incomplete: 'Amazon did not send an authorization code back.',
  unavailable: 'This deployment has no Amazon SP-API keys yet.',
  'exchange-failed': 'Amazon rejected the authorization code — try connecting again.',
  'storage-unavailable': 'The server could not store the connection — try again later.',
  'save-failed': 'The connected store could not be saved to your account.',
}

/**
 * Reads and clears `?amazon=connected&marketplace=…&selling_partner_id=…` once,
 * after Seller Central sends the seller back to the app.
 */
export function consumeAmazonReturn(): AmazonReturn | null {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const status = url.searchParams.get('amazon')
  if (!status) return null
  const marketplace = url.searchParams.get('marketplace') ?? 'us'
  const sellingPartnerId = url.searchParams.get('selling_partner_id') ?? ''
  url.searchParams.delete('amazon')
  url.searchParams.delete('marketplace')
  url.searchParams.delete('selling_partner_id')
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  return {
    status,
    marketplace,
    sellingPartnerId,
    message: status === 'connected'
      ? `Amazon ${marketplace.toUpperCase()} connected · products can now be published to it`
      : FAILURES[status] ?? 'The Amazon connection did not complete.',
  }
}

/**
 * A demo-mode selling partner id for the authorized store. It is prefixed so it
 * can never be mistaken for a real Amazon Seller ID.
 */
export function demoPartnerId(seed: string): string {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  return `DEMO-${hash.toString(36).toUpperCase().padStart(7, '0').slice(0, 7)}`
}
