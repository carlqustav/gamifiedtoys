// Drift scoring, as the owner specified:
// - Drifting earns pending points; the longer a drift lasts, the higher its multiplier.
// - Ending a drift banks the pending points (× multiplier).
// - A crash throws away the pending points, but the game goes on.
// - Finishing a lap banks the pending points mid-drift; a drift still going
//   carries on as a new chain at once, keeping its multiplier.
// - When time runs out, the drift in progress is banked.
// - Every finished lap adds 0.5 to a lap bonus, so what a chain banks is
//   base × drift multiplier × (1 + 0.5 × laps): finishing laps pays (owner's rule).

/** Below this slip the car is rolling, not drifting (radians, about 11°). */
export const DRIFT_SLIP = 0.2
/** Slower than this doesn't count, cm/s. */
export const DRIFT_SPEED = 80
/** A drift survives this long below the slip threshold (s), so a wobble doesn't end it. */
export const GRACE = 0.35
/** Every this many seconds of continuous drifting adds 1 to the multiplier. */
export const MULT_EVERY = 1.2
export const MAX_MULT = 9
/** Base points per second at a full-angle drift. */
export const RATE = 100
/** Each finished lap adds this to the lap bonus (from ×1). */
export const LAP_BONUS = 0.5

export type BankReason = 'drift' | 'lap' | 'time'

export type ScoreEvent =
  | { readonly type: 'drift' }
  | { readonly type: 'multiplier'; readonly multiplier: number }
  | { readonly type: 'bank'; readonly points: number; readonly multiplier: number; readonly reason: BankReason }
  | { readonly type: 'lost'; readonly points: number }

export class DriftScore {
  /** Registered points. */
  banked = 0
  /** Base points of the current chain, before the multiplier. */
  base = 0
  /** Seconds of the current drift; carries over a lap. */
  driftTime = 0
  /** A drift is in progress (possibly within its grace time). */
  active = false
  /** Biggest single bank. */
  best = 0
  /** Laps finished this round. */
  laps = 0
  private calm = 0

  get multiplier(): number {
    return Math.min(MAX_MULT, 1 + Math.floor(this.driftTime / MULT_EVERY))
  }

  /** The lap bonus: 1, plus LAP_BONUS for every finished lap. */
  get lapBonus(): number {
    return 1 + LAP_BONUS * this.laps
  }

  /** Everything a chain is multiplied by: its drift multiplier times the lap bonus. */
  get total(): number {
    return this.multiplier * this.lapBonus
  }

  /** What the current chain would bank now. */
  get pending(): number {
    return Math.round(this.base * this.total)
  }

  /**
   * Feed one frame. `slip` in radians (sign ignored), `speed` in cm/s,
   * `cruise` the car's cruising speed (scales the rate).
   */
  update(dt: number, slip: number, speed: number, cruise: number): ScoreEvent[] {
    const events: ScoreEvent[] = []
    const a = Math.abs(slip)
    const drifting = a > DRIFT_SLIP && speed > DRIFT_SPEED
    if (drifting) {
      if (!this.active) {
        this.active = true
        this.driftTime = 0
        this.base = 0
        events.push({ type: 'drift' })
      }
      this.calm = 0
      const before = this.multiplier
      this.driftTime += dt
      const angle = Math.min(1, a / 0.6)
      this.base += RATE * (0.4 + 0.6 * angle) * Math.min(1.2, speed / cruise) * dt
      if (this.multiplier > before) events.push({ type: 'multiplier', multiplier: this.multiplier })
    } else if (this.active) {
      this.calm += dt
      if (this.calm >= GRACE) {
        const e = this.bank('drift')
        if (e) events.push(e)
        this.reset()
      }
    }
    return events
  }

  /** Crashed: the chain is lost. */
  crash(): Extract<ScoreEvent, { type: 'lost' }> | null {
    const lost = this.pending
    const was = this.active
    this.reset()
    return was && lost > 0 ? { type: 'lost', points: lost } : null
  }

  /**
   * Finished a lap: bank the chain at the bonus it was earned under, keep
   * drifting with the same multiplier, and raise the lap bonus from here on.
   */
  lap(): ScoreEvent | null {
    const e = this.active ? this.bank('lap') : null
    this.base = 0
    this.laps++
    return e
  }

  /** Time's up: bank whatever is going. */
  finish(): ScoreEvent | null {
    const e = this.active ? this.bank('time') : null
    this.reset()
    return e
  }

  private bank(reason: BankReason): ScoreEvent | null {
    const points = this.pending
    if (points <= 0) return null
    this.banked += points
    this.best = Math.max(this.best, points)
    return { type: 'bank', points, multiplier: this.total, reason }
  }

  private reset(): void {
    this.active = false
    this.base = 0
    this.driftTime = 0
    this.calm = 0
  }
}
