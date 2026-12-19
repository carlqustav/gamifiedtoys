import { describe, expect, it } from 'vitest'
import { DriftGame, lobeMarks, type GameEvent } from '../src/games/drift/game'
import { slipAngle, speedOf, stepCar, SWIRLY, type Car } from '../src/games/drift/physics'
import { DRIFT_SLIP, DriftScore, GRACE, LAP_BONUS, MAX_MULT, MULT_EVERY } from '../src/games/drift/score'
import {
  boxesOverlap,
  clearance,
  EDGE_BAND,
  generateTrack,
  HALF_WIDTH,
  locate,
  minGap,
  minRadius,
  pointAt,
  type Track,
} from '../src/games/drift/track'

const SIZE = { halfLength: 25, halfWidth: 15 }
const DT = 1 / 60

/** Steers towards a point a little way ahead on the centreline. */
function autopilot(g: DriftGame, ahead = 110, gain = 2.2): number {
  // Follow the car's own lane: at the crossing the nearest point may be on the other one.
  const { p } = pointAt(g.track, g.s + ahead)
  const want = Math.atan2(p[1] - g.car.y, p[0] - g.car.x)
  // Aim along the velocity as well as the nose, so a slide is caught.
  const v = Math.atan2(g.car.vy, g.car.vx)
  const dir = g.speed > 30 ? v : g.car.heading
  const err = Math.atan2(Math.sin(want - dir), Math.cos(want - dir))
  return Math.max(-1, Math.min(1, err * gain))
}

function run(g: DriftGame, seconds: number, steer: (g: DriftGame) => number): GameEvent[] {
  const all: GameEvent[] = []
  for (let t = 0; t < seconds; t += DT) all.push(...g.update(DT, steer(g)))
  return all
}

describe('drift scoring', () => {
  it('drifting builds pending points and a multiplier that grows with time', () => {
    const s = new DriftScore()
    const ev = s.update(DT, 0.5, 240, 240)
    expect(ev).toContainEqual({ type: 'drift' })
    expect(s.active).toBe(true)
    for (let t = 0; t < MULT_EVERY * 2.5; t += DT) s.update(DT, 0.5, 240, 240)
    expect(s.multiplier).toBe(3)
    expect(s.pending).toBeGreaterThan(0)
    expect(s.banked).toBe(0)
  })

  it('the multiplier stops at its maximum', () => {
    const s = new DriftScore()
    for (let t = 0; t < MULT_EVERY * (MAX_MULT + 5); t += DT) s.update(DT, 0.5, 240, 240)
    expect(s.multiplier).toBe(MAX_MULT)
  })

  it('ending a drift banks the pending points after the grace time', () => {
    const s = new DriftScore()
    for (let t = 0; t < 2; t += DT) s.update(DT, 0.5, 240, 240)
    const pending = s.pending
    const mult = s.multiplier
    let banked: GameEvent[] = []
    for (let t = 0; t < GRACE * 0.5; t += DT) banked = banked.concat(s.update(DT, 0.05, 240, 240))
    expect(banked).toEqual([])
    expect(s.active).toBe(true)
    for (let t = 0; t < GRACE; t += DT) banked = banked.concat(s.update(DT, 0.05, 240, 240))
    expect(banked).toEqual([{ type: 'bank', points: pending, multiplier: mult, reason: 'drift' }])
    expect(s.banked).toBe(pending)
    expect(s.active).toBe(false)
  })

  it('a crash throws the pending points away and keeps the banked ones', () => {
    const s = new DriftScore()
    for (let t = 0; t < 1; t += DT) s.update(DT, 0.5, 240, 240)
    for (let t = 0; t < 1; t += DT) s.update(DT, 0, 240, 240)
    const banked = s.banked
    expect(banked).toBeGreaterThan(0)
    for (let t = 0; t < 2; t += DT) s.update(DT, 0.5, 240, 240)
    const pending = s.pending
    expect(s.crash()).toEqual({ type: 'lost', points: pending })
    expect(s.banked).toBe(banked)
    expect(s.pending).toBe(0)
    expect(s.multiplier).toBe(1)
  })

  it('a lap banks nothing: the drift carries on with its points and multiplier', () => {
    const s = new DriftScore()
    for (let t = 0; t < MULT_EVERY * 2.2; t += DT) s.update(DT, 0.5, 240, 240)
    const mult = s.multiplier
    const base = s.base
    s.lap()
    expect(s.banked).toBe(0)
    expect(s.active).toBe(true)
    expect(s.base).toBe(base)
    expect(s.multiplier).toBe(mult)
    s.update(DT, 0.5, 240, 240)
    expect(s.base).toBeGreaterThan(base)
  })

  it('every finished lap adds 0.5 to the bonus a chain is multiplied by', () => {
    const s = new DriftScore()
    expect(s.lapBonus).toBe(1)
    s.lap()
    s.lap()
    expect(s.lapBonus).toBe(1 + 2 * LAP_BONUS)
    for (let t = 0; t < MULT_EVERY * 1.5; t += DT) s.update(DT, 0.5, 240, 240)
    const base = s.base
    expect(s.multiplier).toBe(2)
    expect(s.total).toBe(4)
    expect(s.pending).toBe(Math.round(base * 2 * 2))
    // A drift going over the line banks when it ends, at the raised bonus.
    s.lap()
    expect(s.lapBonus).toBe(1 + 3 * LAP_BONUS)
    expect(s.pending).toBe(Math.round(base * 2 * 2.5))
  })

  it('time up banks the drift in progress', () => {
    const s = new DriftScore()
    for (let t = 0; t < 1.5; t += DT) s.update(DT, 0.5, 240, 240)
    const pending = s.pending
    expect(s.finish()).toMatchObject({ type: 'bank', points: pending, reason: 'time' })
    expect(s.banked).toBe(pending)
  })

  it('slow or straight driving scores nothing', () => {
    const s = new DriftScore()
    for (let t = 0; t < 3; t += DT) s.update(DT, 0.5, 40, 240)
    for (let t = 0; t < 3; t += DT) s.update(DT, DRIFT_SLIP * 0.5, 240, 240)
    expect(s.banked + s.pending).toBe(0)
  })
})

