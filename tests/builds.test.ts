// Validator for the authored builds: physical plausibility, set contents and
// texts. A failing case names the build and the parts involved.
import { describe, expect, it } from 'vitest'
import { computeConnections } from '../src/engine/assembly/connections'
import { partWorldBounds } from '../src/engine/assembly/tray'
import { isAuthored, type Build, type Placement, type Text } from '../src/engine/kit'
import { add, clamp01, cross, dist, dot, len, normalize, quatConj, rotate, scale, sub, type Vec3 } from '../src/engine/math'
import { DREAMER_BUILDS } from '../src/toys/modu/builds/catalog'
import { AUTHORED, makeDreamer } from '../src/toys/modu/dreamer'
import {
  BASE,
  CASTER_HEIGHT,
  CASTER_STEM,
  DREAMER_INVENTORY,
  DREAMER_PEGS_TOTAL,
  PEG_RADIUS,
  WHEEL_RADIUS,
  WHEEL_THICKNESS,
  baseUndersideY,
} from '../src/toys/modu/parts'

const product = makeDreamer()
const types = product.partTypes
const builds = product.builds.filter(isAuthored) as Build[]

const hasText = (t: Text | undefined) => !!t && t.tr.trim().length > 0 && t.en.trim().length > 0

// ── Solid shapes, part-local, `inset` cm inside the surface ──────────────────
function inside(type: string, p: Vec3, inset: number): boolean {
  const [x, y, z] = p
  switch (type) {
    case 'square':
      return Math.abs(x) < 10 - inset && Math.abs(y) < 5 - inset && Math.abs(z) < 10 - inset
    case 'round':
      return Math.abs(x) < 15 - inset && y > -5 + inset && Math.hypot(y + 5, z) < 10 - inset
    case 'angle':
      return Math.abs(z) < 10 - inset && Math.abs(y) < 5 - inset && x > -10 + inset && x < 5 - y - inset * Math.SQRT2
    case 'base': {
      const bottom = Math.abs(x) > BASE.plateauHalf ? BASE.height / 2 - BASE.wingThickness : baseUndersideY(x)
      return Math.abs(x) < 25 - inset && Math.abs(z) < 15 - inset && y < 5 - inset && y > bottom + inset
    }
    case 'foamWheel':
      return Math.abs(y) < WHEEL_THICKNESS / 2 - inset && Math.hypot(x, z) < WHEEL_RADIUS - inset
    default:
      return false
  }
}

const toLocal = (part: Placement, w: Vec3): Vec3 => rotate(quatConj(part.pose.quat), sub(w, part.pose.pos))
const toWorld = (part: Placement, l: Vec3): Vec3 => add(part.pose.pos, rotate(part.pose.quat, l))
const isSolid = (p: Placement) => types[p.type].kind === 'block' || types[p.type].kind === 'wheel'
const axisOf = (p: Placement): Vec3 => rotate(p.pose.quat, [0, 1, 0])

/** Interior sample points of a solid part, world space. */
function samples(part: Placement, step = 2, inset = 0.5): Vec3[] {
  const b = types[part.type].bounds
  const out: Vec3[] = []
  for (let x = b.min[0] + step / 2; x < b.max[0]; x += step)
    for (let y = b.min[1] + step / 4; y < b.max[1]; y += step / 2)
      for (let z = b.min[2] + step / 2; z < b.max[2]; z += step) {
        const l: Vec3 = [x, y, z]
        if (inside(part.type, l, inset)) out.push(toWorld(part, l))
      }
  return out
}

/** Peg (or caster stem) as a segment. */
function segment(p: Placement): [Vec3, Vec3] {
  const t = types[p.type]
  const a = axisOf(p)
  if (t.kind === 'caster') return [p.pose.pos, add(p.pose.pos, scale(a, CASTER_STEM))]
  const [lo, hi] = t.span ?? [0, 0]
  return [add(p.pose.pos, scale(a, lo)), add(p.pose.pos, scale(a, hi))]
}

