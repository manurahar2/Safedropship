import { appById } from './appStore'

/**
 * The seller-facing name of every workspace section.
 *
 * Error cards and headings used to print the internal view id — “import-list”
 * could not be shown — which tells the seller nothing. These are the same
 * names the sidebar shows, so what failed is obvious at a glance.
 */
const VIEW_LABELS: Record<string, string> = {
  'admin-panel': 'Admin Panel',
  home: 'Home / Dashboard',
  settings: 'Setting',
  wallet: 'Wallet',
  ticket: 'Ticket',
  prime: 'SDS Prime',
  'shipping-calc': 'Shipping Calculation',
  activity: 'Recent Activity',
  'my-products': 'My Products',
  favorites: 'Favorite Products',
  search: 'Product Sourcing',
  brands: 'Brands',
  sourcing: 'Sourcing',
  'import-list': 'My Imports',
  'store-products': 'Store Products',
  inventory: 'My Inventory',
  packaging: 'Packaging',
  customization: 'Customization',
  'open-orders': 'Open Orders',
  orders: 'Orders',
  products: 'Products',
  'store-orders': 'Store Orders',
  'sample-orders': 'Sample Orders',
  'wholesale-orders': 'Wholesale Orders',
  'inventory-orders': 'Inventory Orders',
  fulfillment: 'Order Fulfillment',
  'fulfillment-status': 'Fulfillment Status',
  'warehouse-videos': 'Warehouse Operation Video List',
  undelivered: 'Undelivered Orders',
  disputes: 'Disputes',
  tracking: 'Tracking',
  cart: 'Cart',
  'subscribe-service': 'Subscribe Service',
  '3pl': '3PL Fulfillment',
  apps: 'Apps & Integrations',
  stores: 'Connected Stores',
  agents: 'Agents',
  mentors: 'Mentors',
  elites: 'Elites',
}

/** "import-list" → "My Imports"; unknown ids still read as words, never a slug. */
export function viewLabel(view: string): string {
  if (view.startsWith('app:')) {
    const id = view.slice(4)
    return appById(id)?.name ?? id
  }
  const known = VIEW_LABELS[view]
  if (known) return known
  return view
    .split(/[-_]/)
    .filter(Boolean)
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}
