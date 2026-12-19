// A randomised living room laid out as a figure-8 race track. Pure 2D maths,
// no three.js: x to the right, y "up" on the top-down screen (world -z),
// angles counter-clockwise. Units are cm, like the rest of the engine.
//
// The centreline is a self-crossing polygon (one lobe each side of the
// crossing) with every corner rounded off: straights and proper bends, and a
// straight through the middle where the two lanes cross. The drivable
// corridor is ±HALF_WIDTH around it. Cushions, book stacks and toy blocks
// line both edges, except where they would stand in the other lane at the
// crossing. The room is sized to the track, and its furniture fills the
// space around and inside the lobes wherever it clears the corridor. Same
// seed, same room.

export type V2 = readonly [number, number]

/** Corridor half-width: the car crashes when a corner of it gets further out. */
export const HALF_WIDTH = 80
/** Depth of the band of cushions and toys along each edge. */
export const EDGE_BAND = 30
/** Centreline sample spacing, cm. */
const SPACING = 8
/** Wall thickness (see room.ts). */
export const WALL = 12
/** Straight kept on each side of the crossing, cm. */
const CROSS_STRAIGHT = 120

export type PropKind =
  | 'sofa'
  | 'armchair'
  | 'tv'
  | 'shelf'
  | 'plant'
  | 'lamp'
  | 'coffeeTable'
  | 'rug'
  | 'pouf'
  | 'toyBox'
  | 'ball'

export type EdgeKind = 'cushion' | 'books' | 'block'

/** A piece of furniture: footprint w (along its local x) × d, centred at (x, y), turned by rot. */
export interface Prop {
  readonly kind: PropKind
  readonly x: number
  readonly y: number
  readonly rot: number
  readonly w: number
  readonly d: number
  /** Colour pick, 0..1. */
  readonly tint: number
}

/** A small item lining the corridor; w runs along the track. */
export interface EdgeItem {
  readonly kind: EdgeKind
  readonly x: number
  readonly y: number
  readonly rot: number
  readonly w: number
  readonly d: number
  readonly h: number
  readonly tint: number
}

/** A sheet of paper on the floor with an arrow drawn on it, pointing along the race. */
export interface FloorArrow {
  /** Which way the drawn arrow goes: on along the track, or into the bend ahead. */
  readonly kind: 'straight' | 'left' | 'right'
  readonly x: number
  readonly y: number
  /** The arrow points along rot (w runs along it). */
  readonly rot: number
  readonly w: number
  readonly d: number
  /** Paper and crayon colour picks, 0..1. */
  readonly tint: number
}

/** Where the figure 8 crosses itself. Within r of it the two lanes share the floor. */
export interface Crossing {
  readonly x: number
  readonly y: number
  readonly r: number
  /** Angle between the two lanes, radians. */
  readonly angle: number
}

export interface Track {
  readonly seed: number
  /** Inside of the walls is ±w/2 × ±d/2 around the origin. */
  readonly room: { readonly w: number; readonly d: number }
  readonly halfWidth: number
  /** Closed centreline in race order; points[0] is on the start line. */
  readonly points: readonly V2[]
  /** Arc length at each point (cum[0] = 0). */
  readonly cum: readonly number[]
  readonly length: number
  readonly crossing: Crossing
  readonly arrows: readonly FloorArrow[]
  readonly props: readonly Prop[]
  readonly edges: readonly EdgeItem[]
}

/** Where a point is relative to the track. */
export interface TrackPos {
  /** Arc length of the closest centreline point. */
  readonly s: number
  /** Signed distance from the centreline, positive to the left of the race direction. */
  readonly d: number
  /** Unit tangent (race direction) and left normal there. */
  readonly t: V2
  readonly n: V2
}

