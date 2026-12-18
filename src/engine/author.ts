// Authoring helpers for builds. A build is written bottom-up as a list of
// steps; parts are positioned in world centimetres and pegs snap to real
// holes, so the build validator can prove every connection.
//
// World axes: +y up, +x right, +z towards the viewer (the parts tray side).
// Faces name a direction: top (+y), bottom (-y), right (+x), left (-x),
// front (+z), back (-z). Points on a face are world coordinates:
//   top/bottom (x, z) · left/right (z, y) · front/back (x, y).
import type { Build, BuildMeta, PartType, Placement, StepDef, Text } from './kit'
import { holeAxis } from './assembly/connections'
import {
  add,
  dist,
  dot,
  normalize,
  quatEuler,
  quatFromTo,
  QUAT_ID,
  rotate,
  scale,
  type Quat,
  type Vec3,
} from './math'

export type Face = 'top' | 'bottom' | 'right' | 'left' | 'front' | 'back'

export const FACE_NORMAL: Record<Face, Vec3> = {
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  front: [0, 0, 1],
  back: [0, 0, -1],
}

/** World position → the two coordinates used to name points on a face. */
const faceUV = (face: Face, p: Vec3): [number, number] =>
  face === 'top' || face === 'bottom' ? [p[0], p[2]] : face === 'left' || face === 'right' ? [p[2], p[1]] : [p[0], p[1]]

export type Dir = Face | Vec3
const dirVec = (d: Dir): Vec3 => (typeof d === 'string' ? FACE_NORMAL[d] : normalize(d))

export interface BlockRef {
  readonly id: string
  readonly type: string
  readonly pos: Vec3
  readonly quat: Quat
}

export interface WorldHoleRef {
  readonly id: string
  readonly pos: Vec3
  /** Drilling direction into the block. */
  readonly axis: Vec3
}

export interface BlockOptions {
  /** Euler rotation in degrees (three.js XYZ order). */
  rot?: Vec3
  /** Direction the block comes from (default: from above). */
  from?: Dir
  /** Distance of the approach point (default 12). */
  approach?: number
  /** Stagger order inside the step. */
  order?: number
}

export interface PegOptions {
  /** Direction the peg comes from (default: out of the hole). */
  from?: Dir
  /** Push the collar this far into the hole (through-holes). Default 0. */
  inset?: number
  /** Stagger orders: 'each' (default) lets pegs follow one another, 'together' moves them at once. */
  stagger?: 'each' | 'together'
}

const PEG_TYPES = { long: 'pegLong', short: 'pegShort', connector: 'pegConnector' } as const
export type PegKind = keyof typeof PEG_TYPES

/** Gap between a peg's collar and a wheel's inner face. */
const WHEEL_GAP = 0.6
const WHEEL_HALF = 2.5

export class Author {
  private readonly types: Readonly<Record<string, PartType>>
  private readonly steps: StepDef[] = []
  private readonly parts: Placement[] = []
  private readonly counts = new Map<string, number>()
  private orderInStep = 0

  constructor(types: Readonly<Record<string, PartType>>) {
    this.types = types
  }

  /** Start the next step. Parts added afterwards belong to it. */
  step(text: Text, tip?: Text): this {
    this.steps.push(tip ? { text, tip } : { text })
    this.orderInStep = 0
    return this
  }

  private get stepNo(): number {
    if (!this.steps.length) throw new Error('Call step() before adding parts')
    return this.steps.length
  }

  private nextId(type: string): string {
    const n = (this.counts.get(type) ?? 0) + 1
    this.counts.set(type, n)
    return `${type}-${n}`
  }

  private push(p: Omit<Placement, 'step' | 'order'> & { order?: number }): Placement {
    const placement: Placement = {
      ...p,
      step: this.stepNo,
      order: p.order ?? this.orderInStep++,
    }
    this.parts.push(placement)
    return placement
  }

  /** Describe a block pose without adding it (to drill pegs before the block arrives). */
  define(type: string, at: Vec3, rot: Vec3 = [0, 0, 0]): BlockRef {
    if (this.types[type]?.kind !== 'block') throw new Error(`${type} is not a block`)
    return { id: this.nextId(type), type, pos: at, quat: quatEuler(rot[0], rot[1], rot[2]) }
  }

  /** Add a defined block in the current step. */
  place(ref: BlockRef, opts: Omit<BlockOptions, 'rot'> = {}): BlockRef {
    this.push({
      id: ref.id,
      type: ref.type,
      pose: { pos: ref.pos, quat: ref.quat },
      enterDir: dirVec(opts.from ?? 'top'),
      approach: opts.approach ?? 12,
      order: opts.order,
    })
    return ref
  }

  /** Add a block with its centre at `at`. */
  block(type: string, at: Vec3, opts: BlockOptions = {}): BlockRef {
    return this.place(this.define(type, at, opts.rot), opts)
  }

