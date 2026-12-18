import { describe, expect, it } from 'vitest'
import { BuildPlayer, partProgress } from '../src/engine/assembly/BuildPlayer'

const progressOf = (p: BuildPlayer) => Array.from({ length: p.stepCount }, (_, i) => p.stepProgress(i + 1))

/** Run the player in small ticks, checking the ordering invariant on every tick. */
function runChecked(p: BuildPlayer, seconds: number, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) {
    p.update(dt)
    const prog = progressOf(p)
    // At most one step is part-way; everything below it is done, above it untouched.
    const partial = prog.filter((v) => v > 1e-9 && v < 1 - 1e-9)
    expect(partial.length).toBeLessThanOrEqual(1)
  }
}

describe('BuildPlayer', () => {
  it('plays a single step at normal pace', () => {
    const p = new BuildPlayer(5)
    p.setTarget(1)
    p.update(0.6)
    expect(p.stepProgress(1)).toBeCloseTo(0.5, 5)
    expect(p.animating).toBe(true)
    p.update(0.7)
    expect(p.stepProgress(1)).toBe(1)
    expect(p.animating).toBe(false)
    expect(p.stepProgress(2)).toBe(0)
  })

  it('plays a long forward jump step by step, in order, within the jump budget', () => {
    const p = new BuildPlayer(8)
    p.setTarget(6)
    let lastDone = 0
    for (let i = 0; i < 400 && p.animating; i++) {
      p.update(1 / 60)
      const prog = progressOf(p)
      const done = prog.filter((v) => v === 1).length
      expect(done).toBeGreaterThanOrEqual(lastDone)
      // Steps finish in order 1, 2, 3 …
      for (let s = 0; s < done; s++) expect(prog[s]).toBe(1)
      lastDone = done
    }
    expect(progressOf(p)).toEqual([1, 1, 1, 1, 1, 1, 0, 0])
    // 6 steps at the jump pace: about 2.5 s, not 6 × 1.2 s.
    const q = new BuildPlayer(8)
    q.setTarget(6)
    q.update(2.4)
    expect(q.animating).toBe(true)
    q.update(0.2)
    expect(q.animating).toBe(false)
  })

  it('takes parts out from the top when jumping back', () => {
    const p = new BuildPlayer(8)
    p.snap(8)
    p.setTarget(3)
    // First the last step goes back to the tray.
    p.update(0.1)
    expect(p.stepProgress(8)).toBeLessThan(1)
    expect(p.stepProgress(7)).toBe(1)
    runChecked(p, 4)
    expect(progressOf(p)).toEqual([1, 1, 1, 0, 0, 0, 0, 0])
  })

  it('continues smoothly when the target changes mid-animation', () => {
    const p = new BuildPlayer(8)
    p.setTarget(6)
    // Run until step 3 is half way.
    while (p.stepProgress(3) < 0.5) p.update(1 / 120)
    const before = p.stepProgress(3)
    p.setTarget(2)
    expect(p.stepProgress(3)).toBe(before)
    expect(p.activeStep).toBe(3)
    p.update(1 / 60)
    expect(p.stepProgress(3)).toBeLessThan(before)
    runChecked(p, 3)
    expect(progressOf(p)).toEqual([1, 1, 0, 0, 0, 0, 0, 0])
    // And forward again past the old target.
    p.setTarget(8)
    runChecked(p, 4)
    expect(progressOf(p)).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
  })

  it('reports the moving step as the active one', () => {
    const p = new BuildPlayer(4)
    p.setTarget(3)
    expect(p.activeStep).toBe(1)
    p.update(1.5)
    expect(p.activeStep).toBe(2)
    p.snap(4)
    expect(p.activeStep).toBe(4)
    p.setTarget(1)
    expect(p.activeStep).toBe(4)
  })

  it('snaps instantly with reduced motion', () => {
    const p = new BuildPlayer(5, { reducedMotion: true })
    p.setTarget(4)
    expect(progressOf(p)).toEqual([1, 1, 1, 1, 0])
    expect(p.animating).toBe(false)
    p.setTarget(1)
    expect(progressOf(p)).toEqual([1, 0, 0, 0, 0])
  })

  it('clamps targets and replays the current step', () => {
    const p = new BuildPlayer(3)
    p.setTarget(99)
    expect(p.target).toBe(3)
    p.setTarget(-2)
    expect(p.target).toBe(0)
    p.snap(2)
    p.replay()
    expect(p.stepProgress(2)).toBe(0)
    expect(p.stepProgress(1)).toBe(1)
    p.update(1.3)
    expect(p.stepProgress(2)).toBe(1)
  })
})

describe('partProgress (stagger inside a step)', () => {
  it('passes the step progress through when there is one order', () => {
    expect(partProgress(0.3, 0, 1)).toBe(0.3)
  })

  it('starts later orders later and finishes all of them together', () => {
    const orders = 3
    expect(partProgress(0, 0, orders)).toBe(0)
    expect(partProgress(0, 2, orders)).toBe(0)
    expect(partProgress(0.3, 0, orders)).toBeGreaterThan(0)
    expect(partProgress(0.3, 2, orders)).toBe(0)
    expect(partProgress(0.6, 0, orders)).toBeCloseTo(1)
    for (let o = 0; o < orders; o++) expect(partProgress(1, o, orders)).toBe(1)
    // Monotonic in step progress.
    let last = 0
    for (let s = 0; s <= 1; s += 0.05) {
      const v = partProgress(s, 1, orders)
      expect(v).toBeGreaterThanOrEqual(last)
      last = v
    }
  })
})