/** Small, fast, seedable PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAU = Math.PI * 2

/** Closest point on `count` centreline segments starting at segment `from`. */
function closest(track: Track, x: number, y: number, from: number, count: number): TrackPos {
  const P = track.points
  const n = P.length
  let best = Infinity
  let bi = 0
  let bu = 0
  for (let k = 0; k < count; k++) {
    const i = (((from + k) % n) + n) % n
    const a = P[i]
    const b = P[(i + 1) % n]
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const len2 = ex * ex + ey * ey
    let u = ((x - a[0]) * ex + (y - a[1]) * ey) / len2
    u = u < 0 ? 0 : u > 1 ? 1 : u
    const px = a[0] + ex * u - x
    const py = a[1] + ey * u - y
    const d2 = px * px + py * py
    if (d2 < best) {
      best = d2
      bi = i
      bu = u
    }
  }
  const a = P[bi]
  const b = P[(bi + 1) % n]
  const segLen = Math.hypot(b[0] - a[0], b[1] - a[1])
  const t: V2 = [(b[0] - a[0]) / segLen, (b[1] - a[1]) / segLen]
  const nrm: V2 = [-t[1], t[0]]
  const cx = a[0] + (b[0] - a[0]) * bu
  const cy = a[1] + (b[1] - a[1]) * bu
  const d = (x - cx) * nrm[0] + (y - cy) * nrm[1]
  return { s: track.cum[bi] + segLen * bu, d, t, n: nrm }
}

/**
 * Closest point on the whole centreline. At the crossing that can be either
 * lane, which is right for keeping the car on the floor (the corridor is
 * the union of both) but not for following the race: see locateNear.
 */
export function locate(track: Track, x: number, y: number): TrackPos {
  return closest(track, x, y, 0, track.points.length)
}

/** Index of the segment holding arc length s (wraps). */
function indexAt(track: Track, s: number): number {
  const L = track.length
  s = ((s % L) + L) % L
  const C = track.cum
  let lo = 0
  let hi = C.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (C[mid] <= s) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * Closest point on the stretch of centreline within `reach` of arc length s:
 * follows one lane through the crossing instead of jumping to the other.
 */
export function locateNear(track: Track, x: number, y: number, s: number, reach = 160): TrackPos {
  const n = track.points.length
  const k = Math.min(n, Math.ceil(reach / (track.length / n)) + 1)
  return closest(track, x, y, indexAt(track, s) - k, 2 * k + 1)
}

/** Point and tangent at arc length s (wraps). */
export function pointAt(track: Track, s: number): { p: V2; t: V2 } {
  const L = track.length
  s = ((s % L) + L) % L
  const lo = indexAt(track, s)
  const a = track.points[lo]
  const b = track.points[(lo + 1) % track.points.length]
  const segLen = Math.hypot(b[0] - a[0], b[1] - a[1])
  const u = (s - track.cum[lo]) / segLen
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t: [(b[0] - a[0]) / segLen, (b[1] - a[1]) / segLen] }
}

/** Distance from (x, y) to the centreline. */
export function clearance(points: readonly V2[], x: number, y: number): number {
  let best = Infinity
  const n = points.length
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    let u = ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)
    u = u < 0 ? 0 : u > 1 ? 1 : u
    const d = Math.hypot(a[0] + ex * u - x, a[1] + ey * u - y)
    if (d < best) best = d
  }
  return best
}

function cumulative(points: readonly V2[]): { cum: number[]; length: number } {
  const cum = [0]
  let L = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    L += Math.hypot(b[0] - a[0], b[1] - a[1])
    if (i + 1 < points.length) cum.push(L)
  }
  return { cum, length: L }
}

/** Radius of the circle through three points (Infinity when straight). */
function circumradius(a: V2, b: V2, c: V2): number {
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1])
  const bc = Math.hypot(c[0] - b[0], c[1] - b[1])
  const ca = Math.hypot(a[0] - c[0], a[1] - c[1])
  const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  return cross < 1e-9 ? Infinity : (ab * bc * ca) / (2 * cross)
}

/** Tightest bend of a closed polyline, measured over ±3 samples. */
export function minRadius(points: readonly V2[]): number {
  const n = points.length
  let r = Infinity
  for (let i = 0; i < n; i++) r = Math.min(r, circumradius(points[(i - 3 + n) % n], points[i], points[(i + 3) % n]))
  return r
}

/** Stretches closer than this along the loop belong to the same bend (see minGap). */
const GAP_ALONG = Math.PI * (HALF_WIDTH + EDGE_BAND) + 60
/** Tightest bend of the centreline, cm. */
export const MIN_BEND = HALF_WIDTH + EDGE_BAND + 18

/**
 * Smallest distance between two parts of the track that are far apart along
 * it, leaving out pairs that are both at the crossing, where the lanes meet
 * on purpose. Below twice the corridor-plus-band, the edges of two stretches
 * would touch.
 */
