// The guide is a page of its own: the store links to it in the same tab. Its
// back button returns to the product page, through the browser history when
// that is where the shopper came from (the page then comes back as they left
// it), otherwise by loading the `return` URL the store passed, if that URL is
// ours. Pure, so it can be tested without a browser.

/** Sites the back button may lead to, besides the guide's own. */
export const STORE_HOSTS: readonly string[] = ['hupalupa.store']

/**
 * `raw` as an absolute URL, or null unless it is http(s) on the guide's own
 * origin or a store host. Anything else (other sites, javascript: URLs) is
 * dropped, so a link can't use the guide to send people elsewhere.
 */
export function safeReturnUrl(raw: string | null, here: string): string | null {
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw, here)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const store = STORE_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
  return url.origin === new URL(here).origin || store ? url.href : null
}

export interface PageArrival {
  /** location.href of the guide. */
  readonly here: string
  /** safeReturnUrl() of the `return` parameter. */
  readonly returnUrl: string | null
  /** document.referrer: the whole URL from the same site, only its origin from another. */
  readonly referrer: string
  /** history.length when the page loaded, before the guide added entries of its own. */
  readonly historyLength: number
}

/** How the back button returns to the product page. */
export interface WayBack {
  /** The product page, for the link (and for opening it in a new tab); null when only the history knows it. */
  readonly href: string | null
  /** Go back through the browser history instead of loading href. */
  readonly viaHistory: boolean
}

const originOf = (u: string): string | null => {
  try {
    return new URL(u).origin
  } catch {
    return null
  }
}

/** The back button's way to the product page, or null when there is none (the button is then left out). */
export function wayBack({ here, returnUrl, referrer, historyLength }: PageArrival): WayBack | null {
  const cameFromStore = historyLength > 1 && safeReturnUrl(referrer, here) !== null
  if (cameFromStore && (!returnUrl || originOf(referrer) === originOf(returnUrl))) return { href: returnUrl, viaHistory: true }
  if (returnUrl) return { href: returnUrl, viaHistory: false }
  return null
}

/** The `step` URL parameter: a whole number (0 = parts), or null for the finished build. */
export function parseStep(raw: string | null): number | null {
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : null
}
