// What each of the set's parts looks like from the front, in any of its 24
// quarter-turn orientations: the outline Balance Tower's physics uses.
//
// Every part is a few convex solids (a peg: its shaft and its collar; the
// angle block is convex on its own). Turned, each solid's corners are
// projected on the view (x right, y up) and wrapped in a convex hull, so a
// piece is a list of convex polygons, in the part's own frame (cm), matching
// what the three.js mesh (toys/modu/meshes.ts) shows. Pure: no three.js.
import {
  CASTER_HEIGHT,
  CASTER_STEM,
  PEG_COLLAR_RADIUS,
  PEG_CONNECTOR,
  PEG_LONG,
  PEG_RADIUS,
  PEG_SHORT,
  WHEEL_RADIUS,
  WHEEL_THICKNESS,
} from '../../toys/modu/parts'

type P3 = readonly [number, number, number]
export type P2 = readonly [number, number]
/** A rotation as a 3×3 matrix, rows first. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number]
/** [x, y, z, w], as three.js's Quaternion takes it. */
export type Quat = readonly [number, number, number, number]

/** The parts Balance Tower can drop, with how heavy each is (a square block = 1, by volume). */
export const PIECE_MASS: Readonly<Record<string, number>> = {
  square: 1,
  round: 1.18,
  angle: 0.75,
  pegLong: 0.12,
  pegConnector: 0.1,
  pegShort: 0.07,
  foamWheel: 0.35,
  swirlyWheel: 0.2,
}

/** Points for a piece that becomes part of the build, before the height multiplier. */
export function basePoints(type: string): number {
  if (type === 'square' || type === 'round' || type === 'angle') return 20
  if (type === 'foamWheel' || type === 'swirlyWheel') return 15
  return 10
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): P3[] => {
  const pts: P3[] = []
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push([x, y, z])
  return pts
}

/** A cylinder along y, its round edge sampled at n points. */
const cylinder = (r: number, y0: number, y1: number, n = 16): P3[] => {
  const pts: P3[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    pts.push([r * Math.cos(a), y0, r * Math.sin(a)], [r * Math.cos(a), y1, r * Math.sin(a)])
  }
  return pts
}

/** A peg along y from a to b, with its collar at 0. */
const peg = (a: number, b: number): P3[][] => [cylinder(PEG_RADIUS, a, b, 12), cylinder(PEG_COLLAR_RADIUS, -0.55, 0.55, 12)]

/** Each part as convex solids, in its own frame (see toys/modu/parts.ts). */
export const SOLIDS: Readonly<Record<string, readonly (readonly P3[])[]>> = {
  square: [box(-10, 10, -5, 5, -10, 10)],
  // Length along x, the curve on top: a half-cylinder of radius 10 round x.
  round: [
    (() => {
      const pts: P3[] = []
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI
        pts.push([-15, -5 + 10 * Math.sin(a), 10 * Math.cos(a)], [15, -5 + 10 * Math.sin(a), 10 * Math.cos(a)])
      }
      return pts
    })(),
  ],
  // Flat top over x ∈ [-10, 0], the slope down to (10, -5).
  angle: [
    [
      [-10, -5, -10], [10, -5, -10], [0, 5, -10], [-10, 5, -10],
      [-10, -5, 10], [10, -5, 10], [0, 5, 10], [-10, 5, 10],
    ],
  ],
  pegLong: peg(-PEG_LONG / 2, PEG_LONG / 2),
  pegShort: peg(-PEG_SHORT / 2, PEG_SHORT / 2),
  pegConnector: peg(PEG_CONNECTOR[0], PEG_CONNECTOR[1]),
  foamWheel: [cylinder(WHEEL_RADIUS, -WHEEL_THICKNESS / 2, WHEEL_THICKNESS / 2, 16)],
  // Stem, top plate, and the fork with its twin wheels.
  swirlyWheel: [cylinder(1.3, 0, CASTER_STEM, 10), cylinder(3.6, -1.25, 0, 14), box(-2.3, 2.3, -CASTER_HEIGHT, -1, -1.2, 3.2)],
}