export function minGap(points: readonly V2[], cum: readonly number[], length: number, crossing?: Crossing): number {
  const n = points.length
  const near = (p: V2) => !!crossing && Math.hypot(p[0] - crossing.x, p[1] - crossing.y) < crossing.r
  let g = Infinity
  for (let i = 0; i < n; i++) {
    const ni = near(points[i])
    for (let j = i + 1; j < n; j++) {
      const along = Math.min(cum[j] - cum[i], length - (cum[j] - cum[i]))
      if (along < GAP_ALONG) continue
      if (ni && near(points[j])) continue
      g = Math.min(g, Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]))
    }
  }
  return g
}

/**
 * Rounds every corner of a closed polygon (which may cross itself) with an
 * arc of at least MIN_BEND, and samples the result evenly. A corner's arc
 * may use at most maxTan[i] of its two edges. Null when the bends don't fit.
 */
function fillet(verts: readonly V2[], maxTan: readonly number[], r: () => number): V2[] | null {
  const n = verts.length
  const dirs: V2[] = verts.map((p, i) => {
    const q = verts[(i + 1) % n]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
  })
  const edges = verts.map((p, i) => Math.hypot(verts[(i + 1) % n][0] - p[0], verts[(i + 1) % n][1] - p[1]))
  // Corner i joins edge i-1 to edge i.
  const turns = verts.map((_, i) => {
    const d0 = dirs[(i - 1 + n) % n]
    const d1 = dirs[i]
    return Math.atan2(d0[0] * d1[1] - d0[1] * d1[0], d0[0] * d1[0] + d0[1] * d1[1])
  })
  if (turns.some((t) => Math.abs(t) > 2.2)) return null
  const tanHalf = turns.map((t) => Math.tan(Math.abs(t) / 2))
  const radii = turns.map((_, i) => Math.min(MIN_BEND + r() * 60, maxTan[i] / tanHalf[i]))
  if (radii.some((x) => x < MIN_BEND)) return null
  // Shrink bends whose arcs don't fit on a shared edge, down to MIN_BEND.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const used = radii[i] * tanHalf[i] + radii[j] * tanHalf[j]
      const room = edges[i] - 20
      if (used > room) {
        const f = room / used
        radii[i] = Math.max(MIN_BEND, radii[i] * f)
        radii[j] = Math.max(MIN_BEND, radii[j] * f)
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    if (radii[i] * tanHalf[i] + radii[j] * tanHalf[j] > edges[i] - 20) return null
  }
  type Corner = { a: V2; b: V2; c: V2; radius: number; turn: number }
  const corners: Corner[] = verts.map((p, i) => {
    const d0 = dirs[(i - 1 + n) % n]
    const d1 = dirs[i]
    const radius = radii[i]
    const t = radius * tanHalf[i]
    const a: V2 = [p[0] - d0[0] * t, p[1] - d0[1] * t]
    const b: V2 = [p[0] + d1[0] * t, p[1] + d1[1] * t]
    // Centre: to the left of the incoming direction on a left turn.
    const s = Math.sign(turns[i]) || 1
    const c: V2 = [a[0] - d0[1] * radius * s, a[1] + d0[0] * radius * s]
    return { a, b, c, radius, turn: turns[i] }
  })
  // Densely sample arc, straight, arc, ...
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const k = corners[i]
    const start = Math.atan2(k.a[1] - k.c[1], k.a[0] - k.c[0])
    const m = Math.max(2, Math.ceil((Math.abs(k.turn) * k.radius) / 3))
    for (let j = 0; j < m; j++) {
      const ang = start + (k.turn * j) / m
      pts.push([k.c[0] + k.radius * Math.cos(ang), k.c[1] + k.radius * Math.sin(ang)])
    }
    const next = corners[(i + 1) % n]
    const len = Math.hypot(next.a[0] - k.b[0], next.a[1] - k.b[1])
    const ms = Math.max(1, Math.ceil(len / 3))
    for (let j = 0; j < ms; j++) pts.push([k.b[0] + ((next.a[0] - k.b[0]) * j) / ms, k.b[1] + ((next.a[1] - k.b[1]) * j) / ms])
  }
  // Even out the spacing: resample by arc length.
  const { cum, length } = cumulative(pts)
  const samples = Math.round(length / SPACING)
  const out: [number, number][] = []
  let j = 0
  for (let i = 0; i < samples; i++) {
    const s = (i / samples) * length
    while (j + 1 < cum.length && cum[j + 1] <= s) j++
    const p = pts[j]
    const q = pts[(j + 1) % pts.length]
    const seg = (j + 1 < cum.length ? cum[j + 1] : length) - cum[j]
    const u = (s - cum[j]) / seg
    out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u])
  }
  return out
}

