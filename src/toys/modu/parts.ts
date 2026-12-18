// MODU part catalogue: sizes, tray resting poses and hole layouts (pure data).
//
// Sizes come from MODU's spare-part listings (Base 50×30×10, Square 20×20×10,
// Round 30×20×10, Angle 20×20×10 cm). Hole patterns were read off the Dreamer
// booklet's isometric drawings (all on a 5 cm grid); the base's underside
// profile, peg and wheel sizes are estimates from the drawings and photos.
//
// Local frames (cm, origin at the bounding-box centre unless noted):
//   base   x = length 50, y = height 10 (flat top at +5), z = width 30.
//          Underneath: thin wings at both ends (6 cm) and a thicker middle
//          whose bottom curves, so it rocks. Flipped, it is a stepped board.
//   square x 20, y 10, z 20.
//   round  half-cylinder: x = length 30, flat face at y = -5, curved top
//          (radius 10, centre line at y = -5), z = width 20.
//   angle  footprint x 20 × z 20, height 10: flat top over x ∈ [-10, 0],
//          45° slope from (0, 5) down to (10, -5) facing +x.
//   pegs   along +y, collar at the origin.
//   foamWheel  disc around +y.
//   swirlyWheel  origin at the mount (top of the body); stem goes up into
//          a hole, the twin wheels hang below.
import type { HoleDef, PartType } from '../../engine/kit'
import { normalize, quatEuler, QUAT_ID, type Vec3 } from '../../engine/math'

// Three peg types (counted on the store's flat-lay photo of the set and in the
// booklet's drawings): long and short pegs have the collar in the middle; the
// 4 connector pegs have it off-centre, a long end for the block and a short
// stub for a foam wheel's hub (the booklet's "connector pegs").
export const PEG_LONG = 15
export const PEG_SHORT = 7
/** Connector peg: [end in the block, free end] from the collar. */
export const PEG_CONNECTOR: readonly [number, number] = [-7.5, 3.5]
export const PEG_RADIUS = 1.45
export const PEG_COLLAR_RADIUS = 2.35
export const WHEEL_RADIUS = 9
export const WHEEL_THICKNESS = 5
export const CASTER_HEIGHT = 7
export const CASTER_STEM = 2.5

/** Base underside profile: wings and a shallow rocker arc in the middle. */
export const BASE = {
  length: 50,
  width: 30,
  height: 10,
  wingThickness: 7,
  /** |x| where the thick middle starts. */
  plateauHalf: 15,
  /** Height of the plateau edge above the lowest point (arc sagitta). */
  sagitta: 1.5,
} as const

/** Radius of the base's rocker arc. */
export const BASE_ARC_RADIUS = (BASE.plateauHalf ** 2 + BASE.sagitta ** 2) / (2 * BASE.sagitta)

/** Local y of the base's underside at x (inside the plateau). */
export const baseUndersideY = (x: number): number => {
  const r = BASE_ARC_RADIUS
  return -BASE.height / 2 + (r - Math.sqrt(r * r - x * x))
}

const UP: Vec3 = [0, 1, 0]
const DOWN: Vec3 = [0, -1, 0]

const hole = (id: string, pos: Vec3, normal: Vec3, axis?: Vec3): HoleDef =>
  axis ? { id, pos, normal: normalize(normal), axis: normalize(axis) } : { id, pos, normal: normalize(normal) }

const key = (...n: number[]) => n.map((v) => String(v)).join(',')

// ── Base ────────────────────────────────────────────────────────────────────
/** The 13 holes of the thick middle (x, z), as drawn in the booklet. Holes go right through. */
export const BASE_PLATEAU_HOLES: readonly (readonly [number, number])[] = [
  [-5, -10], [5, -10],
  [-10, -5], [-5, -5], [5, -5], [10, -5],
  [0, 0],
  [-10, 5], [-5, 5], [5, 5], [10, 5],
  [-5, 10], [5, 10],
]
/** Three holes across each wing, also right through (swirly wheels below, handles or table legs). */
export const BASE_WING_HOLES: readonly (readonly [number, number])[] = [
  [-20, -10], [-20, 0], [-20, 10], [20, -10], [20, 0], [20, 10],
]

