// One round of the drift game, without any rendering: countdown, a minute of
// driving round the track, crashes, laps and scoring. The three.js layer
// (DriftMinigame) feeds it time and steering and draws what it reports.
import { type Car, type CarParams, slipAngle, speedOf, stepCar, SWIRLY } from './physics'
import { DriftScore, type ScoreEvent } from './score'
import { EDGE_BAND, locate, locateNear, pointAt, type Track, type TrackPos } from './track'

export const ROUND_SECONDS = 60
export const COUNTDOWN_SECONDS = 3
/** After a crash, scraping on doesn't count as a new crash for this long (s). */
const CRASH_COOLDOWN = 0.8
const SUBSTEP = 1 / 120
/** Hitting the edge slower than this (cm/s, into it) is a scrape along the cushions, not a crash. */
export const CRASH_SPEED = 80
/** An edge item as a box for collisions: centre, unit axis along the track, half-sizes, reach. */
interface Solid {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly hw: number
  readonly hd: number
  readonly reach: number
}

/**
 * Checkpoints of a lap: the middle of each lobe of the 8 (arc lengths). The
 * centreline goes through the crossing twice, at s1 < s2; the lobe with the
 * line wraps round s = 0 ([s2, L) and [0, s1]), the far lobe runs from s1 to s2.
 */
export function lapMarks(track: Track): { home: number; other: number } {
  const { points, cum, length: L, crossing } = track
  const far = (i: number) => Math.hypot(points[i][0] - crossing.x, points[i][1] - crossing.y)
  let a = 0
  for (let i = 1; i < points.length; i++) if (far(i) < far(a)) a = i
  let b = -1
  for (let i = 0; i < points.length; i++) {
    const along = Math.abs(cum[i] - cum[a])
    if (Math.min(along, L - along) < L / 4) continue
    if (b < 0 || far(i) < far(b)) b = i
  }
  const [s1, s2] = [cum[a], cum[b]].sort((x, y) => x - y)
  return { home: ((s1 + s2 + L) / 2) % L, other: (s1 + s2) / 2 }
}

/** Both lobe middles, in s order. */
export function lobeMarks(track: Track): number[] {
  const { home, other } = lapMarks(track)
  return [home, other].sort((x, y) => x - y)
}

/** The car starts this far behind the start line (cm). */
const START_BACK = 45

export type Phase = 'countdown' | 'running' | 'over'

export type GameEvent =
  | ScoreEvent
  | { readonly type: 'count'; readonly n: number }
  | { readonly type: 'go' }
  | { readonly type: 'crash'; readonly lost: number; readonly x: number; readonly y: number }
  | { readonly type: 'lap'; readonly lap: number }
  | { readonly type: 'reset'; readonly lost: number }
  | { readonly type: 'over' }

export interface CarSize {
  /** Half-length along the heading and half-width across it, cm. */
  readonly halfLength: number
  readonly halfWidth: number
}

export interface GameOptions {
  readonly duration?: number
  readonly countdown?: number
  readonly params?: CarParams
  readonly crashSpeed?: number
}

export class DriftGame {
  readonly track: Track
  readonly size: CarSize
  readonly params: CarParams
  readonly crashSpeed: number
  readonly score = new DriftScore()
  readonly car: Car
  phase: Phase = 'countdown'
  /** Seconds left in the round (counts down while running). */
  timeLeft: number
  /** Seconds left in the countdown. */
  countdown: number
  laps = 0
  crashes = 0
  /** Distance driven along the track in the race direction (unwrapped; goes down while driving a lobe backwards). */
  progress: number
  /** Checkpoints of a lap (lapMarks), and which were passed since the last lap. */
  private readonly marks: { readonly home: number; readonly other: number }
  private homeDone = false
  private otherDone = false
  /** Smoothed steering actually applied, -1..1. */
  steer = 0
  /** Arc length of the car's place on the track, followed lane by lane through the crossing. */
  private lastS: number
  private cooldown = 0
  private acc = 0
  /** The car before the last physics step, for drawing between steps. */
  private readonly prev: Car
  /** The cushions, books and blocks, as the boxes they are drawn as. */
  private readonly solids: readonly Solid[]

