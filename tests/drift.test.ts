import { describe, expect, it } from 'vitest'
import { DriftGame, type GameEvent } from '../src/games/drift/game'
import { slipAngle, speedOf, stepCar, SWIRLY, type Car } from '../src/games/drift/physics'
import { DRIFT_SLIP, DriftScore, GRACE, MAX_MULT, MULT_EVERY } from '../src/games/drift/score'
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
  ROOM,
  type Track,
} from '../src/games/drift/track'

const SIZE = { halfLength: 25, halfWidth: 15 }
const DT = 1 / 60

/** Steers towards a point a little way ahead on the centreline. */
function autopilot(g: DriftGame, ahead = 110, gain = 2.2): number {
  const at = locate(g.track, g.car.x, g.car.y)
  const { p } = pointAt(g.track, at.s + ahead)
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

  it('a lap banks mid-drift and the drift carries on with its multiplier', () => {
    const s = new DriftScore()
    for (let t = 0; t < MULT_EVERY * 2.2; t += DT) s.update(DT, 0.5, 240, 240)
    const mult = s.multiplier
    const pending = s.pending
    expect(s.lap()).toEqual({ type: 'bank', points: pending, multiplier: mult, reason: 'lap' })
    expect(s.active).toBe(true)
    expect(s.pending).toBe(0)
    expect(s.multiplier).toBe(mult)
    s.update(DT, 0.5, 240, 240)
    expect(s.pending).toBeGreaterThan(0)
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

  it.each(tracks.map((t) => [t.seed, t] as const))('seed %i: a valid loop inside the room', (_, t: Track) => {
    expect(t.points.length).toBeGreaterThan(100)
    expect(minRadius(t.points)).toBeGreaterThan(HALF_WIDTH + EDGE_BAND)
    expect(minGap(t.points, t.cum, t.length)).toBeGreaterThan(2 * (HALF_WIDTH + EDGE_BAND))
    for (const p of t.points) {
      expect(Math.abs(p[0])).toBeLessThan(ROOM.w / 2 - HALF_WIDTH - EDGE_BAND)
      expect(Math.abs(p[1])).toBeLessThan(ROOM.d / 2 - HALF_WIDTH - EDGE_BAND)
    }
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
        expect(Math.abs(x)).toBeLessThanOrEqual(ROOM.w / 2)
        expect(Math.abs(y)).toBeLessThanOrEqual(ROOM.d / 2)
      }
    }
    const solid = t.props.filter((p) => p.kind !== 'rug')
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++) expect(boxesOverlap(solid[i], solid[j])).toBe(false)
    expect(t.edges.length).toBeGreaterThan(40)
    for (const e of t.edges) expect(clearance(t.points, e.x, e.y)).toBeGreaterThan(HALF_WIDTH + 2)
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
        expect(g.laps).toBeGreaterThanOrEqual(7)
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
    // The car stays inside the corridor.
    const at = locate(track, g.car.x, g.car.y)
    expect(Math.abs(at.d)).toBeLessThan(HALF_WIDTH)
  })

  it('a glancing touch slides along the cushions without a crash', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    run(g, 1.5, () => 0)
    // Put the car against the left edge, moving along the track and drifting slightly into it.
    const { p, t } = pointAt(track, 300)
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

  it('a lap finished mid-drift banks it and the drift keeps its multiplier', () => {
    const g = new DriftGame(track, SIZE, { countdown: 0 })
    // Drift with a slalom-ish autopilot until a lap ends during a drift.
    let found = false
    for (let t = 0; t < 60 && !found; t += DT) {
      const before = g.score.multiplier
      const evs = g.update(DT, autopilot(g, 90, 4))
      const lap = evs.findIndex((e) => e.type === 'lap')
      if (lap >= 0 && g.score.active) {
        const bank = evs.slice(lap).find((e) => e.type === 'bank') as { reason: string } | undefined
        if (bank) {
          expect(bank.reason).toBe('lap')
          expect(g.score.multiplier).toBeGreaterThanOrEqual(before)
          found = true
        }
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
    expect(DREAMER_GAMES.map((g) => g.build).sort()).toEqual(swirly.sort())
    expect(swirly.sort()).toEqual(['long-ride', 'scooter-board'])
    for (const g of DREAMER_GAMES) {
      expect(g.title.tr).toBeTruthy()
      expect(g.title.en).toBeTruthy()
    }
  })
})
