// One round of "Balance Tower", without any rendering. Blocks fall one at a
// time, mostly ones that fit a gap in the stack, sent over it; the player
// slides the balance board left and right to catch them, and each one sticks
// where it first touches, overhanging or not. The board rocks on its round
// block: weight off-centre tips it, and so does sliding it about (the stack
// leans back as the board speeds up), which is also how the player steadies it. Tipped too far, the top
// block slides off and takes its points with it. A row filled from end to end
// clears, Tetris-style. The three.js layer (BalanceMinigame) feeds it time and
// input and draws what it reports.
//
// 2D, in cm: x along the board, y up. The board's own frame is the build's
// frame (the Balance Board: a round block curved side down, the base on top).

export type PieceKind = 'square' | 'round' | 'angle'

/** Width of each block seen from the front, as it falls (all are 10 tall). */
export const PIECE_W: Readonly<Record<PieceKind, number>> = { square: 20, round: 30, angle: 20 }
export const PIECE_H = 10
const PIECE_MASS: Readonly<Record<PieceKind, number>> = { square: 1, round: 1.4, angle: 0.85 }
const PIECE_ODDS: readonly [PieceKind, number][] = [
  ['square', 0.45],
  ['round', 0.3],
  ['angle', 0.25],
]

/** The board's top, its half-length, and the centre of the round block's curve (build frame). */
export const BOARD_TOP = 20
export const BOARD_HALF = 25
export const PIVOT_Y = 10
export const ROLL_RADIUS = 10

export const ROUND_SECONDS = 60
export const COUNTDOWN_SECONDS = 3
/** Blocks appear this high (bottom, cm) and fall faster as the minute goes on (cm/s). */
export const SPAWN_Y = 175
const FALL_START = 32
const FALL_END = 85
const SPAWN_PAUSE = 0.45
/** How often the next block is one that fits a gap in the stack. */
const FIT_ODDS = 0.7
/** The board slides at up to this speed (cm/s) and reaches it quickly. */
const SLIDE_SPEED = 150
const SLIDE_GRIP = 7
/** Dragged, the board chases the finger: this fast at most, closing the gap at DRAG_GAIN per second. */
const DRAG_SPEED = 260
const DRAG_GAIN = 14
const DRAG_GRIP = 16
/** Tilt, rad: a block slides off past SPILL; the board's ends touch the floor at MAX_TILT. */
export const SPILL = 0.3
export const MAX_TILT = 0.4
/** Tilt dynamics: spring to where the load puts it, damping, and lean from the board's acceleration. */
const STIFF = 14
const DAMP = 3.2
const LEAN = 0.0024
const LOAD_GAIN = 0.032
const BOARD_MASS = 4
const SPILL_PAUSE = 0.55
/** A row counts as full when it covers this much of the board's 50 cm. */
export const ROW_FULL = 44
export const ROW_BONUS = 100
const SUBSTEP = 1 / 120

export interface Falling {
  readonly id: number
  readonly kind: PieceKind
  /** World x of its centre and y of its bottom. */
  x: number
  y: number
  vy: number
}

export interface Stacked {
  readonly id: number
  readonly kind: PieceKind
  /** Board-frame x of its centre. */
  readonly x: number
  /** 0 on the board, 1 on top of that, … */
  level: number
  readonly value: number
}

export type BalanceEvent =
  | { readonly type: 'count'; readonly n: number }
  | { readonly type: 'go' }
  | { readonly type: 'spawn'; readonly id: number; readonly kind: PieceKind }
  | { readonly type: 'land'; readonly id: number; readonly points: number }
  | { readonly type: 'row'; readonly ids: readonly number[]; readonly points: number }
  | { readonly type: 'spill'; readonly id: number; readonly lost: number; readonly dir: -1 | 1 }
  | { readonly type: 'miss'; readonly id: number }
  | { readonly type: 'over' }

export interface BalanceOptions {
  /** Half-width of the room the board can slide in (cm). */
  readonly arenaHalf: number
  readonly duration?: number
  readonly countdown?: number
  /** Random numbers in [0, 1); Math.random by default. */
  readonly random?: () => number
}

