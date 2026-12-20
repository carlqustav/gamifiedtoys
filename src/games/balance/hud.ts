// Balance Tower's HUD, in plain DOM over the canvas. It wears the drift game's
// look (drift.css): timer, score, toasts, the arcade buttons, and the start
// and end cards. Every word can be said again in another language mid-game
// (setLang), the open card included.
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
  /** The build's height above the board (cm), and the multiplier it gives. */
  height: number
  multiplier: number
}

export interface BalanceEndStats {
  score: number
  best: number
  previousBest: number
  joined: number
  dropped: number
  /** cm */
  height: number
}

export class BalanceHud {
  readonly root: HTMLElement
  private lang: Lang
  /** Re-say each fixed label in the current language. */
  private readonly relabel: Array<() => void> = []
  /** Draw the open card again (after a language change). */
  private redraw: (() => void) | null = null
  private state: BalanceHudState | null = null
  private readonly time: HTMLElement
  private readonly score: HTMLElement
  private readonly height: HTMLElement
  private readonly toasts: HTMLElement
  private readonly count: HTMLElement
  private readonly hint: HTMLElement
  private card: HTMLElement | null = null
  private last = { time: '', score: '', height: '' }

  constructor(host: HTMLElement, lang: Lang, onExit: () => void) {
    this.lang = lang
    const root = el('div', 'dg')
    this.root = root
    const top = el('div', 'dg-top', root)
    const side = el('div', 'dg-side', top)
    const exit = iconButton('dg-btn dg-exit', 'close', '', side, 26)
    this.relabel.push(() => {
      exit.setAttribute('aria-label', this.say('exit'))
      exit.title = this.say('exit')
    })
    // Mid-round the cross asks first (owner's request); before or after a round it just leaves.
    exit.addEventListener('click', () => (this.root.classList.contains('dg-playing') ? this.askExit(onExit) : onExit()))
    this.time = el('div', 'dg-time', top)
    this.time.setAttribute('role', 'timer')
    const sc = el('div', 'dg-score', top)
    const label = el('span', 'dg-label', sc)
    this.relabel.push(() => (label.textContent = this.say('score')))
    this.score = el('b', 'dg-score-n', sc, '0')
    this.height = el('span', 'dg-lap', sc)
    this.relabel.push(() => (this.height.title = this.say('heightLabel')))

    this.toasts = el('div', 'dg-toasts', root)
    this.toasts.setAttribute('aria-live', 'polite')
    this.count = el('div', 'dg-count', root)
    this.count.hidden = true

    // Played by dragging the board (BalanceMinigame), so no steering buttons:
    // a hint under the board until the first drag.
    const hint = el('div', 'dg-drag-hint', root)
    this.hint = hint
    this.relabel.push(() => (hint.textContent = this.say('dragHint')))
    this.hint.hidden = true
    for (const f of this.relabel) f()
    host.appendChild(root)
  }

  /** Switch language mid-game: labels, the live numbers and any open card. */
  setLang(lang: Lang): void {
    if (lang === this.lang) return
    this.lang = lang
    for (const f of this.relabel) f()
    this.last = { time: '', score: '', height: '' }
    if (this.state) this.update(this.state)
    this.redraw?.()
  }

  private say(key: BalanceKey, vars?: Record<string, string | number>): string {
    return say(this.lang, key, vars)
  }

  private points(n: number): string {
    return formatPoints(this.lang, n)
  }

  setPlaying(on: boolean): void {
    this.root.classList.toggle('dg-playing', on)
    this.hint.hidden = !on
  }

  /** The player has grabbed the board: the hint has done its job. */
  dragged(): void {
    this.hint.hidden = true
  }

