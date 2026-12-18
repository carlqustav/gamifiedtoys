// The four Dreamer colourways sold on hupalupa.store. All foam (blocks and foam
// wheels) is the first colour; the plastic (pegs, wheel hubs, swirly-wheel
// tops) is the second, as in MODU's product photos. Hex values are sampled
// from the store's product photos and nudged for the renderer.
import type { Colorway } from '../../engine/kit'

export const DREAMER_COLORWAYS: readonly Colorway[] = [
  {
    id: 'bo-dg',
    name: { tr: 'Yanık Turuncu / Tozlu Yeşil', en: 'Burnt Orange / Dusty Green' },
    // Muted terracotta: renders to the photos' lit and shaded tones under LIGHTING.
    block: '#c8785f',
    accent: '#cdd3bd',
  },
  {
    id: 'db-sb',
    name: { tr: 'Koyu Mavi / Gök Mavisi', en: 'Deep Blue / Sky Blue' },
    block: '#3d5878',
    accent: '#a5c8e0',
  },
  {
    id: 'sg-hy',
    name: { tr: 'Kum Grisi / Bal Sarısı', en: 'Sand Grey / Honey Yellow' },
    block: '#d8d4cb',
    accent: '#dda63c',
  },
  {
    id: 'om-fg',
    name: { tr: 'Okyanus Nanesi / Orman Yeşili', en: 'Ocean Mint / Forest Green' },
    block: '#9cc5b6',
    accent: '#2f5a45',
  },
]

/** Store SKU (supplier code) → colourway id, e.g. M-SET-DRE-BO-DG → bo-dg. */
export function colorwayFromSku(sku: string | null | undefined): string | undefined {
  const m = /DRE-([A-Z]{2}-[A-Z]{2})\s*$/i.exec(sku ?? '')
  if (!m) return undefined
  const id = m[1].toLowerCase()
  return DREAMER_COLORWAYS.some((c) => c.id === id) ? id : undefined
}

export const findColorway = (id: string | null | undefined): Colorway =>
  DREAMER_COLORWAYS.find((c) => c.id === id?.toLowerCase()) ?? DREAMER_COLORWAYS[0]
