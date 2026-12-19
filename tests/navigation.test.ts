import { describe, expect, it } from 'vitest'
import { parseStep, safeReturnUrl, wayBack } from '../src/ui/navigation'

const here = 'https://cdn.example.com/guides/modu-dreamer.html?lang=tr'
const product = 'https://hupalupa.store/modu-dreamer-set-burnt-orange-/-dusty-green-m-set-dre-bo-dg'
const store = 'https://hupalupa.store/'

describe('safeReturnUrl', () => {
  it('accepts store pages and the guide’s own site', () => {
    expect(safeReturnUrl(product, here)).toBe(product)
    expect(safeReturnUrl('https://www.hupalupa.store/x', here)).toBe('https://www.hupalupa.store/x')
    expect(safeReturnUrl('/demo/index.html', here)).toBe('https://cdn.example.com/demo/index.html')
  })

  it('drops other sites and non-http URLs', () => {
    expect(safeReturnUrl('https://evil.example/phish', here)).toBeNull()
    expect(safeReturnUrl('https://hupalupa.store.evil.example/', here)).toBeNull()
    expect(safeReturnUrl('https://evilhupalupa.store/', here)).toBeNull()
    expect(safeReturnUrl('//evil.example/x', here)).toBeNull()
    expect(safeReturnUrl('javascript:alert(1)', here)).toBeNull()
    expect(safeReturnUrl('data:text/html,hi', here)).toBeNull()
    expect(safeReturnUrl('http://[', here)).toBeNull()
    expect(safeReturnUrl('', here)).toBeNull()
    expect(safeReturnUrl(null, here)).toBeNull()
  })
})

describe('wayBack', () => {
  it('goes back through the history when the shopper came from the store page', () => {
    expect(wayBack({ here, returnUrl: product, referrer: store, historyLength: 3 })).toEqual({ href: product, viaHistory: true })
    expect(wayBack({ here, returnUrl: product, referrer: product, historyLength: 2 })).toEqual({ href: product, viaHistory: true })
  })

  it('goes back through the history for a plain store link without a return URL', () => {
    expect(wayBack({ here, returnUrl: null, referrer: store, historyLength: 2 })).toEqual({ href: null, viaHistory: true })
    expect(wayBack({ here, returnUrl: null, referrer: 'https://cdn.example.com/demo/', historyLength: 2 })).toEqual({ href: null, viaHistory: true })
  })

  it('loads the return URL in a new tab, or when the shopper came from elsewhere', () => {
    expect(wayBack({ here, returnUrl: product, referrer: store, historyLength: 1 })).toEqual({ href: product, viaHistory: false })
    expect(wayBack({ here, returnUrl: product, referrer: 'https://www.google.com/', historyLength: 4 })).toEqual({ href: product, viaHistory: false })
    expect(wayBack({ here, returnUrl: product, referrer: '', historyLength: 3 })).toEqual({ href: product, viaHistory: false })
  })

  it('has no way back when nothing says where the product page is', () => {
    expect(wayBack({ here, returnUrl: null, referrer: '', historyLength: 1 })).toBeNull()
    expect(wayBack({ here, returnUrl: null, referrer: '', historyLength: 3 })).toBeNull()
    expect(wayBack({ here, returnUrl: null, referrer: 'https://www.google.com/', historyLength: 3 })).toBeNull()
  })
})

describe('parseStep', () => {
  it('reads whole step numbers and nothing else', () => {
    expect(parseStep(null)).toBeNull()
    expect(parseStep('0')).toBe(0)
    expect(parseStep('7')).toBe(7)
    expect(parseStep('-1')).toBeNull()
    expect(parseStep('2.5')).toBeNull()
    expect(parseStep('abc')).toBeNull()
  })
})