/**
 * The corners of a figure 8 crossing at the origin: a lobe to the right
 * (driven clockwise) and one to the left (anticlockwise), joined by two
 * straights that cross at `angle`. Each lobe has an entry corner on the way
 * in, one or two far corners, and an exit corner on the way out.
 */
function figureEight(r: () => number): { verts: V2[]; maxTan: number[]; angle: number; lobes: V2[] } {
  const angle = ((74 + r() * 24) * Math.PI) / 180
  const h = angle / 2
  const verts: V2[] = []
  const maxTan: number[] = []
  const lobes: V2[] = []
  for (const side of [1, -1]) {
    const hy = 165 + r() * 55
    const yIn = hy * (0.92 + r() * 0.12)
    const yOut = hy * (0.92 + r() * 0.12)
    const entry: V2 = [(side * yIn) / Math.tan(h), yIn]
    const exit: V2 = [(side * yOut) / Math.tan(h), -yOut]
    const near = Math.max(Math.abs(entry[0]), Math.abs(exit[0]))
    const far = near + 150 + r() * 110
    const mids: V2[] =
      r() < 0.5
        ? [[side * far, (r() - 0.5) * 70]]
        : [
            [side * far * (0.93 + r() * 0.07), hy * (0.4 + r() * 0.35)],
            [side * far * (0.93 + r() * 0.07), -hy * (0.4 + r() * 0.35)],
          ]
    verts.push(entry, ...mids, exit)
    // The crossing straight must reach CROSS_STRAIGHT out from the middle.
    maxTan.push(Math.hypot(entry[0], entry[1]) - CROSS_STRAIGHT, ...mids.map(() => Infinity), Math.hypot(exit[0], exit[1]) - CROSS_STRAIGHT)
    lobes.push([(side * (near + far)) / 2, 0])
  }
  return { verts, maxTan, angle, lobes }
}

interface Box {
  x: number
  y: number
  rot: number
  w: number
  d: number
}

function corners(b: Box): V2[] {
  const c = Math.cos(b.rot)
  const s = Math.sin(b.rot)
  const hw = b.w / 2
  const hd = b.d / 2
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c] as V2)
}

/** Separating-axis overlap test for two turned rectangles, with a margin. */
export function boxesOverlap(a: Box, b: Box, margin = 0): boolean {
  const ga = { ...a, w: a.w + margin, d: a.d + margin }
  const ca = corners(ga)
  const cb = corners(b)
  for (const rot of [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2]) {
    const ax = Math.cos(rot)
    const ay = Math.sin(rot)
    let minA = Infinity
    let maxA = -Infinity
    let minB = Infinity
    let maxB = -Infinity
    for (const p of ca) {
      const v = p[0] * ax + p[1] * ay
      minA = Math.min(minA, v)
      maxA = Math.max(maxA, v)
    }
    for (const p of cb) {
      const v = p[0] * ax + p[1] * ay
      minB = Math.min(minB, v)
      maxB = Math.max(maxB, v)
    }
    if (maxA < minB || maxB < minA) return false
  }
  return true
}

/** Sample points over a footprint: corners, edge midpoints and the centre. */
function footprint(b: Box): V2[] {
  const out: V2[] = []
  const c = Math.cos(b.rot)
  const s = Math.sin(b.rot)
  for (const u of [-0.5, -0.25, 0, 0.25, 0.5])
    for (const v of [-0.5, 0, 0.5]) out.push([b.x + u * b.w * c - v * b.d * s, b.y + u * b.w * s + v * b.d * c])
  return out
}

const KEEP_OUT = HALF_WIDTH + EDGE_BAND + 6

