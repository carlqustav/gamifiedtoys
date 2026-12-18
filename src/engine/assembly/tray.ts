// Automatic parts-tray layout: every part of a build lies on a mat in front of
// the build area (towards the camera, +Z) in its resting pose. Pure.
import type { PartType, Placement, Pose } from '../kit'
import { boxCenter, transformBox, unionBox, type Box3, type Vec3 } from '../math'

export interface TrayLayout {
  readonly slots: ReadonlyMap<string, Pose>
  /** Mat rectangle on the floor (y = top of the mat). */
  readonly mat: Box3
  /** Union of all final part bounds. */
  readonly buildBounds: Box3
}

export const MAT_TOP = 0.4
const GAP = 3
const ROW_GAP = 5
const MAT_PAD = 6
const FRONT_GAP = 16

const KIND_ORDER: Record<string, number> = { block: 0, wheel: 1, caster: 2, peg: 3 }

export function partWorldBounds(p: Placement, t: PartType): Box3 {
  return transformBox(t.bounds, p.pose.pos, p.pose.quat)
}

export function buildBounds(parts: readonly Placement[], types: Readonly<Record<string, PartType>>): Box3 {
  let b: Box3 | null = null
  for (const p of parts) b = unionBox(b, partWorldBounds(p, types[p.type]))
  return b ?? { min: [0, 0, 0], max: [0, 0, 0] }
}

const volume = (b: Box3) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2])

export function layoutTray(parts: readonly Placement[], types: Readonly<Record<string, PartType>>): TrayLayout {
  const bounds = buildBounds(parts, types)
  const center = boxCenter(bounds)

  // Blocks (biggest first), wheels, casters, pegs (longest first); then in build order.
  const sorted = [...parts].sort((a, b) => {
    const ta = types[a.type]
    const tb = types[b.type]
    const k = KIND_ORDER[ta.kind] - KIND_ORDER[tb.kind]
    if (k) return k
    const v = volume(tb.bounds) - volume(ta.bounds)
    if (Math.abs(v) > 1e-6) return v
    if (ta.id !== tb.id) return ta.id < tb.id ? -1 : 1
    return a.step - b.step || a.order - b.order
  })

  // Group into rows: blocks, then wheels + casters, then pegs.
  const rowKind = (k: string) => (k === 'block' ? 0 : k === 'peg' ? 2 : 1)
  const maxWidth = Math.max(bounds.max[0] - bounds.min[0], 70)

  interface Item {
    part: Placement
    rest: Box3
    w: number
    d: number
  }
  const rows: Item[][] = []
  let row: Item[] = []
  let rowW = 0
  let lastKind = -1
  for (const part of sorted) {
    const type = types[part.type]
    const rest = transformBox(type.bounds, [0, 0, 0], type.rest)
    const w = rest.max[0] - rest.min[0]
    const d = rest.max[2] - rest.min[2]
    const kind = rowKind(type.kind)
    const gap = type.kind === 'peg' ? 1.5 : GAP
    if (row.length && (kind !== lastKind || rowW + gap + w > maxWidth)) {
      rows.push(row)
      row = []
      rowW = 0
    }
    rowW += (row.length ? gap : 0) + w
    row.push({ part, rest, w, d })
    lastKind = kind
  }
  if (row.length) rows.push(row)

  const slots = new Map<string, Pose>()
  let mat: Box3 | null = null
  let z = bounds.max[2] + FRONT_GAP
  for (const r of rows) {
    const gap = types[r[0].part.type].kind === 'peg' ? 1.5 : GAP
    const width = r.reduce((s, it) => s + it.w, 0) + gap * (r.length - 1)
    const depth = Math.max(...r.map((it) => it.d))
    let x = center[0] - width / 2
    for (const it of r) {
      const cx = x + it.w / 2
      const cz = z + depth / 2
      const pos: Vec3 = [
        cx - (it.rest.min[0] + it.rest.max[0]) / 2,
        MAT_TOP - it.rest.min[1],
        cz - (it.rest.min[2] + it.rest.max[2]) / 2,
      ]
      slots.set(it.part.id, { pos, quat: types[it.part.type].rest })
      mat = unionBox(mat, {
        min: [x, 0, z],
        max: [x + it.w, MAT_TOP, z + it.d],
      })
      x += it.w + gap
    }
    z += depth + ROW_GAP
  }

  const m = mat ?? { min: [0, 0, 0], max: [0, MAT_TOP, 0] }
  return {
    slots,
    mat: { min: [m.min[0] - MAT_PAD, 0, m.min[2] - MAT_PAD], max: [m.max[0] + MAT_PAD, MAT_TOP, m.max[2] + MAT_PAD] },
    buildBounds: bounds,
  }
}
