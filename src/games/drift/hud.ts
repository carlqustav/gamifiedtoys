// The drift game's HUD, in plain DOM over the canvas: timer, score, lap,
// the running drift, toasts, the arcade buttons (◀ reset ▶, together at the
// bottom centre), and the start and end cards. Every word can be said again in
// another language mid-game (setLang), the open card included.
import type { Lang } from '../../engine/kit'
import { iconSvg, type IconName } from '../../icons'
import './drift.css'
import { ENDINGS, formatPoints, say, type DriftKey } from './text'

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

export interface HudState {
  timeLeft: number
  score: number
  lap: number
  drifting: boolean
  /** Everything the drift is multiplied by (drift multiplier × lap bonus). */
  multiplier: number
  /** 1 + 0.5 per finished lap. */
  lapBonus: number
  pending: number
}

export interface EndStats {
  score: number
  best: number
  previousBest: number
  bestDrift: number
  laps: number
  crashes: number
}

export class DriftHud {
  readonly root: HTMLElement
  /** Steering held on screen: -1 right, 1 left, 0 none. */
  readonly held = { left: false, right: false }
  private lang: Lang
  /** Re-say each fixed label in the current language. */
  private readonly relabel: Array<() => void> = []
  /** Draw the open card again (after a language change). */
  private redraw: (() => void) | null = null
  private state: HudState | null = null
  private readonly time: HTMLElement
  private readonly score: HTMLElement
  private readonly lap: HTMLElement
  private readonly drift: HTMLElement
  private readonly mult: HTMLElement
  private readonly pending: HTMLElement
  private readonly toasts: HTMLElement
  private readonly count: HTMLElement
  private readonly steer: HTMLElement
  private card: HTMLElement | null = null
  private last = { time: '', score: '', lap: '', mult: '', pending: '', drifting: false }
  private static readonly FRESH = { time: '', score: '', lap: '', mult: '', pending: '', drifting: false }

  constructor(host: HTMLElement, lang: Lang, onExit: () => void, onReset: () => void) {
    this.lang = lang
    const root = el('div', 'dg')
    this.root = root

    const top = el('div', 'dg-top', root)
    const side = el('div', 'dg-side', top)
    const exit = iconButton('dg-btn dg-exit', 'close', '', side, 26)
    this.label(exit, 'exit')
    // Mid-round the cross asks first (owner's request); before or after a round it just leaves.
    exit.addEventListener('click', () => (this.root.classList.contains('dg-playing') ? this.askExit(onExit) : onExit()))
    this.time = el('div', 'dg-time', top)
    this.time.setAttribute('role', 'timer')
    const sc = el('div', 'dg-score', top)
    this.text(el('span', 'dg-label', sc), 'score')
    this.score = el('b', 'dg-score-n', sc, '0')
    this.lap = el('span', 'dg-lap', sc)

    this.drift = el('div', 'dg-drift', root)
    this.drift.hidden = true
    this.text(el('span', 'dg-drift-label', this.drift), 'drift')
    this.mult = el('span', 'dg-mult', this.drift)
    this.pending = el('b', 'dg-pending', this.drift)

    this.toasts = el('div', 'dg-toasts', root)
    this.toasts.setAttribute('aria-live', 'polite')
    this.count = el('div', 'dg-count', root)
    this.count.hidden = true

    this.steer = el('div', 'dg-steer', root)
    this.steer.hidden = true

    for (const side of ['left', 'right'] as const) {
      // Reset sits between the two, a smaller arcade button of its own.
      if (side === 'right') {
        const reset = iconButton('dg-btn dg-arcade dg-reset', 'restart', '', this.steer, 34)
        this.label(reset, 'reset')
        reset.addEventListener('click', () => onReset())
        reset.tabIndex = -1
      }
      const b = iconButton(`dg-btn dg-arcade dg-steer-btn dg-${side}`, side === 'left' ? 'chevronLeft' : 'chevronRight', '', this.steer, 56)
      this.label(b, side)
      const down = (e: PointerEvent) => {
        e.preventDefault()
        b.setPointerCapture?.(e.pointerId)
        this.held[side] = true
        b.classList.add('dg-on')
      }
      const up = () => {
        this.held[side] = false
        b.classList.remove('dg-on')
      }
      b.addEventListener('pointerdown', down)
      b.addEventListener('pointerup', up)
      b.addEventListener('pointercancel', up)
      b.addEventListener('lostpointercapture', up)
      b.addEventListener('contextmenu', (e) => e.preventDefault())
      // Keyboard users steer with the arrow keys; keep the buttons out of the tab order.
      b.tabIndex = -1
    }

    host.appendChild(root)
  }

  private text<E extends HTMLElement>(e: E, key: DriftKey): E {
    const f = () => {
      e.textContent = this.say(key)
    }
    f()
    this.relabel.push(f)
    return e
  }