describe('swirly-wheel physics', () => {
  const fresh = (): Car => ({ x: 0, y: 0, heading: 0, vx: 0, vy: 0 })

  it('speeds up to cruising speed by itself', () => {
    const c = fresh()
    for (let t = 0; t < 2; t += DT) stepCar(c, DT, 0)
    expect(speedOf(c)).toBeCloseTo(SWIRLY.speed, 0)
    expect(c.y).toBeCloseTo(0, 6)
    expect(c.x).toBeGreaterThan(200)
  })

  it('holding a steer slides the tail out past the drift threshold; letting go straightens up', () => {
    const c = fresh()
    for (let t = 0; t < 2; t += DT) stepCar(c, DT, 0)
    for (let t = 0; t < 1; t += DT) stepCar(c, DT, 1)
    expect(slipAngle(c)).toBeLessThan(-DRIFT_SLIP * 2) // turning left: the car slides out to the right
    for (let t = 0; t < 1.2; t += DT) stepCar(c, DT, 0)
    expect(Math.abs(slipAngle(c))).toBeLessThan(DRIFT_SLIP)
  })

  it('steering left turns the heading counter-clockwise', () => {
    const c = fresh()
    for (let t = 0; t < 1; t += DT) stepCar(c, DT, 0)
    for (let t = 0; t < 0.3; t += DT) stepCar(c, DT, 1)
    expect(c.heading).toBeGreaterThan(0.3)
  })
})

