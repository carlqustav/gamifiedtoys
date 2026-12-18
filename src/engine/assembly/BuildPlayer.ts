// Step-progress state machine. Pure: no three.js, no DOM.
//
// Each action step s (1..stepCount) has progress[s] in [0, 1]: 0 = its parts
// are on the tray, 1 = they are in place. A target step T means "steps 1..T
// done, the rest on the tray". Every tick first runs removals (highest step
// above T that still has progress), then additions (lowest step up to T that
// is not finished). So jumping 3→9 plays 4..9 in order, 9→3 undoes 9..4, and
// changing the target mid-animation just continues from the current values.
import { clamp01 } from '../math'

export interface PlayerOptions {
  /** Seconds for one step at normal pace. */
  stepSeconds?: number
  /** Long jumps run faster so they finish within roughly this many seconds. */
  jumpSeconds?: number
  /** Snap instantly (prefers-reduced-motion). */
  reducedMotion?: boolean
}

export class BuildPlayer {
  readonly stepCount: number
  private readonly progress: Float64Array
  private targetStep = 0
  private speed = 1 // steps per second for the current jump
  private readonly stepSeconds: number
  private readonly jumpSeconds: number
  reducedMotion: boolean

  constructor(stepCount: number, opts: PlayerOptions = {}) {
    this.stepCount = stepCount
    this.progress = new Float64Array(stepCount + 1)
    this.stepSeconds = opts.stepSeconds ?? 1.2
    this.jumpSeconds = opts.jumpSeconds ?? 2.5
    this.reducedMotion = opts.reducedMotion ?? false
  }

  get target(): number {
    return this.targetStep
  }

  /** Progress of one step (0 for step 0 or out of range). */
  stepProgress(step: number): number {
    return step >= 1 && step <= this.stepCount ? this.progress[step] : 0
  }

  /** Distance to the target in step units. */
  get remaining(): number {
    let r = 0
    for (let s = 1; s <= this.stepCount; s++) r += Math.abs(this.goal(s) - this.progress[s])
    return r
  }

  get animating(): boolean {
    return this.remaining > 1e-9
  }

  /**
   * The step whose parts are moving now, or the target step when idle.
   * Used for highlights and the instruction card.
   */
  get activeStep(): number {
    for (let s = this.stepCount; s >= 1; s--) if (this.progress[s] > 0 && s > this.targetStep) return s
    for (let s = 1; s <= this.stepCount; s++) if (this.progress[s] < 1 && s <= this.targetStep) return s
    return this.targetStep
  }

  setTarget(step: number): void {
    this.targetStep = Math.max(0, Math.min(this.stepCount, Math.round(step)))
    if (this.reducedMotion) {
      this.snap(this.targetStep)
      return
    }
    // One speed for the whole jump: normal pace for one step, faster for long jumps.
    this.speed = Math.max(1 / this.stepSeconds, this.remaining / this.jumpSeconds)
  }

  /** Jump to a step instantly. */
  snap(step: number): void {
    this.targetStep = Math.max(0, Math.min(this.stepCount, Math.round(step)))
    for (let s = 1; s <= this.stepCount; s++) this.progress[s] = this.goal(s)
  }

  /** Restart the current target step from the tray (the "replay" button). */
  replay(): void {
    const s = this.targetStep
    if (s < 1) return
    this.progress[s] = 0
    this.speed = 1 / this.stepSeconds
  }

  /** Advance by dt seconds. Returns true while still animating. */
  update(dt: number): boolean {
    let budget = Math.max(0, dt) * this.speed
    while (budget > 1e-12) {
      const down = this.nextRemoval()
      if (down > 0) {
        const rest = this.progress[down]
        const d = Math.min(budget, rest)
        // Land exactly on 0 / 1 so "done" is an exact state, not 0.9999….
        this.progress[down] = d >= rest ? 0 : clamp01(rest - d)
        budget -= d
        continue
      }
      const up = this.nextAddition()
      if (up > 0) {
        const rest = 1 - this.progress[up]
        const d = Math.min(budget, rest)
        this.progress[up] = d >= rest ? 1 : clamp01(this.progress[up] + d)
        budget -= d
        continue
      }
      break
    }
    return this.animating
  }

  private goal(step: number): number {
    return step <= this.targetStep ? 1 : 0
  }

  private nextRemoval(): number {
    for (let s = this.stepCount; s > this.targetStep; s--) if (this.progress[s] > 0) return s
    return 0
  }

  private nextAddition(): number {
    for (let s = 1; s <= this.targetStep; s++) if (this.progress[s] < 1) return s
    return 0
  }
}

/**
 * Progress of one part inside its step, with staggering: parts with a higher
 * `order` start later. `orders` is how many distinct orders the step has.
 */
export function partProgress(stepProgress: number, order: number, orders: number, stagger = 0.4): number {
  if (orders <= 1) return clamp01(stepProgress)
  const window = 1 - stagger
  const start = (order / (orders - 1)) * stagger
  return clamp01((stepProgress - start) / window)
}