  private label(b: HTMLElement, key: DriftKey): void {
    const f = () => {
      b.setAttribute('aria-label', this.say(key))
      b.title = this.say(key)
    }
    f()
    this.relabel.push(f)
  }

  /** Switch language mid-game: labels, the live numbers and any open card. */
  setLang(lang: Lang): void {
    if (lang === this.lang) return
    this.lang = lang
    for (const f of this.relabel) f()
    this.last = { ...DriftHud.FRESH }
    if (this.state) this.update(this.state)
    this.redraw?.()
  }

  private say(key: DriftKey, vars?: Record<string, string | number>): string {
    return say(this.lang, key, vars)
  }

  private points(n: number): string {
    return formatPoints(this.lang, n)
  }

  /** A multiplier, ×1.5 or ×1,5. */
  private times(m: number): string {
    return `×${(Math.round(m * 10) / 10).toLocaleString(this.lang === 'tr' ? 'tr-TR' : 'en-US')}`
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

  update(s: HudState): void {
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
    const lap = this.say('lap', { n: s.lap }) + (s.lapBonus > 1 ? ` · ${this.times(s.lapBonus)}` : '')
    if (lap !== this.last.lap) {
      this.lap.textContent = lap
      this.last.lap = lap
    }
    if (s.drifting !== this.last.drifting) {
      this.drift.hidden = !s.drifting
      this.last.drifting = s.drifting
    }
    if (s.drifting) {
      const mult = this.times(s.multiplier)
      if (mult !== this.last.mult) {
        this.mult.textContent = mult
        this.mult.classList.remove('dg-pop')
        void this.mult.offsetWidth
        this.mult.classList.add('dg-pop')
        this.last.mult = mult
      }
      const pending = `+${this.points(s.pending)}`
      if (pending !== this.last.pending) {
        this.pending.textContent = pending
        this.last.pending = pending
      }
    } else this.last.mult = ''
  }

  toast(kind: 'bank' | 'crash' | 'lap' | 'reset', text: string, sub?: string): void {
    const t = el('div', `dg-toast dg-toast-${kind}`, this.toasts, text)
    if (sub) el('span', 'dg-toast-sub', t, sub)
    const drop = () => t.remove()
    t.addEventListener('animationend', drop)
    setTimeout(drop, 2000)
    while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove()
  }

  bank(points: number, multiplier: number): void {
    this.toast('bank', `+${this.points(points)}`, multiplier > 1 ? this.times(multiplier) : undefined)
  }

  crash(lost: number): void {
    this.toast('crash', this.say('crash'), lost > 0 ? `−${this.points(lost)}` : undefined)
  }

  wasReset(lost: number): void {
    this.toast('reset', this.say('resetDone'), lost > 0 ? `−${this.points(lost)}` : undefined)
  }

  lapDone(n: number, bonus: number): void {
    this.toast('lap', this.say('lapDone', { n }), this.say('lapBonus', { m: this.times(bonus).slice(1) }))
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
    h.id = 'dg-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, this.say('intro'))
    const list = el('ul', 'dg-how', card)
    for (const k of ['howSteer', 'howTrack', 'howDrift', 'howBank', 'howTime'] as const) el('li', '', list, this.say(k))
    if (best > 0) el('p', 'dg-best', card, this.say('yourBest', { n: this.points(best) }))
    const go = el('button', 'dg-cta', card, this.say('start'))
    go.type = 'button'
    go.addEventListener('click', onStart)
    go.focus({ preventScroll: true })
  }

  end(stats: EndStats, endingIndex: number, onAgain: () => void, onBack: () => void): void {
    const ending = ENDINGS[endingIndex % ENDINGS.length]
    const card = this.openCard('dg-end')
    this.redraw = () => this.end(stats, endingIndex, onAgain, onBack)
    const icon = el('div', 'dg-end-icon', card)
    icon.innerHTML = iconSvg(ending.icon, 44)
    el('p', 'dg-kicker', card, this.say('timeUp'))
    const h = el('h2', 'dg-card-title', card, ending.title[this.lang])
    h.id = 'dg-end-title'
    card.setAttribute('aria-labelledby', h.id)
    el('p', 'dg-card-lead', card, ending.line[this.lang])
    const total = el('p', 'dg-total', card)
    el('b', '', total, this.points(stats.score))
    el('span', '', total, ` ${this.say('points')}`)
    if (stats.score > 0 && stats.score >= stats.best && stats.score > stats.previousBest) el('p', 'dg-best dg-new', card, this.say('newBest'))
    else if (stats.best > 0) el('p', 'dg-best', card, this.say('yourBest', { n: this.points(stats.best) }))
    const dl = el('dl', 'dg-stats', card)
    for (const [k, v] of [
      ['bestDrift', this.points(stats.bestDrift)],
      ['laps', String(stats.laps)],
      ['crashes', String(stats.crashes)],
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
