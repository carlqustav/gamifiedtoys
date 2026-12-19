// Which hole every peg, caster and wheel sits in. Drives the orange hole
// highlights, the guide lines, and the build validator. Pure.
import type { HoleDef, PartType, Placement } from '../kit'
import { add, dist, dot, len, rotate, scale, sub, type Vec3 } from '../math'

export interface WorldHole {
  readonly block: string
  readonly hole: string
  readonly pos: Vec3
  /** Drilling direction into the block, world. */
  readonly axis: Vec3
  readonly normal: Vec3
}

export interface Seat {
  /** Peg or caster. */
  readonly part: string
  readonly block: string
  readonly hole: string
  /** The step at which this connection is made (the later of the two parts). */
  readonly step: number
}

export interface Mount {
  readonly wheel: string
  readonly peg: string
}

export interface Connections {
  readonly seats: readonly Seat[]
  readonly mounts: readonly Mount[]
  readonly holes: readonly WorldHole[]
  /** Parts that are not connected to anything (validator input). */
  readonly loose: readonly string[]
}

const SEAT_TOLERANCE = 0.6 // cm
const AXIS_COS = Math.cos((5 * Math.PI) / 180)
/** A peg's free end holds a block across at most this gap between the two openings… */
const BRIDGE_GAP = 3 // cm
/** …and with at least this much of it inside the hole. */
const BRIDGE_GRIP = 3 // cm

export const holeAxis = (h: HoleDef): Vec3 => h.axis ?? scale(h.normal, -1)

export function worldHoles(parts: readonly Placement[], types: Readonly<Record<string, PartType>>): WorldHole[] {
  const out: WorldHole[] = []
  for (const p of parts) {
    const t = types[p.type]
    if (t.kind !== 'block') continue
    for (const h of t.holes) {
      out.push({
        block: p.id,
        hole: h.id,
        pos: add(p.pose.pos, rotate(p.pose.quat, h.pos)),
        axis: rotate(p.pose.quat, holeAxis(h)),
        normal: rotate(p.pose.quat, h.normal),
      })
    }
  }
  return out
}

export function computeConnections(
  parts: readonly Placement[],
  types: Readonly<Record<string, PartType>>,
): Connections {
  const holes = worldHoles(parts, types)
  const byId = new Map(parts.map((p) => [p.id, p]))
  const seats: Seat[] = []
  const mounts: Mount[] = []
  const loose: string[] = []

  for (const p of parts) {
    const t = types[p.type]
    if (t.kind !== 'peg' && t.kind !== 'caster') continue
    const axis = rotate(p.pose.quat, [0, 1, 0])
    let found = false
    for (const h of holes) {
      if (dist(h.pos, p.pose.pos) > SEAT_TOLERANCE) continue
      const d = dot(h.axis, axis)
      // Pegs go either way; a caster's stem must point into the hole.
      if (t.kind === 'peg' ? Math.abs(d) < AXIS_COS : d < AXIS_COS) continue
      const block = byId.get(h.block)!
      seats.push({ part: p.id, block: h.block, hole: h.hole, step: Math.max(p.step, block.step) })
      found = true
    }
    if (!found) loose.push(p.id)
    // A peg also holds a block whose hole its free end goes into across a
    // small gap: where two curved faces only touch in the middle, as in the
    // Little Stairway's round block on the base's arc.
    if (found && t.kind === 'peg') {
      const [lo, hi] = t.span ?? [0, 0]
      const own = new Set(seats.filter((s) => s.part === p.id).map((s) => s.block))
      for (const h of holes) {
        if (own.has(h.block)) continue
        const rel = sub(h.pos, p.pose.pos)
        const along = dot(rel, axis)
        if (Math.abs(along) <= SEAT_TOLERANCE || Math.abs(along) > BRIDGE_GAP) continue
        if (len(sub(rel, scale(axis, along))) > SEAT_TOLERANCE) continue
        // The hole must be drilled the way the peg goes in, with enough peg left to hold.
        const out = along > 0 ? 1 : -1
        if (dot(h.axis, axis) * out < AXIS_COS) continue
        const left = out > 0 ? hi - along : along - lo
        if (left < BRIDGE_GRIP) continue
        const block = byId.get(h.block)!
        seats.push({ part: p.id, block: h.block, hole: h.hole, step: Math.max(p.step, block.step) })
        own.add(h.block)
      }
    }
  }

  const pegs = parts.filter((p) => types[p.type].kind === 'peg')
  for (const w of parts) {
    if (types[w.type].kind !== 'wheel') continue
    const c = w.pose.pos
    const wAxis = rotate(w.pose.quat, [0, 1, 0])
    let mounted = false
    for (const peg of pegs) {
      const a = rotate(peg.pose.quat, [0, 1, 0])
      if (Math.abs(dot(a, wAxis)) < AXIS_COS) continue
      const rel = sub(c, peg.pose.pos)
      const along = dot(rel, a)
      const radial = len(sub(rel, scale(a, along)))
      const [lo, hi] = types[peg.type].span ?? [0, 0]
      if (radial < 0.5 && Math.abs(along) >= 0.5 && along >= lo - 1 && along <= hi + 1) {
        mounts.push({ wheel: w.id, peg: peg.id })
        mounted = true
        break
      }
    }
    if (!mounted) loose.push(w.id)
  }

  return { seats, mounts, holes, loose }
}

/** Holes to paint orange for a step: every connection made at that step. */
export function highlightedHoles(conn: Connections, step: number): Set<string> {
  const s = new Set<string>()
  for (const seat of conn.seats) if (seat.step === step) s.add(`${seat.block}:${seat.hole}`)
  return s
}