function furnish(points: readonly V2[], room: { w: number; d: number }, lobes: readonly V2[], crossing: Crossing, r: () => number): Prop[] {
  const props: Prop[] = []
  const hx = room.w / 2 - WALL
  const hy = room.d / 2 - WALL
  const fits = (b: Box, keepOut = KEEP_OUT): boolean => {
    for (const p of corners(b)) if (Math.abs(p[0]) > hx || Math.abs(p[1]) > hy) return false
    for (const p of footprint(b)) if (clearance(points, p[0], p[1]) < keepOut) return false
    for (const o of props) if (o.kind !== 'rug' && boxesOverlap(b, o, 8)) return false
    return true
  }
  const put = (kind: PropKind, b: Box): boolean => {
    if (!fits(b, kind === 'rug' ? HALF_WIDTH + EDGE_BAND - 4 : KEEP_OUT)) return false
    props.push({ kind, ...b, tint: r() })
    return true
  }

  // Against the walls. A wall's piece faces into the room: its local +y
  // (front) points away from the wall.
  type Wall = { cx: number; cy: number; ax: number; ay: number; len: number; rot: number }
  const walls: Wall[] = [
    { cx: 0, cy: hy, ax: 1, ay: 0, len: room.w, rot: Math.PI },
    { cx: 0, cy: -hy, ax: 1, ay: 0, len: room.w, rot: 0 },
    { cx: -hx, cy: 0, ax: 0, ay: 1, len: room.d, rot: -Math.PI / 2 },
    { cx: hx, cy: 0, ax: 0, ay: 1, len: room.d, rot: Math.PI / 2 },
  ]
  const againstWall = (kind: PropKind, w: number, d: number, tries = 20) => {
    for (let k = 0; k < tries; k++) {
      const wall = walls[Math.floor(r() * walls.length)]
      const t = (r() - 0.5) * (wall.len - w - 2 * WALL - 20)
      // Inward normal of the wall.
      const nx = -Math.sign(wall.cx)
      const ny = -Math.sign(wall.cy)
      const off = d / 2 + 2
      const b = { x: wall.cx + wall.ax * t + nx * off, y: wall.cy + wall.ay * t + ny * off, rot: wall.rot, w, d }
      if (put(kind, b)) return true
    }
    return false
  }
  const inCorner = (kind: PropKind, w: number, d: number, diagonal: boolean) => {
    const order = [0, 1, 2, 3].sort(() => r() - 0.5)
    for (const i of order) {
      const sx = i & 1 ? 1 : -1
      const sy = i & 2 ? 1 : -1
      const inset = (diagonal ? Math.hypot(w, d) / 2 : Math.max(w, d) / 2) + 4
      // Facing the room centre.
      const rot = diagonal ? Math.atan2(-sy, -sx) - Math.PI / 2 : 0
      if (put(kind, { x: sx * (hx - inset), y: sy * (hy - inset), rot, w, d })) return true
    }
    return false
  }

  againstWall('sofa', 200 + r() * 30, 88)
  againstWall('tv', 150 + r() * 30, 42)
  if (r() < 0.8) againstWall('shelf', 100 + r() * 30, 34)
  inCorner('armchair', 84, 84, true)
  if (r() < 0.6) inCorner('armchair', 84, 84, true)
  inCorner('plant', 46, 46, false)
  inCorner('plant', 40, 40, false)
  if (r() < 0.7) inCorner('lamp', 36, 36, false)

  // Above and below the crossing there is floor between the arms of the 8:
  // the rug and the coffee table go there when they fit.
  const tableSpots: V2[] = []
  {
    // Across the 8's axis from the crossing, far enough that the arms clear.
    const ax = lobes[0][0] - lobes[1][0]
    const ay = lobes[0][1] - lobes[1][1]
    const al = Math.hypot(ax, ay)
    const dist = (KEEP_OUT + 60) / Math.cos(crossing.angle / 2) + 10
    for (const sgn of [1, -1]) tableSpots.push([crossing.x - (ay / al) * sgn * dist, crossing.y + (ax / al) * sgn * dist])
  }
  const spots = [...tableSpots, ...lobes].sort(() => r() - 0.5)
  let rugAt: V2 | null = null
  for (const s of spots) {
    for (let scale = 1; scale > 0.4 && !rugAt; scale -= 0.08) {
      if (put('rug', { x: s[0], y: s[1], rot: r() * 0.3 - 0.15, w: 260 * scale, d: 170 * scale })) rugAt = s
    }
    if (rugAt) break
  }
  const tableFirst = rugAt ? [rugAt, ...spots] : spots
  let table = false
  for (const s of tableFirst) {
    for (let scale = 1; scale > 0.6 && !table; scale -= 0.1) table = put('coffeeTable', { x: s[0], y: s[1], rot: r() * 0.3 - 0.15, w: 110 * scale, d: 58 * scale })
    if (table) break
  }
  // A toy in the middle of each lobe.
  for (const l of lobes) {
    if (!put('pouf', { x: l[0], y: l[1], rot: r() * TAU, w: 50, d: 50 })) put('ball', { x: l[0], y: l[1], rot: 0, w: 24, d: 24 })
  }
  const scatter = (kind: PropKind, w: number, d: number, tries = 40) => {
    for (let k = 0; k < tries; k++) {
      const b = { x: (r() - 0.5) * 2 * hx, y: (r() - 0.5) * 2 * hy, rot: r() * TAU, w, d }
      if (put(kind, b)) return true
    }
    return false
  }
  if (!table) scatter('coffeeTable', 100, 54)
  scatter('toyBox', 60, 40)
  scatter('pouf', 50, 50)
  scatter('ball', 24, 24)
  if (r() < 0.6) scatter('ball', 20, 20)
  return props
}