/** The 24 quarter-turn rotations: signed permutation matrices with determinant 1. */
export const ORIENTATIONS: readonly Mat3[] = (() => {
  const out: Mat3[] = []
  const perms = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]
  for (const p of perms) {
    for (let signs = 0; signs < 8; signs++) {
      const m = [0, 0, 0, 0, 0, 0, 0, 0, 0]
      for (let r = 0; r < 3; r++) m[r * 3 + p[r]] = signs & (1 << r) ? -1 : 1
      const det =
        m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
      if (det === 1) out.push(m as unknown as Mat3)
    }
  }
  return out
})()

/** A rotation matrix as a quaternion. */
export function matToQuat(m: Mat3): Quat {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m
  const tr = m00 + m11 + m22
  let x: number, y: number, z: number, w: number
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1)
    w = 0.25 / s
    x = (m21 - m12) * s
    y = (m02 - m20) * s
    z = (m10 - m01) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    w = (m21 - m12) / s
    x = 0.25 * s
    y = (m01 + m10) / s
    z = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    w = (m02 - m20) / s
    x = (m01 + m10) / s
    y = 0.25 * s
    z = (m12 + m21) / s
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
    w = (m10 - m01) / s
    x = (m02 + m20) / s
    y = (m12 + m21) / s
    z = 0.25 * s
  }
  return [x, y, z, w]
}

const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** Convex hull, counter-clockwise, without collinear points or points closer than 0.3 cm. */
export function hull(points: readonly P2[]): P2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: P2[]) => {
    const h: P2[] = []
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop()
      h.push(p)
    }
    h.pop()
    return h
  }
  const out = [...half(pts), ...half([...pts].reverse())]
  // Drop points too close to the one before (the physics needs them apart).
  const kept: P2[] = []
  for (const p of out) {
    const q = kept[kept.length - 1]
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3) kept.push(p)
  }
  while (kept.length > 3 && Math.hypot(kept[0][0] - kept[kept.length - 1][0], kept[0][1] - kept[kept.length - 1][1]) <= 0.3) kept.pop()
  return kept
}

/** At most n vertices: drop the ones that cut off the least area, until n are left. */
export function simplify(poly: readonly P2[], n: number): P2[] {
  const p = [...poly]
  while (p.length > n) {
    let worst = 0
    let least = Infinity
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length]
      const b = p[(i + 1) % p.length]
      const area = Math.abs(cross(a, p[i], b))
      if (area < least) {
        least = area
        worst = i
      }
    }
    p.splice(worst, 1)
  }
  return p
}

export function area(poly: readonly P2[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/** Most vertices per polygon (planck's Settings.maxPolygonVertices is set to match). */
export const MAX_VERTICES = 12

/** The part turned by m, seen from the front: convex polygons in its own frame, turned. */
export function outline(type: string, m: Mat3): P2[][] {
  const solids = SOLIDS[type]
  if (!solids) throw new Error(`Balance Tower has no outline for ${type}`)
  const polys: P2[][] = []
  for (const solid of solids) {
    const flat = solid.map(([x, y, z]): P2 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z])
    const h = simplify(hull(flat), MAX_VERTICES)
    // A solid seen end-on inside another (a peg's shaft behind its collar) adds nothing.
    if (h.length >= 3 && area(h) > 0.5) polys.push(h)
  }
  // Drop a polygon that lies inside another one.
  return polys.filter((p, i) => !polys.some((q, j) => j !== i && (area(q) > area(p) || (area(q) === area(p) && j < i)) && p.every((v) => inside(q, v))))
}

function inside(poly: readonly P2[], v: P2): boolean {
  for (let i = 0; i < poly.length; i++) if (cross(poly[i], poly[(i + 1) % poly.length], v) < -1e-6) return false
  return true
}

/** Width and height of an outline. */
export function extent(polys: readonly (readonly P2[])[]): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const p of polys)
    for (const [x, y] of p) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  return { x0, x1, y0, y1 }
}