export type Phase = 'countdown' | 'running' | 'over'

interface Snapshot {
  boardX: number
  tilt: number
  fallY: number
}

export class BalanceGame {
  readonly arenaHalf: number
  readonly duration: number
  phase: Phase = 'countdown'
  timeLeft: number
  countdown: number
  /** Where the board is (its centre, world x) and how fast it slides. */
  boardX = 0
  boardV = 0
  /** Tilt, rad: positive lifts the right end (+x). */
  tilt = 0
  spin = 0
  score = 0
  caught = 0
  rows = 0
  spills = 0
  falling: Falling | null = null
  readonly stack: Stacked[] = []
  /** Where the player is dragging the board to (world x of its centre), or null when it is let go. */
  dragTo: number | null = null
  private readonly random: () => number
  private nextId = 1
  private spawnIn = 0.6
  private spillPause = 0
  private acc = 0
  private accel = 0
  private readonly prev: Snapshot = { boardX: 0, tilt: 0, fallY: 0 }

  constructor(opts: BalanceOptions) {
    this.arenaHalf = opts.arenaHalf
    this.duration = opts.duration ?? ROUND_SECONDS
    this.timeLeft = this.duration
    this.countdown = opts.countdown ?? COUNTDOWN_SECONDS
    this.random = opts.random ?? Math.random
    if (this.countdown <= 0) this.phase = 'running'
  }

  /** Blocks in the stack, counted in rows. */
  get height(): number {
    return this.stack.reduce((h, p) => Math.max(h, p.level + 1), 0)
  }

  /** Board and falling block as they should be drawn now, between physics steps. */
  get pose(): { boardX: number; tilt: number; fallY: number } {
    const a = Math.min(1, this.acc / SUBSTEP)
    const p = this.prev
    return {
      boardX: p.boardX + (this.boardX - p.boardX) * a,
      tilt: p.tilt + (this.tilt - p.tilt) * a,
      fallY: this.falling ? p.fallY + (this.falling.y - p.fallY) * a : 0,
    }
  }

  /** The board's frame → world, for a board at x with this tilt (rolling on its round block). */
  static toWorld(boardX: number, tilt: number, x: number, y: number): [number, number] {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    // Rotate about the curve's centre, which rolls along: it moves back by r·tilt.
    const dx = x
    const dy = y - PIVOT_Y
    return [boardX - ROLL_RADIUS * tilt + dx * c - dy * s, PIVOT_Y + dx * s + dy * c]
  }

  static toBoard(boardX: number, tilt: number, wx: number, wy: number): [number, number] {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const dx = wx - (boardX - ROLL_RADIUS * tilt)
    const dy = wy - PIVOT_Y
    return [dx * c + dy * s, PIVOT_Y - dx * s + dy * c]
  }

  /**
   * Where a block of this kind would be caught if it fell at board-frame x:
   * its bottom, or null if it would miss. Catch-the-block: it sticks to the
   * highest thing it touches, overhanging or not; it only has to overlap it
   * by more than a centimetre.
   */
  restingTop(kind: PieceKind, x: number): number | null {
    const w = PIECE_W[kind]
    const lo = x - w / 2
    const hi = x + w / 2
    const overlap = (a: number, b: number) => Math.min(hi, b) - Math.max(lo, a)
    let top: number | null = null
    const consider = (a: number, b: number, t: number) => {
      if (overlap(a, b) > 1 && (top === null || t > top)) top = t
    }
    consider(-BOARD_HALF, BOARD_HALF, BOARD_TOP)
    for (const p of this.stack) {
      const pw = PIECE_W[p.kind] / 2
      consider(p.x - pw, p.x + pw, BOARD_TOP + (p.level + 1) * PIECE_H)
    }
    return top
  }