function baseHoles(): HoleDef[] {
  const top = BASE.height / 2
  const wingBottom = top - BASE.wingThickness
  const r = BASE_ARC_RADIUS
  const centreY = -BASE.height / 2 + r
  const out: HoleDef[] = []
  for (const [x, z] of [...BASE_PLATEAU_HOLES, ...BASE_WING_HOLES]) out.push(hole(`t:${key(x, z)}`, [x, top, z], UP))
  for (const [x, z] of BASE_PLATEAU_HOLES) {
    const y = baseUndersideY(x)
    out.push(hole(`b:${key(x, z)}`, [x, y, z], [x, y - centreY, 0], UP))
  }
  for (const [x, z] of BASE_WING_HOLES) out.push(hole(`b:${key(x, z)}`, [x, wingBottom, z], DOWN))
  // Long sides: one hole in each wing, two in the middle (no holes in the ends).
  const wingMid = (top + wingBottom) / 2
  for (const sz of [1, -1]) {
    const f = sz > 0 ? 'pz' : 'nz'
    const zf = (sz * BASE.width) / 2
    for (const x of [-20, 20]) out.push(hole(`${f}:${key(x)}`, [x, wingMid, zf], [0, 0, sz]))
    for (const x of [-5, 5]) out.push(hole(`${f}:${key(x)}`, [x, 0, zf], [0, 0, sz]))
  }
  return out
}

// ── Square ──────────────────────────────────────────────────────────────────
function squareHoles(): HoleDef[] {
  const out: HoleDef[] = []
  // Both 20 × 20 faces: dice five, right through.
  const five: [number, number][] = [[0, 0], [-5, -5], [-5, 5], [5, -5], [5, 5]]
  for (const [x, z] of five) {
    out.push(hole(`t:${key(x, z)}`, [x, 5, z], UP))
    out.push(hole(`b:${key(x, z)}`, [x, -5, z], DOWN))
  }
  // Each 20 × 10 side: two holes at mid height.
  for (const s of [-5, 5]) {
    out.push(hole(`px:${s}`, [10, 0, s], [1, 0, 0]))
    out.push(hole(`nx:${s}`, [-10, 0, s], [-1, 0, 0]))
    out.push(hole(`pz:${s}`, [s, 0, 10], [0, 0, 1]))
    out.push(hole(`nz:${s}`, [s, 0, -10], [0, 0, -1]))
  }
  return out
}

// ── Round ───────────────────────────────────────────────────────────────────
/** Eight vertical through-holes (x, z) in a zigzag: pairs at x = -10, 0, 10 and singles on the ridge. */
export const ROUND_THROUGH_HOLES: readonly (readonly [number, number])[] = [
  [-10, -5], [-10, 5], [-5, 0], [0, -5], [0, 5], [5, 0], [10, -5], [10, 5],
]
function roundHoles(): HoleDef[] {
  const out: HoleDef[] = []
  const yAt = (z: number) => -5 + Math.sqrt(100 - z * z)
  for (const [x, z] of ROUND_THROUGH_HOLES) {
    // Flat face opening, and where the same hole comes out on the curved top.
    out.push(hole(`f:${key(x, z)}`, [x, -5, z], DOWN))
    out.push(hole(`c:${key(x, z)}`, [x, yAt(z), z], [0, yAt(z) + 5, z], DOWN))
  }
  // Both D-shaped ends: two side by side.
  for (const z of [-5, 5]) {
    out.push(hole(`px:${z}`, [15, 0, z], [1, 0, 0]))
    out.push(hole(`nx:${z}`, [-15, 0, z], [-1, 0, 0]))
  }
  return out
}

// ── Angle ───────────────────────────────────────────────────────────────────
const SLOPE_NORMAL: Vec3 = normalize([1, 1, 0])
function angleHoles(): HoleDef[] {
  const out: HoleDef[] = []
  for (const z of [-5, 5]) {
    // Flat top, right through to the bottom.
    out.push(hole(`t:${z}`, [-5, 5, z], UP))
    out.push(hole(`b:${key(-5, z)}`, [-5, -5, z], DOWN))
    // Under the slope (the 2 × 2 pattern on the bottom face).
    out.push(hole(`b:${key(5, z)}`, [5, -5, z], DOWN))
    // Back face, drilled level through to the two oval openings on the slope.
    out.push(hole(`k:${z}`, [-10, 0, z], [-1, 0, 0]))
    out.push(hole(`o:${z}`, [5, 0, z], SLOPE_NORMAL, [-1, 0, 0]))
  }
  out.push(hole('pz', [-5, 0, 10], [0, 0, 1]))
  out.push(hole('nz', [-5, 0, -10], [0, 0, -1]))
  return out
}