describe('living-room track', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i * 7919 + 13)
  const tracks = seeds.map(generateTrack)

  it('is the same room for the same seed and differs between seeds', () => {
    expect(generateTrack(seeds[3])).toEqual(tracks[3])
    expect(tracks[0].points[10]).not.toEqual(tracks[1].points[10])
  })

  it.each(tracks.map((t) => [t.seed, t] as const))('seed %i: a valid figure 8 inside the room', (_, t: Track) => {
    expect(t.points.length).toBeGreaterThan(100)
    expect(minRadius(t.points)).toBeGreaterThan(HALF_WIDTH + EDGE_BAND)
    // Apart from the crossing, no two stretches come close enough for their edges to touch.
    expect(minGap(t.points, t.cum, t.length, t.crossing)).toBeGreaterThan(2 * (HALF_WIDTH + EDGE_BAND))
    for (const p of t.points) {
      expect(Math.abs(p[0])).toBeLessThan(t.room.w / 2 - HALF_WIDTH - EDGE_BAND)
      expect(Math.abs(p[1])).toBeLessThan(t.room.d / 2 - HALF_WIDTH - EDGE_BAND)
    }
    // It stands upright, one lobe above the other on screen: an 8, not an ∞.
    const xs = t.points.map((p) => p[0])
    const ys = t.points.map((p) => p[1])
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1.3 * (Math.max(...xs) - Math.min(...xs)))
    // It is an 8: the centreline crosses itself exactly once, at the crossing, at a wide angle.
    const n = t.points.length
    const hits: [number, number][] = []
    for (let i = 0; i < n; i++)
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue
        const [a, b, c, d] = [t.points[i], t.points[(i + 1) % n], t.points[j], t.points[(j + 1) % n]]
        const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
        if (Math.abs(den) < 1e-9) continue
        const u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den
        const v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den
        if (u >= 0 && u < 1 && v >= 0 && v < 1) hits.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])])
      }
    expect(hits).toHaveLength(1)
    expect(Math.hypot(hits[0][0] - t.crossing.x, hits[0][1] - t.crossing.y)).toBeLessThan(5)
    expect(t.crossing.angle).toBeGreaterThan(1.2)
    // The start line is well away from the crossing.
    expect(Math.hypot(t.points[0][0] - t.crossing.x, t.points[0][1] - t.crossing.y)).toBeGreaterThan(t.crossing.r)
    // Closed: the last point is a normal step away from the first.
    const a = t.points[t.points.length - 1]
    const b = t.points[0]
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan((t.length / t.points.length) * 1.5)
  })

  it.each(tracks.map((t) => [t.seed, t] as const))('seed %i: furniture and edge items stay off the corridor', (_, t: Track) => {
    expect(t.props.some((p) => p.kind === 'sofa' || p.kind === 'tv' || p.kind === 'armchair')).toBe(true)
    for (const p of t.props) {
      const c = Math.cos(p.rot)
      const s = Math.sin(p.rot)
      for (const [u, v] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
        [0, 0],
      ]) {
        const x = p.x + u * p.w * c - v * p.d * s
        const y = p.y + u * p.w * s + v * p.d * c
        expect(clearance(t.points, x, y)).toBeGreaterThan(HALF_WIDTH)
        expect(Math.abs(x)).toBeLessThanOrEqual(t.room.w / 2)
        expect(Math.abs(y)).toBeLessThanOrEqual(t.room.d / 2)
      }
    }
    const solid = t.props.filter((p) => p.kind !== 'rug')
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++) expect(boxesOverlap(solid[i], solid[j])).toBe(false)
    expect(t.edges.length).toBeGreaterThan(40)
    for (const e of t.edges) expect(clearance(t.points, e.x, e.y)).toBeGreaterThan(HALF_WIDTH + 2)
  })

  it.each(tracks.map((t) => [t.seed, t] as const))('seed %i: arrow papers lie on the track, pointing the way of the race', (_, t: Track) => {
    expect(t.arrows.length).toBeGreaterThanOrEqual(10)
    for (const a of t.arrows) {
      const at = locate(t, a.x, a.y)
      expect(Math.abs(at.d)).toBeLessThan(HALF_WIDTH - a.d / 2)
      // Roughly along the race direction (a little askew, as if dropped).
      const off = Math.atan2(Math.sin(a.rot - Math.atan2(at.t[1], at.t[0])), Math.cos(a.rot - Math.atan2(at.t[1], at.t[0])))
      expect(Math.abs(off)).toBeLessThan(0.25)
      // Not on the shared floor where the lanes cross.
      expect(Math.hypot(a.x - t.crossing.x, a.y - t.crossing.y)).toBeGreaterThan(HALF_WIDTH + a.w / 2)
    }
    expect(new Set(t.arrows.map((a) => a.kind)).size).toBeGreaterThan(1)
  })
})

