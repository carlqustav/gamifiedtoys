// Tiny, dependency-free launcher for store pages. A product's guide is a page
// of its own (one self-contained HTML file) that opens in the same tab; its
// back button returns to the product page. The launcher only builds the
// guide's address: the page's language, the colourway or SKU, and `return`,
// the product page to come back to.
//
//   <script src="toy-guide-launcher.js" defer></script>
//   <a href="https://cdn.example/modu-dreamer.html" data-toy-guide data-toy-guide-sku="M-SET-DRE-BO-DG">3D Kurulum Rehberi</a>
//
// The link works without the script too, in the default colourway.
// From script: ToyGuide.open({ src, lang, colorway, sku, build }).

export interface GuideOptions {
  /** URL of the product's guide page. */
  src: string
  /** Defaults to the page's <html lang>. */
  lang?: string
  colorway?: string
  /** Store SKU / supplier code; the guide maps it to a colourway. */
  sku?: string
  build?: string
  /** Where the guide's back button leads; defaults to this page. */
  returnUrl?: string
}

/** The guide's address for these options. */
export function guideUrl(opts: GuideOptions): string {
  const url = new URL(opts.src, location.href)
  const p = url.searchParams
  const lang = opts.lang ?? document.documentElement.lang
  if (lang) p.set('lang', lang.slice(0, 2).toLowerCase())
  if (opts.colorway) p.set('colorway', opts.colorway)
  if (opts.sku) p.set('sku', opts.sku)
  if (opts.build) p.set('build', opts.build)
  p.set('return', opts.returnUrl ?? location.href)
  return url.href
}

/** Go to the guide in this tab. */
export function open(opts: GuideOptions): void {
  location.assign(guideUrl(opts))
}

/**
 * Wire up every [data-toy-guide] element: its value, or a link's own href, is
 * the guide's URL. Links stay links, so opening them in a new tab works; other
 * elements go to the guide when clicked.
 */
export function attach(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-toy-guide]').forEach((el) => {
    const src = el.dataset.toyGuide || el.getAttribute('href')
    if (el.dataset.toyGuideBound || !src) return
    el.dataset.toyGuideBound = '1'
    const options = (): GuideOptions => ({
      src: el.dataset.toyGuide || src,
      colorway: el.dataset.toyGuideColorway,
      sku: el.dataset.toyGuideSku,
      build: el.dataset.toyGuideBuild,
    })
    if (el instanceof HTMLAnchorElement) {
      // The page may change the colourway after this runs (a swatch, a
      // variant), so the href is brought up to date whenever the link may be
      // used: hovered, focused, pressed or right-clicked.
      const refresh = () => (el.href = guideUrl(options()))
      refresh()
      for (const type of ['pointerenter', 'pointerdown', 'focus', 'click', 'contextmenu']) el.addEventListener(type, refresh)
    } else {
      el.addEventListener('click', (e) => {
        e.preventDefault()
        open(options())
      })
    }
  })
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => attach())
  else attach()
}