  /**
   * A block that fits a gap: in the lowest row that is not full and can still
   * be reached from above, the widest open stretch, and a block that fills it
   * (or lies flush against one side of it, leaving a gap another block fits).
   * Board-frame x of its centre; null when there is no such gap.
   */
  gapToFill(): { kind: PieceKind; x: number } | null {
    const h = this.height
    for (let level = 0; level <= h; level++) {
      if (level > 0 && !this.stack.some((p) => p.level === level - 1)) break
      const covered = this.stack
        .filter((p) => p.level === level)
        .map((p) => [Math.max(-BOARD_HALF, p.x - PIECE_W[p.kind] / 2), Math.min(BOARD_HALF, p.x + PIECE_W[p.kind] / 2)] as const)
        .sort((a, b) => a[0] - b[0])
      const gaps: [number, number][] = []
      let at = -BOARD_HALF
      for (const [a, b] of covered) {
        if (a > at) gaps.push([at, a])
        at = Math.max(at, b)
      }
      if (at < BOARD_HALF) gaps.push([at, BOARD_HALF])
      gaps.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))
      for (const [a, b] of gaps) {
        const g = b - a
        if (g < 18) continue
        const kind: PieceKind = g >= 28 ? 'round' : this.random() < 0.5 ? 'square' : 'angle'
        const w = PIECE_W[kind]
        // Flush against a neighbour (or the board's end) when it is narrower than the gap.
        const x = w >= g ? (a + b) / 2 : this.random() < 0.5 ? a + w / 2 : b - w / 2
        if (this.restingTop(kind, x) === BOARD_TOP + level * PIECE_H) return { kind, x }
      }
    }
    return null
  }

  /** Advance by dt seconds; input -1 (slide left) .. 1 (slide right). */
  update(dt: number, input: number): BalanceEvent[] {
    const events: BalanceEvent[] = []
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.countdown)
      this.countdown -= dt
      const now = Math.ceil(this.countdown)
      if (this.countdown <= 0) {
        this.phase = 'running'
        events.push({ type: 'go' })
        dt = -this.countdown
        this.countdown = 0
      } else {
        if (now !== before) events.push({ type: 'count', n: now })
        return events
      }
    }
    this.acc += dt
    while (this.acc >= SUBSTEP) {
      this.acc -= SUBSTEP
      this.prev.boardX = this.boardX
      this.prev.tilt = this.tilt
      this.prev.fallY = this.falling?.y ?? 0
      this.step(SUBSTEP, input, events)
    }
    return events
  }

  private step(dt: number, input: number, events: BalanceEvent[]): void {
    const running = this.phase === 'running'
    // Slide: towards where it is dragged, or as the keys say.
    const room = this.arenaHalf - BOARD_HALF
    const drag = running && this.dragTo !== null
    let want = 0
    if (drag) {
      const to = Math.max(-room, Math.min(room, this.dragTo!))
      want = Math.max(-DRAG_SPEED, Math.min(DRAG_SPEED, (to - this.boardX) * DRAG_GAIN))
    } else if (running) want = Math.max(-1, Math.min(1, input)) * SLIDE_SPEED
    const v0 = this.boardV
    this.boardV += (want - this.boardV) * (1 - Math.exp(-(drag ? DRAG_GRIP : SLIDE_GRIP) * dt))
    this.boardX += this.boardV * dt
    if (Math.abs(this.boardX) > room) {
      this.boardX = Math.sign(this.boardX) * room
      this.boardV = 0
    }
    this.accel = (this.boardV - v0) / dt

    // Rock.
    let load = 0
    let mass = BOARD_MASS
    for (const p of this.stack) {
      load += PIECE_MASS[p.kind] * p.x
      mass += PIECE_MASS[p.kind]
    }
    const tall = 1 + 0.15 * this.height
    const target = Math.max(-MAX_TILT, Math.min(MAX_TILT, ((-LOAD_GAIN * load) / mass) * tall))
    this.spin += (STIFF * (target - this.tilt) - DAMP * this.spin + LEAN * this.accel) * dt
    this.tilt += this.spin * dt
    if (Math.abs(this.tilt) > MAX_TILT) {
      this.tilt = Math.sign(this.tilt) * MAX_TILT
      this.spin = 0
    }

    // Tipped too far: the top block on the low side slides off.
    this.spillPause = Math.max(0, this.spillPause - dt)
    if (Math.abs(this.tilt) > SPILL && this.spillPause === 0 && this.stack.length) {
      const dir: -1 | 1 = this.tilt > 0 ? -1 : 1
      const h = this.height - 1
      const top = this.stack.filter((p) => p.level === h).sort((a, b) => dir * (b.x - a.x))[0]
      this.stack.splice(this.stack.indexOf(top), 1)
      this.score = Math.max(0, this.score - top.value)
      this.spills++
      this.spin *= 0.5
      this.spillPause = SPILL_PAUSE
      events.push({ type: 'spill', id: top.id, lost: top.value, dir })
    }

    if (running) {
      this.timeLeft -= dt
      if (this.timeLeft <= 0) {
        this.timeLeft = 0
        this.phase = 'over'
        events.push({ type: 'over' })
      }
    }

    // Fall.
    const f = this.falling
    if (f) {
      f.y -= f.vy * dt
      const [lx, ly] = BalanceGame.toBoard(this.boardX, this.tilt, f.x, f.y)
      const top = this.restingTop(f.kind, lx)
      if (top !== null && ly <= top && ly > top - PIECE_H) this.land(f, lx, top, events)
      else if (f.y <= 0) {
        this.falling = null
        this.spawnIn = SPAWN_PAUSE
        events.push({ type: 'miss', id: f.id })
      }
    } else if (running) {
      this.spawnIn -= dt
      if (this.spawnIn <= 0) this.spawn(events)
    }
  }

  private spawn(events: BalanceEvent[]): void {
    // Mostly a block that fits a gap, sent over that gap as the board is now;
    // otherwise any block, anywhere.
    const fit = this.random() < FIT_ODDS ? this.gapToFill() : null
    let kind: PieceKind = 'square'
    let x: number
    if (fit) {
      kind = fit.kind
      x = BalanceGame.toWorld(this.boardX, this.tilt, fit.x, BOARD_TOP)[0]
    } else {
      let r = this.random()
      for (const [k, p] of PIECE_ODDS) {
        kind = k
        if ((r -= p) < 0) break
      }
      x = (this.random() * 2 - 1) * this.arenaHalf
    }
    const span = this.arenaHalf - PIECE_W[kind] / 2 - 6
    x = Math.max(-span, Math.min(span, x))
    const t = 1 - this.timeLeft / this.duration
    const id = this.nextId++
    this.falling = { id, kind, x, y: SPAWN_Y, vy: FALL_START + (FALL_END - FALL_START) * t }
    this.prev.fallY = SPAWN_Y
    events.push({ type: 'spawn', id, kind })
  }

  private land(f: Falling, x: number, top: number, events: BalanceEvent[]): void {
    const level = Math.round((top - BOARD_TOP) / PIECE_H)
    const value = 10 * (level + 1)
    this.stack.push({ id: f.id, kind: f.kind, x, level, value })
    this.falling = null
    this.spawnIn = SPAWN_PAUSE
    this.score += value
    this.caught++
    events.push({ type: 'land', id: f.id, points: value })

    // A full row clears; what was above it drops one row.
    const row = this.stack.filter((p) => p.level === level)
    const spans = row.map((p) => [Math.max(-BOARD_HALF, p.x - PIECE_W[p.kind] / 2), Math.min(BOARD_HALF, p.x + PIECE_W[p.kind] / 2)] as const).sort((a, b) => a[0] - b[0])
    let covered = 0
    let end = -Infinity
    for (const [a, b] of spans) {
      if (b <= end) continue
      covered += b - Math.max(a, end)
      end = b
    }
    if (covered >= ROW_FULL) {
      for (const p of row) this.stack.splice(this.stack.indexOf(p), 1)
      for (const p of this.stack) if (p.level > level) p.level--
      this.score += ROW_BONUS
      this.rows++
      events.push({ type: 'row', ids: row.map((p) => p.id), points: ROW_BONUS })
    }
  }
}