describe('a round', () => {
  const track = generateTrack(2024)

  it('counts down, then runs for a minute and banks the last drift when time is up', () => {
    const g = new DriftGame(track, SIZE)
    const first = run(g, 3.05, () => 1)
    expect(first.filter((e) => e.type === 'count').map((e) => (e as { n: number }).n)).toEqual([2, 1])
    expect(first).toContainEqual({ type: 'go' })
    expect(g.phase).toBe('running')
    // Nothing moves during the countdown.
    const g2 = new DriftGame(track, SIZE)
    const start = { ...g2.car }
    run(g2, 2.9, () => 1)
    expect(g2.car).toEqual(start)

    const evs = run(g, 61, (x) => autopilot(x))
    expect(g.phase).toBe('over')
    expect(evs.filter((e) => e.type === 'over')).toHaveLength(1)
    const banks = evs.filter((e) => e.type === 'bank') as { points: number }[]
    expect(banks.reduce((s, e) => s + e.points, 0)).toBe(g.score.banked)
    expect(g.score.active).toBe(false)
  })

  it.each([2024, 13, 99, 5, 77])('seed %i: a careful driver laps the room without crashing, on/off keys included', (seed) => {
    const t = generateTrack(seed)
    for (const keys of [false, true]) {
      for (const size of [SIZE, { halfLength: 40, halfWidth: 14 }]) {
        const g = new DriftGame(t, size, { countdown: 0 })
        const evs = run(g, 60, (x) => {
          const s = autopilot(x, keys ? 130 : 150, keys ? 1 : 1.2)
          return keys ? (Math.abs(s) < 0.12 ? 0 : Math.sign(s)) : s
        })
        expect(g.crashes).toBe(0)
        expect(g.laps).toBeGreaterThanOrEqual(4)
        expect(evs.filter((e) => e.type === 'lap')).toHaveLength(g.laps)
        expect(g.score.banked).toBeGreaterThan(1000)
      }
    }
  })

  it('steering into the cushions crashes without ending the round, and loses the pending points', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    let evs: GameEvent[] = []
    for (let t = 0; t < 4 && g.crashes === 0; t += DT) evs = evs.concat(g.update(DT, 1))
    expect(g.crashes).toBeGreaterThan(0)
    expect(g.phase).toBe('running')
    const crash = evs.find((e) => e.type === 'crash') as { lost: number }
    expect(crash).toBeDefined()
    expect(g.score.pending).toBe(0)
    // The car stays inside the band of cushions.
    const at = g.where()
    expect(Math.abs(at.d)).toBeLessThan(HALF_WIDTH + EDGE_BAND)
  })

  it('a glancing touch slides along the cushions without a crash', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    // Put the car against the left edge of the start straight, moving along the track and drifting slightly into it.
    const { p, t } = pointAt(track, 80)
    const n = [-t[1], t[0]]
    g.car.x = p[0] + n[0] * (HALF_WIDTH - SIZE.halfWidth - 1)
    g.car.y = p[1] + n[1] * (HALF_WIDTH - SIZE.halfWidth - 1)
    g.car.heading = Math.atan2(t[1], t[0])
    g.car.vx = t[0] * 200 + n[0] * 30
    g.car.vy = t[1] * 200 + n[1] * 30
    run(g, 0.3, () => 0)
    expect(g.crashes).toBe(0)
    expect(g.speed).toBeGreaterThan(150)
  })

  it('crossing the line backwards and forwards does not count laps', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    // Teleport around the start line both ways.
    for (const s of [-20, 20, -20, 20, -20]) {
      const { p } = pointAt(track, s)
      g.car.x = p[0]
      g.car.y = p[1]
      g.car.vx = 0
      g.car.vy = 0
      g.update(1 / 120, 0)
    }
    expect(g.laps).toBe(0)
  })

  it.each([2024, 13, 99])('seed %i: going round one lobe of the 8 again and again never makes a lap', (seed) => {
    const t = generateTrack(seed)
    const marks = lobeMarks(t)
    expect(marks).toHaveLength(2)
    const L = t.length
    // Where the lane passes through the crossing: the lobes run between.
    const passes = t.points
      .map((p, i) => ({ d: Math.hypot(p[0] - t.crossing.x, p[1] - t.crossing.y), s: t.cum[i] }))
      .filter((x) => x.d < 12)
      .map((x) => x.s)
    const s1 = Math.min(...passes)
    const s2 = passes.find((s) => s - s1 > L / 4)!
    for (const [from, to] of [
      [s1, s2],
      [s2, s1 + L],
    ]) {
      const g = new DriftGame(t, SIZE, { countdown: 0 })
      // Drive the lobe, then turn straight back into it at the crossing, three times over.
      for (let loop = 0; loop < 3; loop++) {
        for (let s = from + 30; s < to - 30; s += 3) {
          const { p, t: tan } = pointAt(t, s)
          Object.assign(g.car, { x: p[0], y: p[1], heading: Math.atan2(tan[1], tan[0]), vx: tan[0] * 200, vy: tan[1] * 200 })
          g.update(1 / 120, 0)
        }
      }
      expect(g.laps).toBe(0)
    }
  })

  describe.each([2024, 13, 99])('seed %i: the far lobe may be driven either way', (seed) => {
    const t = generateTrack(seed)
    const L = t.length
    const passes = t.points
      .map((p, i) => ({ d: Math.hypot(p[0] - t.crossing.x, p[1] - t.crossing.y), s: t.cum[i] }))
      .filter((x) => x.d < 12)
      .map((x) => x.s)
    // Where the lane crosses itself: the line's lobe is [s2, L) + [0, s1], the far one (s1, s2).
    const s1 = Math.min(...passes)
    const s2 = passes.find((x) => x - s1 > L / 4)!
    /** Teleport the car along the centreline from s = a to s = b (either way), facing the way it goes. */
    const drive = (g: DriftGame, a: number, b: number, evs: GameEvent[] = []) => {
      const dir = Math.sign(b - a)
      for (let x = a; dir * (b - x) > 0; x += dir * 3) {
        const { p, t: tan } = pointAt(t, x)
        const [hx, hy] = [tan[0] * dir, tan[1] * dir]
        Object.assign(g.car, { x: p[0], y: p[1], heading: Math.atan2(hy, hx), vx: hx * 200, vy: hy * 200 })
        evs.push(...g.update(1 / 120, 0))
      }
      return evs
    }

    it('the line\'s lobe the right way and the far lobe backwards make a lap', () => {
      const g = new DriftGame(t, SIZE, { countdown: 0 })
      const evs: GameEvent[] = []
      drive(g, -45, s1, evs)
      // Turn at the crossing into the far lobe, the wrong way round it.
      drive(g, s2, s1, evs)
      expect(evs.some((e) => e.type === 'lap')).toBe(false)
      // Turn again at the crossing, back into the line's lobe, and over the line.
      drive(g, s2, L + 20, evs)
      expect(g.laps).toBe(1)
      expect(evs.filter((e) => e.type === 'lap')).toHaveLength(1)
      // And again, for a second lap.
      drive(g, 20, s1)
      drive(g, s2, s1)
      drive(g, s2, L + 20)
      expect(g.laps).toBe(2)
    })

    it('the whole 8 the right way is still one lap', () => {
      const g = new DriftGame(t, SIZE, { countdown: 0 })
      drive(g, -45, L + 20)
      expect(g.laps).toBe(1)
    })

    it('the far lobe backwards, again and again, never makes a lap', () => {
      const g = new DriftGame(t, SIZE, { countdown: 0 })
      drive(g, -45, s1)
      for (let loop = 0; loop < 3; loop++) drive(g, s2, s1)
      expect(g.laps).toBe(0)
    })

    it('the line\'s lobe driven backwards does not count, whichever way the far lobe goes', () => {
      for (const far of [
        [s1, s2],
        [s2, s1],
      ]) {
        const g = new DriftGame(t, SIZE, { countdown: 0 })
        // Backwards from the start, round the line's lobe to the crossing, the far lobe, then backwards over the line.
        drive(g, 30, -(L - s2))
        drive(g, far[0], far[1])
        drive(g, s1, -30)
        drive(g, L - 30, s2)
        drive(g, s1 + 10, -10)
        expect(g.laps).toBe(0)
      }
    })
  })

  it.each([2024, 13, 99, 5])('seed %i: the car hits the cushions, books and blocks where they are drawn', (seed) => {
    const t = generateTrack(seed)
    const size = { halfLength: 12, halfWidth: 8 }
    let touched = 0
    let clear = 0
    for (const e of t.edges) {
      // From the item towards the lane, square to its long side.
      const ux = Math.cos(e.rot)
      const uy = Math.sin(e.rot)
      const at = locate(t, e.x, e.y)
      const inward = -Math.sign(at.d)
      const sx = -uy * Math.sign(-uy * at.n[0] * inward + ux * at.n[1] * inward)
      const sy = ux * Math.sign(-uy * at.n[0] * inward + ux * at.n[1] * inward)
      for (const gap of [-2, 2]) {
        const off = e.d / 2 + size.halfWidth + gap
        const car = { x: e.x + sx * off, y: e.y + sy * off, rot: e.rot, w: size.halfLength * 2, d: size.halfWidth * 2 }
        // Only where nothing else is in the way.
        if (t.edges.some((o) => o !== e && boxesOverlap(car, o, 4))) continue
        const g = new DriftGame(t, size, { countdown: 0 })
        g.phase = 'over'
        Object.assign(g.car, { x: car.x, y: car.y, heading: e.rot, vx: 0, vy: 0 })
        g.update(1 / 120, 0)
        const moved = Math.hypot(g.car.x - car.x, g.car.y - car.y)
        if (gap < 0) {
          expect(moved).toBeGreaterThan(1.5)
          touched++
        } else {
          expect(moved).toBe(0)
          clear++
        }
      }
    }
    expect(touched).toBeGreaterThan(t.edges.length / 3)
    expect(clear).toBeGreaterThan(t.edges.length / 3)
  })

  it('driving through the crossing follows the lane: one lap is one whole figure 8', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    let crossings = 0
    let inside = false
    let prev = g.progress
    for (let t = 0; t < 60 && g.laps < 2; t += DT) {
      g.update(DT, autopilot(g, 150, 1.2))
      const c = Math.hypot(g.car.x - track.crossing.x, g.car.y - track.crossing.y) < 40
      if (c && !inside) crossings++
      inside = c
      // Progress never jumps to the other lane: a frame's worth of driving at most.
      expect(Math.abs(g.progress - prev)).toBeLessThan(10)
      prev = g.progress
    }
    expect(g.laps).toBe(2)
    // Two passes through the middle per lap.
    expect(crossings).toBeGreaterThanOrEqual(3)
    expect(crossings).toBeLessThanOrEqual(5)
  })

  it('a stuck car can be put back on its lane; the drift in progress is lost, not counted as a crash', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    run(g, 3, (x) => autopilot(x))
    const s = g.s
    // Wedge it sideways against the edge.
    const { p, t } = pointAt(track, s)
    g.car.x = p[0] - t[1] * (HALF_WIDTH - 20)
    g.car.y = p[1] + t[0] * (HALF_WIDTH - 20)
    g.car.heading += 1.4
    g.score.update(DT, 0.5, 200, 200)
    g.score.update(0.5, 0.5, 200, 200)
    expect(g.score.pending).toBeGreaterThan(0)
    const evs = g.reset()
    expect(evs).toHaveLength(1)
    expect(evs[0]).toMatchObject({ type: 'reset' })
    expect((evs[0] as { lost: number }).lost).toBeGreaterThan(0)
    expect(g.score.pending).toBe(0)
    expect(g.crashes).toBe(0)
    const at = g.where()
    expect(Math.abs(at.d)).toBeLessThan(1)
    expect(Math.abs(at.s - s)).toBeLessThan(1)
    expect(g.speed).toBe(0)
    // And it drives on by itself.
    run(g, 2, (x) => autopilot(x))
    expect(g.speed).toBeGreaterThan(150)
    expect(g.crashes).toBe(0)
    // Not before the start.
    expect(new DriftGame(track, SIZE).reset()).toEqual([])
  })

  it('a lap finished mid-drift banks nothing and the drift goes on', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    // Drift with a slalom-ish autopilot until a lap ends during a drift.
    let found = false
    for (let t = 0; t < 60 && !found; t += DT) {
      const before = { banked: g.score.banked, mult: g.score.multiplier, active: g.score.active }
      const evs = g.update(DT, autopilot(g, 90, 4))
      if (before.active && g.score.active && evs.some((e) => e.type === 'lap')) {
        expect(evs.some((e) => e.type === 'bank')).toBe(false)
        expect(g.score.banked).toBe(before.banked)
        expect(g.score.multiplier).toBeGreaterThanOrEqual(before.mult)
        found = true
      }
    }
    expect(found).toBe(true)
  })
})

describe('which builds get the drift game', () => {
  it('exactly the authored builds that ride on swirly wheels', async () => {
    const { DREAMER_GAMES } = await import('../src/toys/modu/games')
    const { makeDreamer } = await import('../src/toys/modu/dreamer')
    const { isAuthored } = await import('../src/engine/kit')
    const product = makeDreamer()
    const swirly = product.builds
      .filter(isAuthored)
      .filter((b) => b.parts.some((p) => product.partTypes[p.type].kind === 'caster'))
      .map((b) => b.id)
    const { DRIFT_TEXT } = await import('../src/games/drift/text')
    const drift = DREAMER_GAMES.filter((g) => g.title === DRIFT_TEXT.title)
    expect(drift.map((g) => g.build).sort()).toEqual(swirly.sort())
    expect(swirly.sort()).toEqual(['long-ride', 'scooter-board', 'swirly-ride', 'wheely-cart'])
    for (const g of DREAMER_GAMES) {
      expect(g.title.tr).toBeTruthy()
      expect(g.title.en).toBeTruthy()
    }
  })
})