  /** All holes of a block in world space. */
  holes(ref: BlockRef): WorldHoleRef[] {
    return this.types[ref.type].holes.map((h) => ({
      id: h.id,
      pos: add(ref.pos, rotate(ref.quat, h.pos)),
      axis: normalize(rotate(ref.quat, holeAxis(h))),
    }))
  }

  /** The hole on `face` of a block at face point (u, v). Throws when there is none within 1 cm. */
  hole(ref: BlockRef, face: Face, uv: readonly [number, number]): WorldHoleRef {
    const inward = scale(FACE_NORMAL[face], -1)
    let best: WorldHoleRef | null = null
    let bestD = Infinity
    for (const h of this.holes(ref)) {
      if (dot(h.axis, inward) < 0.9) continue
      const [u, v] = faceUV(face, h.pos)
      const d = Math.hypot(u - uv[0], v - uv[1])
      if (d < bestD) {
        bestD = d
        best = h
      }
    }
    if (!best || bestD > 1) {
      const avail = this.holes(ref)
        .filter((h) => dot(h.axis, inward) >= 0.9)
        .map((h) => faceUV(face, h.pos).map((x) => Math.round(x * 10) / 10).join(','))
      throw new Error(`${ref.id}: no ${face} hole at (${uv.join(', ')}). Holes there: ${avail.join(' | ')}`)
    }
    return best
  }

  /** Pegs into holes on one face of a block. The collar sits at the hole opening. */
  pegs(kind: PegKind, ref: BlockRef, face: Face, points: readonly (readonly [number, number])[], opts: PegOptions = {}): string[] {
    const ids: string[] = []
    const order = this.orderInStep
    points.forEach((uv, i) => {
      const h = this.hole(ref, face, uv)
      ids.push(this.pegInto(kind, h, { ...opts, order: opts.stagger === 'together' ? order : order + i }))
    })
    this.orderInStep = order + (opts.stagger === 'together' ? 1 : points.length)
    return ids
  }

  /** One peg into a specific world hole. */
  pegInto(kind: PegKind, h: WorldHoleRef, opts: PegOptions & { order?: number } = {}): string {
    const type = PEG_TYPES[kind]
    const [inner] = this.types[type].span ?? [-5, 5]
    const out = scale(h.axis, -1)
    const pos = add(h.pos, scale(h.axis, opts.inset ?? 0))
    const id = this.nextId(type)
    this.push({
      id,
      type,
      pose: { pos, quat: quatFromTo([0, 1, 0], out) },
      enterDir: opts.from ? dirVec(opts.from) : out,
      approach: -inner + 6,
      order: opts.order,
    })
    return id
  }

  /**
   * Swirly wheels in the holes under `ref` (bottom face, points (x, z)).
   * 'above': they stand on the floor first and the block comes down onto them.
   * 'below': the block is already there; they slide in underneath and push up.
   */
  casters(ref: BlockRef, points: readonly (readonly [number, number])[], opts: { from?: 'above' | 'below' } = {}): string[] {
    const order = this.orderInStep
    const below = opts.from === 'below'
    const ids = points.map((uv, i) => {
      const h = this.hole(ref, 'bottom', uv)
      const id = this.nextId('swirlyWheel')
      this.push({
        id,
        type: 'swirlyWheel',
        pose: { pos: h.pos, quat: QUAT_ID },
        enterDir: below ? [0, -1, 0] : [0, 1, 0],
        approach: below ? 3 : 8,
        order: order + i,
      })
      return id
    })
    this.orderInStep = order + points.length
    return ids
  }

  /** A foam wheel pushed onto the free end of a peg. */
  wheelOn(pegId: string, order?: number): string {
    const peg = this.parts.find((p) => p.id === pegId)
    if (!peg) throw new Error(`No peg ${pegId}`)
    const [, outer] = this.types[peg.type].span ?? [-5, 5]
    const axis = rotate(peg.pose.quat, [0, 1, 0])
    const id = this.nextId('foamWheel')
    this.push({
      id,
      type: 'foamWheel',
      pose: { pos: add(peg.pose.pos, scale(axis, WHEEL_GAP + WHEEL_HALF)), quat: peg.pose.quat },
      enterDir: axis,
      approach: outer + 2,
      order,
    })
    return id
  }

  /** World position of a placed part (for checks while authoring). */
  posOf(id: string): Vec3 {
    const p = this.parts.find((x) => x.id === id)
    if (!p) throw new Error(`No part ${id}`)
    return p.pose.pos
  }

  finish(meta: BuildMeta, extra: { safety?: boolean } = {}): Build {
    // Sanity: no two parts in exactly the same place.
    for (let i = 0; i < this.parts.length; i++)
      for (let j = i + 1; j < this.parts.length; j++) {
        const a = this.parts[i]
        const b = this.parts[j]
        if (a.type === b.type && dist(a.pose.pos, b.pose.pos) < 0.5)
          throw new Error(`${meta.id}: ${a.id} and ${b.id} overlap`)
      }
    return { ...meta, steps: [...this.steps], parts: [...this.parts], ...extra }
  }
}