/** Closest distance between segments (Ericson, Real-Time Collision Detection 5.1.9). */
function segmentDistance([p1, q1]: [Vec3, Vec3], [p2, q2]: [Vec3, Vec3]): number {
  const d1 = sub(q1, p1)
  const d2 = sub(q2, p2)
  const r = sub(p1, p2)
  const a = dot(d1, d1)
  const e = dot(d2, d2)
  const f = dot(d2, r)
  const c = dot(d1, r)
  const b = dot(d1, d2)
  const denom = a * e - b * b
  let s = denom > 1e-9 ? clamp01((b * f - c * e) / denom) : 0
  let t = (b * s + f) / e
  if (t < 0) {
    t = 0
    s = clamp01(-c / a)
  } else if (t > 1) {
    t = 1
    s = clamp01((b - c) / a)
  }
  return dist(add(p1, scale(d1, s)), add(p2, scale(d2, t)))
}

/** Builds that are more than one object (the chair and the table stand apart). */
const SEPARATE_PIECES: Readonly<Record<string, number>> = { 'chair-table': 2 }

/** Is world point w inside the cylinder of radius r around the segment (ends excluded)? */
function inCylinder(w: Vec3, [s0, s1]: [Vec3, Vec3], r: number): boolean {
  const d = sub(s1, s0)
  const length = len(d)
  const a = scale(d, 1 / length)
  const rel = sub(w, s0)
  const t = dot(rel, a)
  if (t <= 1e-6 || t >= length - 1e-6) return false
  return len(sub(rel, scale(a, t))) < r
}