  constructor(track: Track, size: CarSize, opts: GameOptions = {}) {
    this.track = track
    this.size = size
    this.params = opts.params ?? SWIRLY
    this.crashSpeed = opts.crashSpeed ?? CRASH_SPEED
    this.timeLeft = opts.duration ?? ROUND_SECONDS
    this.countdown = opts.countdown ?? COUNTDOWN_SECONDS
    const { p, t } = pointAt(track, -START_BACK)
    this.car = { x: p[0], y: p[1], heading: Math.atan2(t[1], t[0]), vx: 0, vy: 0 }
    this.prev = { ...this.car }
    this.lastS = locate(track, p[0], p[1]).s
    this.progress = -START_BACK
    this.marks = lapMarks(track)
    this.solids = track.edges.map((e) => ({
      x: e.x,
      y: e.y,
      ux: Math.cos(e.rot),
      uy: Math.sin(e.rot),
      hw: e.w / 2,
      hd: e.d / 2,
      reach: Math.hypot(e.w, e.d) / 2,
    }))
    if (this.countdown <= 0) this.phase = 'running'
  }

  /** Current lap number, from 1. */
  get lap(): number {
    return this.laps + 1
  }

  get slip(): number {
    return slipAngle(this.car)
  }

  get speed(): number {
    return speedOf(this.car)
  }

  /**
   * The car as it should be drawn now: between its last two physics steps.
   * Physics runs in fixed 1/120 s steps, so a display frame gets 0, 1, 2 or 3
   * of them; drawing the last step as is makes the car stutter.
   */
  get pose(): Car {
    const a = Math.min(1, this.acc / SUBSTEP)
    const p = this.prev
    const c = this.car
    let dh = c.heading - p.heading
    dh = Math.atan2(Math.sin(dh), Math.cos(dh))
    return {
      x: p.x + (c.x - p.x) * a,
      y: p.y + (c.y - p.y) * a,
      heading: p.heading + dh * a,
      vx: p.vx + (c.vx - p.vx) * a,
      vy: p.vy + (c.vy - p.vy) * a,
    }
  }

  /** Arc length of the car's place on the track (0 at the start line). */
  get s(): number {
    return this.lastS
  }

  /** Where the car is on its own lane: at the crossing, not the other one. */
  where(x = this.car.x, y = this.car.y): TrackPos {
    return locateNear(this.track, x, y, this.lastS)
  }

  /**
   * Stuck? Put the car back in the middle of its lane, where it is, facing
   * the race and standing still; it speeds up again by itself. A drift in
   * progress is lost, as in a crash, but it doesn't count as one.
   */
  reset(): GameEvent[] {
    if (this.phase !== 'running') return []
    const { p, t } = pointAt(this.track, this.lastS)
    const c = this.car
    c.x = p[0]
    c.y = p[1]
    c.heading = Math.atan2(t[1], t[0])
    c.vx = 0
    c.vy = 0
    this.steer = 0
    Object.assign(this.prev, c)
    this.cooldown = CRASH_COOLDOWN
    const lost = this.score.crash()
    return [{ type: 'reset', lost: lost?.points ?? 0 }]
  }