const box = (sx: number, sy: number, sz: number) => ({
  min: [-sx / 2, -sy / 2, -sz / 2] as Vec3,
  max: [sx / 2, sy / 2, sz / 2] as Vec3,
})

/** Pegs and wheels lie on their side on the tray. */
const LYING = quatEuler(90, 0, 0)

export const MODU_PARTS: Readonly<Record<string, PartType>> = {
  base: {
    id: 'base',
    kind: 'block',
    name: { tr: 'Taban blok', en: 'Base block' },
    bounds: box(BASE.length, BASE.height, BASE.width),
    rest: QUAT_ID,
    holes: baseHoles(),
  },
  square: {
    id: 'square',
    kind: 'block',
    name: { tr: 'Kare blok', en: 'Square block' },
    bounds: box(20, 10, 20),
    rest: QUAT_ID,
    holes: squareHoles(),
  },
  round: {
    id: 'round',
    kind: 'block',
    name: { tr: 'Yuvarlak blok', en: 'Round block' },
    bounds: box(30, 10, 20),
    rest: QUAT_ID,
    holes: roundHoles(),
  },
  angle: {
    id: 'angle',
    kind: 'block',
    name: { tr: 'Açılı blok', en: 'Angle block' },
    bounds: box(20, 10, 20),
    rest: QUAT_ID,
    holes: angleHoles(),
  },
  pegConnector: {
    id: 'pegConnector',
    kind: 'peg',
    name: { tr: 'Bağlantı pimi', en: 'Connector peg' },
    bounds: { min: [-PEG_COLLAR_RADIUS, PEG_CONNECTOR[0], -PEG_COLLAR_RADIUS], max: [PEG_COLLAR_RADIUS, PEG_CONNECTOR[1], PEG_COLLAR_RADIUS] },
    rest: LYING,
    holes: [],
    span: PEG_CONNECTOR,
  },
  pegLong: {
    id: 'pegLong',
    kind: 'peg',
    name: { tr: 'Uzun pim', en: 'Long peg' },
    bounds: box(PEG_COLLAR_RADIUS * 2, PEG_LONG, PEG_COLLAR_RADIUS * 2),
    rest: LYING,
    holes: [],
    span: [-PEG_LONG / 2, PEG_LONG / 2],
  },
  pegShort: {
    id: 'pegShort',
    kind: 'peg',
    name: { tr: 'Kısa pim', en: 'Short peg' },
    bounds: box(PEG_COLLAR_RADIUS * 2, PEG_SHORT, PEG_COLLAR_RADIUS * 2),
    rest: LYING,
    holes: [],
    span: [-PEG_SHORT / 2, PEG_SHORT / 2],
  },
  foamWheel: {
    id: 'foamWheel',
    kind: 'wheel',
    name: { tr: 'Köpük teker', en: 'Foam wheel' },
    bounds: box(WHEEL_RADIUS * 2, WHEEL_THICKNESS + 0.6, WHEEL_RADIUS * 2),
    rest: QUAT_ID,
    holes: [],
  },
  swirlyWheel: {
    id: 'swirlyWheel',
    kind: 'caster',
    name: { tr: 'Döner teker', en: 'Swirly wheel' },
    bounds: { min: [-3.6, -CASTER_HEIGHT, -3.6], max: [3.6, CASTER_STEM, 3.6] },
    rest: QUAT_ID,
    holes: [],
  },
}

/** Dreamer set contents (official: 7 blocks, 18 pegs, 4 swirly + 4 foam wheels). */
export const DREAMER_INVENTORY: Readonly<Record<string, number>> = {
  base: 1,
  square: 2,
  round: 2,
  angle: 2,
  // 18 pegs: 8 long, 4 connector, 6 short (see PEG_CONNECTOR).
  pegLong: 8,
  pegConnector: 4,
  pegShort: 6,
  foamWheel: 4,
  swirlyWheel: 4,
}

export const DREAMER_PEGS_TOTAL = 18
