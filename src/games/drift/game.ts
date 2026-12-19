// One round of the drift game, without any rendering: countdown, a minute of
// driving round the track, crashes, laps and scoring. The three.js layer
// (DriftMinigame) feeds it time and steering and draws what it reports.
import { type Car, type CarParams, slipAngle, speedOf, stepCar, SWIRLY } from './physics'
import { DriftScore, type ScoreEvent } from './score'
import { locate, locateNear, pointAt, type Track, type TrackPos } from './track'

export const ROUND_SECONDS = 60
export const COUNTDOWN_SECONDS = 3
/** After a crash, scraping on doesn't count as a new crash for this long (s). */
const CRASH_COOLDOWN = 0.8
const SUBSTEP = 1 / 120
/** Hitting the edge slower than this (cm/s, into it) is a scrape along the cushions, not a crash. */
export const CRASH_SPEED = 80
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
  /** Distance driven along the track in the race direction (unwrapped). */
  progress: number
  /** Smoothed steering actually applied, -1..1. */
  steer = 0
  /** Arc length of the car's place on the track, followed lane by lane through the crossing. */
  private lastS: number
  private cooldown = 0
  private acc = 0
  /** The car before the last physics step, for drawing between steps. */
  private readonly prev: Car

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

    // Laps: unwrap arc length; a lap is a whole track length of forward progress.
    // Follow the car along its own lane; if it has left it (turned off at
    // the crossing), pick it up wherever it is now without counting the jump.
    const L = this.track.length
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

    if (!running) return
    events.push(...this.score.update(dt, this.slip, this.speed, this.params.speed))
    while (this.progress >= (this.laps + 1) * L) {
      this.laps++
      events.push({ type: 'lap', lap: this.laps })
      const e = this.score.lap()
      if (e) events.push(e)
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
   * Keep the car's footprint inside the corridor. A glancing touch slides it
   * along the soft edge; a real hit is a crash: the car bounces back, loses
   * most of its speed and turns towards the race direction.
   */
  private collide(): 'crash' | 'scrape' | null {
    const c = this.car
    const { halfLength: hl, halfWidth: hw } = this.size
    const fx = Math.cos(c.heading)
    const fy = Math.sin(c.heading)
    const limit = this.track.halfWidth
    let worst = 0
    let nx = 0
    let ny = 0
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

    // Push back inside.
    c.x -= nx * (worst + 0.5)
    c.y -= ny * (worst + 0.5)
    const vn = c.vx * nx + c.vy * ny
    if (vn < this.crashSpeed) {
      // Glancing: slide along the edge.
      if (vn > 0) {
        c.vx -= vn * nx
        c.vy -= vn * ny
      }
      c.vx *= 0.99
      c.vy *= 0.99
      return 'scrape'
    }
    // Bounce off, lose speed.
    c.vx -= 1.3 * vn * nx
    c.vy -= 1.3 * vn * ny
    c.vx *= 0.45
    c.vy *= 0.45
    // Turn the nose back towards the race direction.
    const at = this.where()
    const want = Math.atan2(at.t[1], at.t[0])
    let da = want - c.heading
    da = Math.atan2(Math.sin(da), Math.cos(da))
    c.heading += da * 0.5
    return 'crash'
  }
}
