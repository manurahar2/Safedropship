import {
  Baby, Car, Clock, Cpu, Crown, Dumbbell, Flame, Gem, Megaphone, Monitor,
  Package, PenTool, Printer, Repeat, ShieldCheck, Shirt, ShoppingBag, Smartphone,
  Sofa, Sparkles, Store, Truck, Wallet, Wrench, PawPrint,
  type LucideIcon,
} from 'lucide-react'

export const categoryIcons: Record<string, LucideIcon> = {
  'womens-clothing': Shirt,
  'pet-supplies': PawPrint,
  'home-garden': Sofa,
  'health-beauty': Sparkles,
  'jewelry-watches': Gem,
  'mens-clothing': Shirt,
  'bags-shoes': ShoppingBag,
  'toys-kids': Baby,
  'sports-outdoors': Dumbbell,
  'consumer-electronics': Cpu,
  'home-improvement': Wrench,
  automobiles: Car,
  'phones-accessories': Smartphone,
  'computer-office': Monitor,
}

export const serviceIcons: Record<string, LucideIcon> = {
  'top-selling': Flame,
  'free-store': Store,
  escrow: ShieldCheck,
  prime: Crown,
  odm: PenTool,
  blind: Package,
  pod: Printer,
  'fast-shipping': Truck,
  fulfilment: Clock,
  'buy-store': Repeat,
  payment: Wallet,
  ads: Megaphone,
}
