// Where a part is at progress p: on the tray (0) → flying (0..FLIGHT_END) →
// sliding into its holes (FLIGHT_END..1) → placed (1). Pure: the pose depends
// only on p, so lowering p plays the exact same motion backwards.
import type { Pose } from '../kit'
import {
  add,
  bezier3,
  clamp01,
  dist,
  lerp3,
  normalize,
  quatAxisAngle,
  quatMul,
  scale,
  slerp,
  smoothstep,
  sub,
  type Vec3,
} from '../math'

export const FLIGHT_END = 0.62

export type Phase = 'tray' | 'flight' | 'insert' | 'placed'

export interface PathSpec {
  readonly tray: Pose
  readonly final: Pose
  /** Unit vector from the final position towards the approach point. */
  readonly enterDir: Vec3
  readonly approach: number
  /** Part-local axis to spin around while travelling (foam wheels). */
  readonly spinAxis?: Vec3
}

export interface PathPose extends Pose {
  readonly phase: Phase
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3

export const approachPoint = (s: PathSpec): Vec3 => add(s.final.pos, scale(s.enterDir, s.approach))

/** Bézier control points of the flight from the tray to the approach point. */
export function flightControls(s: PathSpec): [Vec3, Vec3, Vec3, Vec3] {
  const p0 = s.tray.pos
  const p3 = approachPoint(s)
  const span = dist(p0, p3)
  const lift = Math.max(22, span * 0.45)
  const top = Math.max(p0[1], p3[1])
  // Lift straight up off the tray.
  const p1: Vec3 = [p0[0], top + lift, p0[2]]
  // Arrive moving along -enterDir. Parts that enter from below (casters)
  // arrive sideways instead, so they don't dive through the floor.
  let arrive = s.enterDir
  if (arrive[1] < -0.5) arrive = normalize([p0[0] - p3[0], 0, p0[2] - p3[2]])
  const p2 = add(p3, scale(arrive, Math.max(14, span * 0.25)))
  return [p0, p1, [p2[0], Math.max(p2[1], p3[1]), p2[2]], p3]
}

export function poseAt(s: PathSpec, p: number): PathPose {
  const t = clamp01(p)
  if (t <= 0) return { pos: s.tray.pos, quat: s.tray.quat, phase: 'tray' }
  if (t >= 1) return { pos: s.final.pos, quat: s.final.quat, phase: 'placed' }

  if (t < FLIGHT_END) {
    const f = easeInOut(t / FLIGHT_END)
    const [p0, p1, p2, p3] = flightControls(s)
    const pos = bezier3(p0, p1, p2, p3, f)
    // Turn in the air: start after lift-off, finish before the approach point.
    let quat = slerp(s.tray.quat, s.final.quat, smoothstep(0.12, 0.85, f))
    if (s.spinAxis) quat = quatMul(quat, quatAxisAngle(s.spinAxis, f * Math.PI * 4))
    return { pos, quat, phase: 'flight' }
  }

  const i = easeOut((t - FLIGHT_END) / (1 - FLIGHT_END))
  return { pos: lerp3(approachPoint(s), s.final.pos, i), quat: s.final.quat, phase: 'insert' }
}

/** Direction the part moves while being inserted (for tests and guides). */
export const insertDirection = (s: PathSpec): Vec3 => normalize(sub(s.final.pos, approachPoint(s)))