  /** Advance by dt seconds with steering input -1 (right) .. 1 (left). */
  update(dt: number, input: number): GameEvent[] {
    const events: GameEvent[] = []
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
      Object.assign(this.prev, this.car)
      this.substep(SUBSTEP, input, events)
    }
    return events
  }

  private substep(dt: number, input: number, events: GameEvent[]): void {
    const running = this.phase === 'running'
    const want = running ? Math.max(-1, Math.min(1, input)) : 0
    // Keys are on/off; ease the steering so taps make small corrections.
    const k = 1 - Math.exp(-10 * dt)
    this.steer += (want - this.steer) * k

    stepCar(this.car, dt, this.steer, this.params, running ? 1 : 0)
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (this.collide() === 'crash' && running && this.cooldown === 0) {
      this.cooldown = CRASH_COOLDOWN
      this.crashes++
      const lost = this.score.crash()
      events.push({ type: 'crash', lost: lost?.points ?? 0, x: this.car.x, y: this.car.y })
    }

    // Laps. Follow the car along its own lane; if it has left it (turned off
    // at the crossing), pick it up wherever it is now without counting the
    // jump. A lap is the middle of the line's lobe passed the right way, the
    // middle of the far lobe passed either way (owner's rule: turning at the
    // crossing and driving the far lobe backwards counts too, with no hint
    // shown), then the line passed the right way. Going round one lobe again
    // and again never makes one.
    const L = this.track.length
    const before = this.lastS
    let at = this.where()
    let ds = 0
    if (Math.abs(at.d) > this.track.halfWidth + 30) {
      at = locate(this.track, this.car.x, this.car.y)
    } else {
      ds = at.s - this.lastS
      if (ds > L / 2) ds -= L
      else if (ds < -L / 2) ds += L
    }
    this.lastS = at.s
    this.progress += ds
    let lapped = false
    // Passed going forward (ds > 0) or backwards (ds < 0).
    const passes = (mark: number) => {
      const d = ds > 0 ? (((mark - before) % L) + L) % L : (((before - mark) % L) + L) % L
      return d > 0 && d <= Math.abs(ds)
    }
    if (ds !== 0 && passes(this.marks.other)) this.otherDone = true
    if (ds > 0) {
      if (passes(this.marks.home)) this.homeDone = true
      if (passes(0) && this.homeDone && this.otherDone) {
        this.homeDone = false
        this.otherDone = false
        lapped = true
      }
    }

    if (!running) return
    events.push(...this.score.update(dt, this.slip, this.speed, this.params.speed))
    if (lapped) {
      this.laps++
      events.push({ type: 'lap', lap: this.laps })
      this.score.lap()
    }

    this.timeLeft -= dt
    if (this.timeLeft <= 0) {
      this.timeLeft = 0
      const e = this.score.finish()
      if (e) events.push(e)
      this.phase = 'over'
      events.push({ type: 'over' })
    }
  }

  /**
   * The car's footprint against what lines the track: each cushion, book
   * stack and toy block is a box, exactly as it is drawn, so the car hits
   * what it is seen to hit, on bends too. Behind them, the outer edge of
   * their band holds the car where items were left out (by the crossing).
   * A glancing touch slides the car along; a real hit is a crash: the car
   * bounces back, loses most of its speed and turns towards the race.
   */
  private collide(): 'crash' | 'scrape' | null {
    const c = this.car
    const { halfLength: hl, halfWidth: hw } = this.size
    const fx = Math.cos(c.heading)
    const fy = Math.sin(c.heading)
    let worst = 0
    let nx = 0
    let ny = 0

    // Boxes: overlapping on all four separating axes is a touch. The way
    // out is always square to the item's long side, back into the lane: the
    // items stand in a row, so a car sliding along it must not catch on the
    // end of the next one (a step of a few cm) as if it hit a wall head on.
    const reach = Math.hypot(hl, hw)
    for (const o of this.solids) {
      const dx = o.x - c.x
      const dy = o.y - c.y
      if (Math.abs(dx) > reach + o.reach || Math.abs(dy) > reach + o.reach) continue
      let depth = 0
      for (const [lx, ly] of [
        [fx, fy],
        [-fy, fx],
        [o.ux, o.uy],
        [-o.uy, o.ux],
      ]) {
        const rc = hl * Math.abs(fx * lx + fy * ly) + hw * Math.abs(-fy * lx + fx * ly)
        const ro = o.hw * Math.abs(o.ux * lx + o.uy * ly) + o.hd * Math.abs(-o.uy * lx + o.ux * ly)
        depth = rc + ro - Math.abs(dx * lx + dy * ly)
        if (depth <= 0) break
      }
      // The last axis tried is the item's short one: that overlap is the push.
      if (depth > worst) {
        worst = depth
        const sgn = -o.uy * dx + o.ux * dy >= 0 ? 1 : -1
        nx = -o.uy * sgn
        ny = o.ux * sgn
      }
    }

    // The band's outer edge.
    const limit = this.track.halfWidth + EDGE_BAND
    for (const [u, v] of [
      [hl, hw],
      [hl, -hw],
      [-hl, hw],
      [-hl, -hw],
    ]) {
      const px = c.x + u * fx - v * fy
      const py = c.y + u * fy + v * fx
      const at = locate(this.track, px, py)
      const over = Math.abs(at.d) - limit
      if (over > worst) {
        worst = over
        const sgn = Math.sign(at.d)
        nx = at.n[0] * sgn
        ny = at.n[1] * sgn
      }
    }
    if (worst <= 0) return null

    // Push back out.
    c.x -= nx * (worst + 0.5)
    c.y -= ny * (worst + 0.5)
    // How hard it hit: the speed out of the lane, across the track. An item
    // stands a little turned, and sliding along the row past it is a scrape.
    const lane = this.where()
    const side = nx * lane.n[0] + ny * lane.n[1] >= 0 ? 1 : -1
    const ox = lane.n[0] * side
    const oy = lane.n[1] * side
    const vn = c.vx * ox + c.vy * oy
    if (vn < this.crashSpeed) {
      // Glancing: slide along the edge.
      if (vn > 0) {
        c.vx -= vn * ox
        c.vy -= vn * oy
      }
      c.vx *= 0.99
      c.vy *= 0.99
      return 'scrape'
    }
    // Bounce off, lose speed.
    c.vx -= 1.3 * vn * ox
    c.vy -= 1.3 * vn * oy
    c.vx *= 0.45
    c.vy *= 0.45
    // Turn the nose back towards the race direction.
    const want = Math.atan2(lane.t[1], lane.t[0])
    let da = want - c.heading
    da = Math.atan2(Math.sin(da), Math.cos(da))
    c.heading += da * 0.5
    return 'crash'
  }
}
