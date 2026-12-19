// Balance Tower's HUD, in plain DOM over the canvas. It wears the drift game's
// look (drift.css): timer, score, toasts, the arcade buttons, and the start
// and end cards.
import type { Lang } from '../../engine/kit'
import { iconSvg, type IconName } from '../../icons'
import '../drift/drift.css'
import { ENDINGS, formatPoints } from '../drift/text'
import { say, type BalanceKey } from './text'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  e.className = cls
  if (text !== undefined) e.textContent = text
  parent?.appendChild(e)
  return e
}

function iconButton(cls: string, icon: IconName, label: string, parent: HTMLElement, size = 28): HTMLButtonElement {
  const b = el('button', cls, parent)
  b.type = 'button'
  b.setAttribute('aria-label', label)
  b.title = label
  b.innerHTML = iconSvg(icon, size)
  return b
}

export interface BalanceHudState {
  timeLeft: number
  score: number
  height: number
}

export interface BalanceEndStats {
  score: number
  best: number
  previousBest: number
  caught: number
  rows: number
  spills: number
}

export class BalanceHud {
  readonly root: HTMLElement
  readonly held = { left: false, right: false }
  private readonly lang: Lang
  private readonly time: HTMLElement
  private readonly score: HTMLElement
  private readonly height: HTMLElement
  private readonly toasts: HTMLElement
  private readonly count: HTMLElement
  private readonly steer: HTMLElement
  private card: HTMLElement | null = null
  private last = { time: '', score: '', height: '' }

  constructor(host: HTMLElement, lang: Lang, onExit: () => void) {
    this.lang = lang
    const root = el('div', 'dg')
    this.root = root
    const top = el('div', 'dg-top', root)
    const side = el('div', 'dg-side', top)
    iconButton('dg-btn dg-exit', 'close', this.say('exit'), side, 26).addEventListener('click', onExit)
    this.time = el('div', 'dg-time', top)
    this.time.setAttribute('role', 'timer')
    const sc = el('div', 'dg-score', top)
    el('span', 'dg-label', sc, this.say('score'))
    this.score = el('b', 'dg-score-n', sc, '0')
    this.height = el('span', 'dg-lap', sc)

    this.toasts = el('div', 'dg-toasts', root)
    this.toasts.setAttribute('aria-live', 'polite')
    this.count = el('div', 'dg-count', root)
    this.count.hidden = true

    this.steer = el('div', 'dg-steer', root)
    this.steer.hidden = true
    for (const s of ['left', 'right'] as const) {
      const b = iconButton(`dg-btn dg-steer-btn dg-${s}`, s === 'left' ? 'chevronLeft' : 'chevronRight', this.say(s), this.steer, 56)
      const down = (e: PointerEvent) => {
        e.preventDefault()
        b.setPointerCapture?.(e.pointerId)
        this.held[s] = true
        b.classList.add('dg-on')
      }
      const up = () => {
        this.held[s] = false
        b.classList.remove('dg-on')
      }
      b.addEventListener('pointerdown', down)
      b.addEventListener('pointerup', up)
      b.addEventListener('pointercancel', up)
      b.addEventListener('lostpointercapture', up)
      b.addEventListener('contextmenu', (e) => e.preventDefault())
      b.tabIndex = -1
    }
    host.appendChild(root)
  }

  private say(key: BalanceKey, vars?: Record<string, string | number>): string {
    return say(this.lang, key, vars)
  }

  private points(n: number): string {
    return formatPoints(this.lang, n)
  }

  setPlaying(on: boolean): void {
    this.steer.hidden = !on
    this.root.classList.toggle('dg-playing', on)
    if (!on) {
      this.held.left = false
      this.held.right = false
      for (const b of this.steer.querySelectorAll('.dg-on')) b.classList.remove('dg-on')
    }
  }

  update(s: BalanceHudState): void {
    const secs = Math.ceil(s.timeLeft)
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
    if (time !== this.last.time) {
      this.time.textContent = time
      this.time.classList.toggle('dg-hurry', secs <= 10 && secs > 0)
      this.last.time = time
    }
    const score = this.points(s.score)
    if (score !== this.last.score) {
      this.score.textContent = score
      this.last.score = score
    }
    const height = this.say('height', { n: s.height })
    if (height !== this.last.height) {
      this.height.textContent = height
      this.last.height = height
    }
  }

