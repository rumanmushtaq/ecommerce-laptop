import { Banknote, FileCheck2, PackageCheck, RotateCcw, Scale, ShieldCheck, ShoppingBag, Truck, UserRound, Lock, type LucideIcon } from 'lucide-react'
import { RETURN_WINDOW_DAYS } from '@/shared'

export interface TermsSection {
  id: string
  icon: LucideIcon
  title: string
  /** One plain sentence, shown highlighted above the full clauses */
  short: string
  clauses: string[]
}

export const TERMS_UPDATED = '30 December 2026'

/** Starter terms: the wording is a placeholder until the shop owner has it reviewed. Shown on /terms and at sign-up. */
export const TERMS: TermsSection[] = [
  {
    id: 'agreement',
    icon: FileCheck2,
    title: 'Our agreement',
    short: 'By creating an account or placing an order, you agree to these terms.',
    clauses: [
      'These terms apply to everyone who visits, creates an account with or buys from Elite IT Traders.',
      'You must be at least 18 years old to order, or have the permission of a parent or guardian who accepts these terms for you.',
      'If you do not agree with any part of these terms, please do not create an account or place an order.',
    ],
  },
  {
    id: 'account',
    icon: UserRound,
    title: 'Your account',
    short: 'Give us correct details and keep your password to yourself.',
    clauses: [
      'Your name, email and mobile number must be correct, because we use them to confirm and deliver your orders.',
      'You are responsible for what happens in your account. Tell us straight away if you think someone else has used it.',
      'We may pause or close an account that is used for fraud, fake orders or abuse of our staff or riders.',
    ],
  },
  {
    id: 'products',
    icon: ShoppingBag,
    title: 'Products and prices',
    short: 'Prices are in Pakistani rupees and include taxes.',
    clauses: [
      'We describe and photograph every product with care. Colours and packaging can look slightly different in real life.',
      'Prices and offers can change at any time, but never for an order we have already confirmed.',
      'If a price is clearly a mistake, we will contact you before sending anything. You can then pay the right price or cancel.',
    ],
  },
  {
    id: 'orders',
    icon: PackageCheck,
    title: 'Orders',
    short: 'An order is final once we confirm it. We may call you first.',
    clauses: [
      'After you order, we may call your mobile number to confirm the items and address. Orders we cannot confirm may be cancelled.',
      'All products depend on stock. If something runs out after you order, we will offer a replacement or cancel that item.',
      'You can cancel free of charge at any time before your order leaves our warehouse.',
    ],
  },
  {
    id: 'payment',
    icon: Banknote,
    title: 'Payment',
    short: 'Pay in cash when your order arrives.',
    clauses: [
      'We take cash on delivery. Nothing is charged when you place the order.',
      'Please have the full amount ready. The rider can only hand over the parcel once it has been paid for.',
      'If parcels are refused without a reason more than once, we may ask for payment in advance on future orders.',
    ],
  },
  {
    id: 'delivery',
    icon: Truck,
    title: 'Delivery',
    short: 'Most orders arrive within 2 to 4 days.',
    clauses: [
      'Delivery times are estimates. Weather, public holidays and remote areas can add extra days.',
      'Any delivery fee is shown at checkout before you place the order.',
      'Check the parcel when it arrives. If it is damaged or open, take photos and tell us within 48 hours.',
    ],
  },
  {
    id: 'returns',
    icon: RotateCcw,
    title: 'Returns and refunds',
    short: `Changed your mind? You have ${RETURN_WINDOW_DAYS} days after delivery.`,
    clauses: [
      `You can ask for a return within ${RETURN_WINDOW_DAYS} days of delivery. We arrange a free pickup from your door.`,
      'Items must come back complete, with their box, accessories and any free gifts, and without damage caused by use.',
      'We send your refund within 7 working days of receiving and checking the item.',
    ],
  },
  {
    id: 'warranty',
    icon: ShieldCheck,
    title: 'Warranty',
    short: 'Our 2-year store warranty comes on top of the maker’s cover.',
    clauses: [
      'The warranty covers faults in materials and workmanship. We repair the item, or replace it if a repair is not possible.',
      'It does not cover drops, liquid, power surges, normal wear, or repairs done by anyone else.',
      'Please back up your data before sending a device to us. We cannot be responsible for files lost during a repair.',
    ],
  },
  {
    id: 'privacy',
    icon: Lock,
    title: 'Your privacy',
    short: 'We use your details to run your orders, and we never sell them.',
    clauses: [
      'We keep your name, contact details, addresses and order history so we can deliver, support and protect your purchases.',
      'We share only what is needed with the courier who brings your order.',
      'You can ask us to correct your details or delete your account at any time. We may keep order records where the law requires it.',
    ],
  },
  {
    id: 'law',
    icon: Scale,
    title: 'Responsibility and changes',
    short: 'We stand behind what we sell, under the laws of Pakistan.',
    clauses: [
      'Our responsibility for any order is limited to the amount you paid for it, except where the law gives you more.',
      'We may update these terms. The date at the top always shows the latest version, and each order follows the terms in place when it was made.',
      'These terms follow the laws of Pakistan. If something goes wrong, talk to us first and we will try to settle it fairly.',
    ],
  },
]