  update(s: BalanceHudState): void {
    this.state = s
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
    const height = this.say('height', { n: Math.round(s.height), m: this.multiplier(s.multiplier) })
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

  private multiplier(m: number): string {
    return this.lang === 'tr' ? String(m).replace('.', ',') : String(m)
  }

  /** A piece joined the build. */
  joined(points: number, multiplier: number): void {
    this.toast('bank', `+${this.points(points)}`, multiplier > 1 ? `×${this.multiplier(multiplier)}` : undefined)
  }

  /** A piece reached the floor. */
  dropped(): void {
    this.toast('crash', this.say('lost'))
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
    // The leave question covers everything; the start and end cards leave
    // the cross, timer and score above their shade (dg-shade-open).
    const shade = el('div', cls === 'dg-confirm' ? 'dg-shade' : 'dg-shade dg-shade-open', this.root)
    const card = el('div', `dg-card ${cls}`, shade)
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-modal', 'true')
    this.card = shade
    return card
  }

  closeCard(): void {
    this.card?.remove()
    this.card = null
    this.redraw = null
    this.asking = false
  }

  /** While the exit question is open the round stands still (the game checks this). */
  get paused(): boolean {
    return this.asking
  }

  private asking = false

  /** "Leave the game?": leave, or carry on where the round stopped. */
  private askExit(onExit: () => void): void {
    const card = this.openCard('dg-confirm')
    this.asking = true
    this.redraw = () => this.askExit(onExit)
    const h = el('h2', 'dg-card-title', card, this.say('exitAsk'))
    h.id = 'dg-confirm-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, this.say('exitLead'))
    const actions = el('div', 'dg-actions', card)
    const stay = el('button', 'dg-cta', actions, this.say('exitNo'))
    stay.type = 'button'
    stay.addEventListener('click', () => this.closeCard())
    const leave = el('button', 'dg-secondary dg-leave', actions, this.say('exitYes'))
    leave.type = 'button'
    leave.addEventListener('click', () => {
      this.closeCard()
      onExit()
    })
    stay.focus({ preventScroll: true })
  }

  /** The start card; `best` is the game's best score so far (see engine/scores.ts). */
  intro(onStart: () => void, best = 0): void {
    const card = this.openCard('dg-intro')
    this.redraw = () => this.intro(onStart, best)
    const h = el('h2', 'dg-card-title', card, this.say('title'))
    h.id = 'bt-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, this.say('intro'))
    const list = el('ul', 'dg-how', card)
    for (const k of ['howMove', 'howSettle', 'howBalance', 'howHeight'] as const) el('li', '', list, this.say(k))
    if (best > 0) el('p', 'dg-best', card, this.say('yourBest', { n: this.points(best) }))
    const go = el('button', 'dg-cta', card, this.say('start'))
    go.type = 'button'
    go.addEventListener('click', onStart)
    go.focus({ preventScroll: true })
  }

  end(stats: BalanceEndStats, endingIndex: number, onAgain: () => void, onBack: () => void): void {
    const ending = ENDINGS[endingIndex % ENDINGS.length]
    const card = this.openCard('dg-end')
    this.redraw = () => this.end(stats, endingIndex, onAgain, onBack)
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
      ['joined', String(stats.joined)],
      ['dropped', String(stats.dropped)],
      ['tallest', this.say('cm', { n: Math.round(stats.height) })],
    ] as const) {
      const row = el('div', '', dl)
      el('dt', '', row, this.say(k))
      el('dd', '', row, v)
    }
    const actions = el('div', 'dg-actions', card)
    const again = el('button', 'dg-cta', actions, this.say('again'))
    again.type = 'button'
    again.addEventListener('click', onAgain)
    // Not wired to the store yet: it does nothing for now, like the builder's.
    const buy = el('button', 'dg-buy', actions)
    buy.type = 'button'
    buy.innerHTML = iconSvg('bag', 20)
    el('span', '', buy, this.say('buy'))
    const back = el('button', 'dg-secondary', actions, this.say('back'))
    back.type = 'button'
    back.addEventListener('click', onBack)
    again.focus({ preventScroll: true })
  }

  dispose(): void {
    this.root.remove()
  }
}