  toast(kind: 'bank' | 'crash' | 'lap' | 'reset', text: string, sub?: string): void {
    const t = el('div', `dg-toast dg-toast-${kind}`, this.toasts, text)
    if (sub) el('span', 'dg-toast-sub', t, sub)
    const drop = () => t.remove()
    t.addEventListener('animationend', drop)
    setTimeout(drop, 2000)
    while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove()
  }

  landed(points: number): void {
    this.toast('bank', `+${this.points(points)}`)
  }

  row(points: number): void {
    this.toast('lap', this.say('row'), `+${this.points(points)}`)
  }

  spilled(lost: number): void {
    this.toast('crash', this.say('spill'), lost > 0 ? `−${this.points(lost)}` : undefined)
  }

  missed(): void {
    this.toast('reset', this.say('miss'))
  }

  showCount(n: number | 'go'): void {
    this.count.hidden = false
    this.count.textContent = n === 'go' ? this.say('go') : String(n)
    this.count.classList.remove('dg-pop')
    void this.count.offsetWidth
    this.count.classList.add('dg-pop')
    if (n === 'go') setTimeout(() => (this.count.hidden = true), 700)
  }

  private openCard(cls: string): HTMLElement {
    this.closeCard()
    const shade = el('div', 'dg-shade', this.root)
    const card = el('div', `dg-card ${cls}`, shade)
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-modal', 'true')
    this.card = shade
    return card
  }

  closeCard(): void {
    this.card?.remove()
    this.card = null
  }

  intro(onStart: () => void): void {
    const card = this.openCard('dg-intro')
    const h = el('h2', 'dg-card-title', card, this.say('title'))
    h.id = 'bt-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, this.say('intro'))
    const list = el('ul', 'dg-how', card)
    for (const k of ['howMove', 'howBalance', 'howRow', 'howTime'] as const) el('li', '', list, this.say(k))
    const go = el('button', 'dg-cta', card, this.say('start'))
    go.type = 'button'
    go.addEventListener('click', onStart)
    go.focus({ preventScroll: true })
  }

  end(stats: BalanceEndStats, endingIndex: number, onAgain: () => void, onBack: () => void): void {
    const ending = ENDINGS[endingIndex % ENDINGS.length]
    const card = this.openCard('dg-end')
    const icon = el('div', 'dg-end-icon', card)
    icon.innerHTML = iconSvg(ending.icon, 44)
    el('p', 'dg-kicker', card, this.say('timeUp'))
    const h = el('h2', 'dg-card-title', card, ending.title[this.lang])
    h.id = 'bt-end-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, ending.line[this.lang])
    const total = el('p', 'dg-total', card)
    el('b', '', total, this.points(stats.score))
    el('span', '', total, ` ${this.say('points')}`)
    if (stats.score > 0 && stats.score >= stats.best && stats.score > stats.previousBest) el('p', 'dg-best dg-new', card, this.say('newBest'))
    else if (stats.best > 0) el('p', 'dg-best', card, this.say('yourBest', { n: this.points(stats.best) }))
    const dl = el('dl', 'dg-stats', card)
    for (const [k, v] of [
      ['caught', String(stats.caught)],
      ['rows', String(stats.rows)],
      ['spills', String(stats.spills)],
    ] as const) {
      const row = el('div', '', dl)
      el('dt', '', row, this.say(k))
      el('dd', '', row, v)
    }
    const actions = el('div', 'dg-actions', card)
    const again = el('button', 'dg-cta', actions, this.say('again'))
    again.type = 'button'
    again.addEventListener('click', onAgain)
    const back = el('button', 'dg-secondary', actions, this.say('back'))
    back.type = 'button'
    back.addEventListener('click', onBack)
    again.focus({ preventScroll: true })
  }

  dispose(): void {
    this.root.remove()
  }
}