/** One side of the corridor, offset outwards by `off`. */
function offsetLine(points: readonly V2[], side: 1 | -1, off: number): { p: V2; a: number; i: number }[] {
  const n = points.length
  return points.map((p, i) => {
    const a = points[(i - 1 + n) % n]
    const b = points[(i + 1) % n]
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const l = Math.hypot(tx, ty)
    return { p: [p[0] - (ty / l) * side * off, p[1] + (tx / l) * side * off] as V2, a: Math.atan2(ty, tx), i }
  })
}

/** Whether something of radius `size` at (x, y), beside arc length s, would stand in the other lane. */
function inOtherLane(points: readonly V2[], cum: readonly number[], length: number, x: number, y: number, s: number, size: number): boolean {
  for (let j = 0; j < points.length; j++) {
    const along = Math.abs(cum[j] - s)
    if (Math.min(along, length - along) < GAP_ALONG) continue
    if (Math.hypot(points[j][0] - x, points[j][1] - y) < HALF_WIDTH + size + 6) return true
  }
  return false
}

function lineEdges(points: readonly V2[], cum: readonly number[], length: number, r: () => number): EdgeItem[] {
  const items: EdgeItem[] = []
  // Leave out anything standing in the other lane, where the 8 crosses.
  // Each side gets its own look: cushions on one, books and blocks on the other.
  const softSide = r() < 0.5 ? 1 : -1
  for (const side of [1, -1] as const) {
    const soft = side === softSide
    const line = offsetLine(points, side, HALF_WIDTH + EDGE_BAND / 2 + 1)
    const c = cumulative(line.map((x) => x.p))
    let s = r() * 20
    let j = 0
    while (s < c.length - 18) {
      while (j + 1 < c.cum.length && c.cum[j + 1] <= s) j++
      const q = line[j]
      const kind: EdgeKind = soft ? 'cushion' : r() < 0.55 ? 'books' : 'block'
      const w = kind === 'cushion' ? 36 + r() * 10 : kind === 'books' ? 24 + r() * 8 : 14 + r() * 4
      const d = kind === 'cushion' ? 26 + r() * 4 : kind === 'books' ? 18 + r() * 6 : 14 + r() * 4
      const h = kind === 'cushion' ? 13 + r() * 5 : kind === 'books' ? 8 + Math.floor(r() * 4) * 3 : 12 + r() * 4
      const wob = (r() - 0.5) * 0.2
      const tint = r()
      if (!inOtherLane(points, cum, length, q.p[0], q.p[1], cum[q.i], Math.hypot(w, d) / 2)) items.push({ kind, x: q.p[0], y: q.p[1], rot: q.a + wob, w, d, h, tint })
      s += w + (kind === 'cushion' ? 1 + r() * 4 : 3 + r() * 6)
    }
  }
  return items
}

const PAPER_W = 42
const PAPER_D = 30

/**
 * Kids' arrow drawings on the floor, every metre and a bit: a turning arrow when
 * a bend is coming, a straight one otherwise. None in the shared floor at
 * the crossing, where they would point across the other lane.
 */
