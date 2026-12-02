import type { StoreProductDetail, StoreVariant } from '../../shared'

export const OPTION_KEYS = ['color', 'memory', 'storage'] as const
export type OptionKey = (typeof OPTION_KEYS)[number]

export const OPTION_LABELS: Record<OptionKey, string> = { color: 'Colour', memory: 'Memory', storage: 'Storage' }

export interface OptionGroup {
  key: OptionKey
  label: string
  values: string[]
}

/** Option groups in a fixed order (colour → memory → storage), values in variant order. */
export function optionGroups(variants: StoreVariant[]): OptionGroup[] {
  return OPTION_KEYS.flatMap((key) => {
    const values: string[] = []
    for (const v of variants) {
      const value = v.options[key]
      if (value && !values.includes(value)) values.push(value)
    }
    return values.length ? [{ key, label: OPTION_LABELS[key], values }] : []
  })
}

export type ChipState = 'selected' | 'available' | 'soldout' | 'unavailable'

/**
 * Groups are chosen top-down: a chip is offered when some variant has it together with the choices in the groups
 * above it. Lower groups adjust to fit, so the shopper can always switch colour without getting stuck.
 */
function candidates(variants: StoreVariant[], groups: OptionGroup[], selected: StoreVariant, key: OptionKey, value: string) {
  const above = groups.slice(0, groups.findIndex((g) => g.key === key)).map((g) => g.key)
  return variants.filter((v) => v.options[key] === value && above.every((k) => v.options[k] === selected.options[k]))
}

export function chipState(variants: StoreVariant[], groups: OptionGroup[], selected: StoreVariant, key: OptionKey, value: string): ChipState {
  const list = candidates(variants, groups, selected, key, value)
  if (!list.length) return 'unavailable'
  if (selected.options[key] === value) return 'selected'
  return list.some((v) => v.inStock) ? 'available' : 'soldout'
}

/** The variant for a chip click: keeps as many of the other current choices as possible, preferring stock. */
export function chooseOption(variants: StoreVariant[], groups: OptionGroup[], selected: StoreVariant, key: OptionKey, value: string): StoreVariant | null {
  const list = candidates(variants, groups, selected, key, value)
  if (!list.length) return null
  const score = (v: StoreVariant) => groups.filter((g) => g.key !== key && v.options[g.key] === selected.options[g.key]).length * 2 + (v.inStock ? 1 : 0)
  return list.reduce((best, v) => (score(v) > score(best) ? v : best), list[0])
}

/** The variant named by `?v=<sku>`, else the first in stock, else the first. */
export function initialVariant(p: StoreProductDetail, sku?: string | null): StoreVariant | null {
  if (sku) {
    const hit = p.variants.find((v) => v.sku.toLowerCase() === sku.toLowerCase())
    if (hit) return hit
  }
  return p.variants.find((v) => v.inStock) ?? p.variants[0] ?? null
}

/** Stock line for a variant, e.g. "Only 3 left". */
export function stockLine(v: StoreVariant | null): { text: string; tone: 'ok' | 'low' | 'out' } {
  if (!v || !v.inStock) return { text: 'Out of stock', tone: 'out' }
  if (v.lowStock) return { text: `Only ${v.lowStock} left`, tone: 'low' }
  return { text: 'In stock', tone: 'ok' }
}

/** Most a shopper may put in the bag at once for this variant. */
export const maxQuantity = (v: StoreVariant | null) => (!v || !v.inStock ? 0 : Math.min(9, v.lowStock ?? 9))

/** Gallery images for the page: the variant's own photo first if it isn't already in the list. */
export function galleryImages(p: StoreProductDetail): { url: string; alt: string; variantId: string | null }[] {
  const list = p.images.map((i) => ({ url: i.url, alt: i.alt ?? p.name, variantId: i.variantId }))
  for (const v of p.variants) {
    if (v.image && !list.some((i) => i.url === v.image)) list.push({ url: v.image, alt: `${p.name} — ${v.name}`, variantId: v.id })
  }
  return list
}

/** Which image to show for a variant: its tagged image, else its own photo, else the first. */
export function imageIndexFor(images: { url: string; variantId: string | null }[], v: StoreVariant | null): number {
  if (!v) return 0
  const tagged = images.findIndex((i) => i.variantId === v.id)
  if (tagged >= 0) return tagged
  const own = v.image ? images.findIndex((i) => i.url === v.image) : -1
  return own >= 0 ? own : 0
}

/** "32GB" with unit "GB" stays "32GB"; "16" with unit "″" becomes "16″". */
export function specText(s: { value: string; unit: string | null }): string {
  if (!s.unit) return s.value
  const v = s.value.trim()
  if (v.toLowerCase().endsWith(s.unit.toLowerCase())) return v
  return /^[a-z]/i.test(s.unit) ? `${v} ${s.unit}` : `${v}${s.unit}`
}

/** 3D models the landing page can render (mirrors ModelKind without importing three.js). */
export const MODEL_KINDS = ['laptop', 'monitor', 'tower', 'compact', 'keyboard', 'mouse', 'headphones', 'ssd', 'dock'] as const
export type Model3D = (typeof MODEL_KINDS)[number]
export const isModel3D = (m: string | null): m is Model3D => !!m && (MODEL_KINDS as readonly string[]).includes(m)