/** Surface sample points of a peg-sized cylinder: the side plus both end caps. */
function cylinderSurface([s0, s1]: [Vec3, Vec3], r: number): Vec3[] {
  const d = sub(s1, s0)
  const length = len(d)
  const a = scale(d, 1 / length)
  const u = normalize(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  const v = cross(a, u)
  const ring = (t: number, rr: number) =>
    Array.from({ length: 24 }, (_, k) => {
      const ang = (k / 24) * Math.PI * 2
      return add(add(s0, scale(a, t)), add(scale(u, Math.cos(ang) * rr), scale(v, Math.sin(ang) * rr)))
    })
  const pts: Vec3[] = []
  for (let t = 0; t <= length + 1e-9; t += length / Math.ceil(length / 0.25)) pts.push(...ring(t, r))
  for (const t of [0, length]) for (const rr of [0, r / 3, (2 * r) / 3]) pts.push(...ring(t, rr))
  return pts
}

/** Do two peg cylinders overlap by more than a sliver? (Convex: a surface point of one lies in the other.) */
function cylindersOverlap(a: [Vec3, Vec3], b: [Vec3, Vec3], r = PEG_RADIUS, tolerance = 0.04): boolean {
  return (
    cylinderSurface(a, r).some((p) => inCylinder(p, b, r - tolerance)) ||
    cylinderSurface(b, r).some((p) => inCylinder(p, a, r - tolerance))
  )
}

describe('peg collision check', () => {
  it('catches crossing pegs and allows a near miss', () => {
    const across: [Vec3, Vec3] = [
      [-7.5, 0, 0],
      [7.5, 0, 0],
    ]
    expect(cylindersOverlap(across, [[0, -7.5, 0], [0, 7.5, 0]])).toBe(true)
    // A peg end stopping 0.05 cm short of another peg's side (as in the Rocker).
    const gap = PEG_RADIUS + 0.05
    expect(cylindersOverlap(across, [[0, -10, 0], [0, -gap, 0]])).toBe(false)
    expect(cylindersOverlap(across, [[0, -10, 0], [0, -PEG_RADIUS + 0.3, 0]])).toBe(true)
    // End to end in one through-hole.
    expect(cylindersOverlap(across, [[7.5, 0, 0], [12, 0, 0]])).toBe(false)
    expect(cylindersOverlap(across, [[6.5, 0, 0], [12, 0, 0]])).toBe(true)
  })
})

describe('catalog', () => {
  it('lists all 27 booklet builds with both languages', () => {
    expect(DREAMER_BUILDS).toHaveLength(27)
    expect(new Set(DREAMER_BUILDS.map((b) => b.id)).size).toBe(27)
    expect(new Set(DREAMER_BUILDS.map((b) => b.page)).size).toBe(27)
    for (const b of DREAMER_BUILDS) {
      expect(hasText(b.name), b.id).toBe(true)
      expect(hasText(b.description), b.id).toBe(true)
      if (b.tip) expect(hasText(b.tip), b.id).toBe(true)
      expect(b.ages[0]).toBeLessThanOrEqual(b.ages[1])
      expect(b.minutes).toBeGreaterThan(0)
      expect(b.categories.length).toBeGreaterThan(0)
    }
  })

  it('has 3D steps for the 10 chosen builds', () => {
    expect(Object.keys(AUTHORED)).toHaveLength(10)
    for (const [id, make] of Object.entries(AUTHORED)) {
      expect(DREAMER_BUILDS.some((b) => b.id === id), id).toBe(true)
      expect(make().id).toBe(id)
    }
    expect(builds).toHaveLength(10)
  })

  it('declares an inventory that matches the official set contents', () => {
    const blocks = ['base', 'square', 'round', 'angle'].reduce((s, k) => s + DREAMER_INVENTORY[k], 0)
    expect(blocks).toBe(7)
    expect(DREAMER_INVENTORY.pegLong + DREAMER_INVENTORY.pegConnector + DREAMER_INVENTORY.pegShort).toBe(DREAMER_PEGS_TOTAL)
    expect(DREAMER_INVENTORY.foamWheel).toBe(4)
    expect(DREAMER_INVENTORY.swirlyWheel).toBe(4)
  })
})

describe.each(builds.map((b) => [b.id, b] as const))('build %s', (_id, build) => {
  const conn = computeConnections(build.parts, types)
  const byId = new Map(build.parts.map((p) => [p.id, p]))
  const seatsOf = (id: string) => conn.seats.filter((s) => s.part === id)

  it('has texts, steps and unique parts', () => {
    expect(build.steps.length).toBeGreaterThan(0)
    for (const s of build.steps) {
      expect(hasText(s.text)).toBe(true)
      if (s.tip) expect(hasText(s.tip)).toBe(true)
    }
    expect(new Set(build.parts.map((p) => p.id)).size).toBe(build.parts.length)
    for (let s = 1; s <= build.steps.length; s++)
      expect(
        build.parts.some((p) => p.step === s),
        `step ${s} adds nothing`,
      ).toBe(true)
    for (const p of build.parts) {
      expect(p.step).toBeGreaterThanOrEqual(1)
      expect(p.step).toBeLessThanOrEqual(build.steps.length)
      expect(types[p.type], p.type).toBeDefined()
    }
  })

  it('uses only what is in the box', () => {
    const count: Record<string, number> = {}
    for (const p of build.parts) count[p.type] = (count[p.type] ?? 0) + 1
    for (const [type, n] of Object.entries(count)) expect(n, type).toBeLessThanOrEqual(DREAMER_INVENTORY[type] ?? 0)
  })

  it('seats every peg and caster in a hole and mounts every wheel', () => {
    expect(conn.loose).toEqual([])
    for (const p of build.parts) {
      const kind = types[p.type].kind
      const seats = seatsOf(p.id)
      if (kind === 'peg') {
        expect(seats.length, p.id).toBeLessThanOrEqual(2)
        if (seats.length === 2) expect(seats[0].block, p.id).not.toBe(seats[1].block)
      }
      if (kind === 'caster') expect(seats.length, p.id).toBe(1)
      if (kind === 'wheel') expect(conn.mounts.some((m) => m.wheel === p.id), p.id).toBe(true)
    }
  })

  it('holds all blocks together with pegs', () => {
    const blocks = build.parts.filter((p) => types[p.type].kind === 'block').map((p) => p.id)
    const parent = new Map(blocks.map((b) => [b, b]))
    const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!))
    for (const peg of build.parts) {
      const s = seatsOf(peg.id)
      if (s.length === 2) parent.set(find(s[0].block), find(s[1].block))
    }
    expect(new Set(blocks.map(find)).size).toBe(SEPARATE_PIECES[build.id] ?? 1)
  })

  it('stands on the floor with nothing below it', () => {
    let min = Infinity
    for (const p of build.parts) {
      const b = partWorldBounds(p, types[p.type])
      expect(b.min[1], p.id).toBeGreaterThanOrEqual(-0.01)
      min = Math.min(min, b.min[1])
    }
    expect(min).toBeLessThan(0.01)
  })

  it('has no solid parts inside each other', () => {
    const solids = build.parts.filter(isSolid)
    for (const a of solids)
      for (const b of solids) {
        if (a === b) continue
        const hit = samples(a).find((w) => inside(b.type, toLocal(b, w), 0.5))
        expect(hit, `${a.id} inside ${b.id}`).toBeUndefined()
      }
  })

  it('runs pegs and caster stems only through their own holes', () => {
    const pins = build.parts.filter((p) => types[p.type].kind === 'peg' || types[p.type].kind === 'caster')
    for (const p of pins) {
      const own = new Set(seatsOf(p.id).map((s) => s.block))
      for (const m of conn.mounts) if (m.peg === p.id) own.add(m.wheel)
      const [s0, s1] = segment(p)
      for (const solid of build.parts.filter(isSolid)) {
        if (own.has(solid.id)) continue
        for (let i = 0; i <= 20; i++) {
          const w = add(s0, scale(sub(s1, s0), i / 20))
          expect(inside(solid.type, toLocal(solid, w), 0.3), `${p.id} runs through ${solid.id}`).toBe(false)
        }
      }
      // A caster's body hangs below its mount point and must be clear too.
      if (types[p.type].kind === 'caster') {
        const down = scale(axisOf(p), -1)
        for (const solid of build.parts.filter(isSolid))
          for (let d = 0.5; d < CASTER_HEIGHT; d += 0.5)
            expect(
              inside(solid.type, toLocal(solid, add(p.pose.pos, scale(down, d))), 0.3),
              `${p.id} body inside ${solid.id}`,
            ).toBe(false)
      }
    }
  })

  it('never lets two pegs collide', () => {
    const pins = build.parts.filter((p) => types[p.type].kind === 'peg' || types[p.type].kind === 'caster')
    for (let i = 0; i < pins.length; i++)
      for (let j = i + 1; j < pins.length; j++) {
        const a = segment(pins[i])
        const b = segment(pins[j])
        // Cheap reject: axes further apart than two radii can't touch.
        if (segmentDistance(a, b) >= 2 * PEG_RADIUS) continue
        expect(cylindersOverlap(a, b), `${pins[i].id} × ${pins[j].id}`).toBe(false)
      }
  })

  it('adds every part onto something already there (or the floor)', () => {
    const before = (a: Placement, b: Placement) => a.step < b.step || (a.step === b.step && a.order < b.order)
    const onFloor = (p: Placement) => Math.abs(partWorldBounds(p, types[p.type]).min[1]) < 0.05
    // The first block is where the build starts: it may wait in the air
    // until its wheels or casters arrive (as in the booklet's drawings).
    const first = build.parts.find((p) => types[p.type].kind === 'block')
    for (const p of build.parts) {
      const kind = types[p.type].kind
      let ok = onFloor(p) || p === first
      if (kind === 'peg' || kind === 'caster')
        ok ||= seatsOf(p.id).some((s) => before(byId.get(s.block)!, p))
      if (kind === 'block')
        ok ||= conn.seats.some((s) => s.block === p.id && before(byId.get(s.part)!, p))
      if (kind === 'wheel')
        ok ||= conn.mounts.some((m) => m.wheel === p.id && before(byId.get(m.peg)!, p))
      expect(ok, `${p.id} (step ${p.step}) floats`).toBe(true)
    }
  })
})