function floorArrows(track: Omit<Track, 'arrows' | 'props' | 'edges'>, r: () => number): FloorArrow[] {
  const out: FloorArrow[] = []
  const L = track.length
  const heading = (s: number) => {
    const { t } = pointAt(track as Track, s)
    return Math.atan2(t[1], t[0])
  }
  let s = 150 + r() * 60
  while (s < L - 120) {
    const { p, t } = pointAt(track as Track, s)
    let turn = heading(s + 230) - heading(s)
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    const kind = turn > 0.6 ? 'left' : turn < -0.6 ? 'right' : 'straight'
    const side = (r() - 0.5) * 40
    const x = p[0] - t[1] * side
    const y = p[1] + t[0] * side
    // Where it can't lie (the crossing, the other lane), try a little further on.
    if (Math.hypot(x - track.crossing.x, y - track.crossing.y) < HALF_WIDTH + PAPER_W || inOtherLane(track.points, track.cum, L, x, y, s, Math.hypot(PAPER_W, PAPER_D) / 2)) {
      s += 50
      continue
    }
    s += 125 + r() * 35
    out.push({ kind, x, y, rot: Math.atan2(t[1], t[0]) + (r() - 0.5) * 0.3, w: PAPER_W, d: PAPER_D, tint: r() })
  }
  return out
}

/** A playable room for `seed`. Deterministic; retries internally until the track is valid. */
export function generateTrack(seed: number): Track {
  for (let attempt = 0; attempt < 400; attempt++) {
    const r = rng((seed >>> 0) + attempt * 0x9e3779b1)
    const eight = figureEight(r)
    const line = fillet(eight.verts, eight.maxTan, r)
    if (!line) continue
    // Stand it upright, one lobe above the other, so it reads as an 8 (not
    // an ∞) and fits a phone held upright; then turn it a little, mirror it
    // at random, and run it either way round.
    const rot = Math.PI / 2 + (r() - 0.5) * 0.35
    const flip = r() < 0.5 ? -1 : 1
    const cos = Math.cos(rot)
    const sin = Math.sin(rot)
    const place = (p: V2): V2 => [p[0] * cos - p[1] * flip * sin, p[0] * sin + p[1] * flip * cos]
    let pts = line.map(place)
    let lobes = eight.lobes.map(place)
    if (r() < 0.5) pts.reverse()

    // The room: the track's bounds plus corridor, band and wall, plus some
    // free floor for furniture; the track sits off-centre within it.
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const p of pts) {
      minX = Math.min(minX, p[0])
      maxX = Math.max(maxX, p[0])
      minY = Math.min(minY, p[1])
      maxY = Math.max(maxY, p[1])
    }
    const edge = HALF_WIDTH + EDGE_BAND + WALL + 14
    const slack = () => 60 + r() * 90
    const [left, right, bottom, top] = [slack(), slack(), slack(), slack()]
    const w = Math.round((maxX - minX + 2 * edge + left + right) / 10) * 10
    const d = Math.round((maxY - minY + 2 * edge + bottom + top) / 10) * 10
    const ox = -w / 2 + edge + left - minX
    const oy = -d / 2 + edge + bottom - minY
    pts = pts.map((p) => [p[0] + ox, p[1] + oy] as V2)
    lobes = lobes.map((p) => [p[0] + ox, p[1] + oy] as V2)
    const angle = eight.angle
    const crossing: Crossing = { x: ox, y: oy, r: (2 * (HALF_WIDTH + EDGE_BAND)) / Math.sin(angle) + 20, angle }

    if (minRadius(pts) < MIN_BEND - 6) continue
    let c = cumulative(pts)
    if (minGap(pts, c.cum, c.length, crossing) < 2 * (HALF_WIDTH + EDGE_BAND) + 20) continue

    // Start on the straightest stretch away from the crossing.
    let bestI = -1
    let bestR = 0
    const n = pts.length
    for (let i = 0; i < n; i += 2) {
      if (Math.hypot(pts[i][0] - crossing.x, pts[i][1] - crossing.y) < crossing.r + 60) continue
      let rr = Infinity
      for (let k = -8; k <= 8; k += 4) rr = Math.min(rr, circumradius(pts[(i + k - 5 + n) % n], pts[(i + k + n) % n], pts[(i + k + 5 + n) % n]))
      if (rr > bestR) {
        bestR = rr
        bestI = i
      }
    }
    if (bestI < 0) continue
    pts = [...pts.slice(bestI), ...pts.slice(0, bestI)]
    c = cumulative(pts)

    const room = { w, d }
    const base = { seed, room, halfWidth: HALF_WIDTH, points: pts, cum: c.cum, length: c.length, crossing }
    return {
      ...base,
      props: furnish(pts, room, lobes, crossing, r),
      edges: lineEdges(pts, c.cum, c.length, r),
      arrows: floorArrows(base, r),
    }
  }
  throw new Error(`no valid track for seed ${seed}`)
}
