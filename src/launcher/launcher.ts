// Tiny, dependency-free launcher for store pages: opens a product's guide
// (one self-contained HTML file) in a fullscreen overlay iframe.
//
//   <script src="toy-guide-launcher.js"></script>
//   <button data-toy-guide="https://cdn.example/modu-dreamer.html" data-toy-guide-sku="M-SET-DRE-BO-DG">3D Kurulum Rehberi</button>
//
// or from script: ToyGuide.open({ src, lang, colorway, sku, build }).
// Closes on Esc, on the browser's Back button, and when the guide asks
// (postMessage { type: 'toy-guide:close' } from its own iframe).

export interface OpenOptions {
  /** URL of the product's guide HTML. */
  src: string
  lang?: string
  colorway?: string
  /** Store SKU / supplier code; the guide maps it to a colourway. */
  sku?: string
  build?: string
  /** Try the Fullscreen API (default true). Falls back to a full-viewport overlay. */
  fullscreen?: boolean
  onClose?: () => void
}

export interface GuideHandle {
  close(): void
}

let current: GuideHandle | null = null

export function open(opts: OpenOptions): GuideHandle {
  current?.close()
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null

  const url = new URL(opts.src, location.href)
  const lang = opts.lang ?? document.documentElement.lang
  if (lang) url.searchParams.set('lang', lang.slice(0, 2).toLowerCase())
  if (opts.colorway) url.searchParams.set('colorway', opts.colorway)
  if (opts.sku) url.searchParams.set('sku', opts.sku)
  if (opts.build) url.searchParams.set('build', opts.build)

  const overlay = document.createElement('div')
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2147483000;background:#f4efe8;opacity:0;transition:opacity .2s ease;'
  const frame = document.createElement('iframe')
  frame.src = url.href
  frame.title = '3D'
  frame.allow = 'fullscreen'
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#f4efe8;'
  overlay.appendChild(frame)
  document.body.appendChild(overlay)
  requestAnimationFrame(() => (overlay.style.opacity = '1'))
  frame.addEventListener('load', () => frame.focus())

  const root = document.documentElement
  const prevOverflow = root.style.overflow
  root.style.overflow = 'hidden'

  // Back button closes the guide instead of leaving the product page.
  history.pushState({ toyGuide: true }, '')
  let closed = false

  const onMessage = (e: MessageEvent) => {
    if (e.source === frame.contentWindow && (e.data as { type?: string } | null)?.type === 'toy-guide:close') close()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  const onPop = () => close(true)

  function close(fromHistory = false) {
    if (closed) return
    closed = true
    window.removeEventListener('message', onMessage)
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('popstate', onPop)
    if (document.fullscreenElement === overlay) void document.exitFullscreen().catch(() => undefined)
    overlay.style.opacity = '0'
    setTimeout(() => overlay.remove(), 200)
    root.style.overflow = prevOverflow
    if (!fromHistory && (history.state as { toyGuide?: boolean } | null)?.toyGuide) history.back()
    opener?.focus()
    if (current === handle) current = null
    opts.onClose?.()
  }

  window.addEventListener('message', onMessage)
  window.addEventListener('keydown', onKey)
  window.addEventListener('popstate', onPop)

  if (opts.fullscreen !== false && overlay.requestFullscreen) {
    overlay.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined)
  }

  const handle: GuideHandle = { close: () => close() }
  current = handle
  return handle
}

/** Wire up every [data-toy-guide] element on the page. */
export function attach(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-toy-guide]').forEach((el) => {
    if (el.dataset.toyGuideBound) return
    el.dataset.toyGuideBound = '1'
    el.addEventListener('click', (e) => {
      e.preventDefault()
      open({
        src: el.dataset.toyGuide!,
        colorway: el.dataset.toyGuideColorway,
        sku: el.dataset.toyGuideSku,
        build: el.dataset.toyGuideBuild,
      })
    })
  })
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => attach())
  else attach()
}
