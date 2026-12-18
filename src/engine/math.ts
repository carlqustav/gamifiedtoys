// Small vector/quaternion helpers on plain tuples, so build data stays
// JSON-like and the assembly logic runs (and is tested) without three.js.
// Units: centimetres. Quaternions are [x, y, z, w].

export type Vec3 = readonly [number, number, number]
export type Quat = readonly [number, number, number, number]

export const ZERO: Vec3 = [0, 0, 0]
export const UP: Vec3 = [0, 1, 0]
export const QUAT_ID: Quat = [0, 0, 0, 1]

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2])
export const dist = (a: Vec3, b: Vec3): number => len(sub(a, b))
export const normalize = (a: Vec3): Vec3 => {
  const l = len(a)
  return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0]
}
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
export const near = (a: Vec3, b: Vec3, eps = 1e-6): boolean => dist(a, b) <= eps
export const round3 = (a: Vec3, digits = 4): Vec3 => {
  const f = 10 ** digits
  return [Math.round(a[0] * f) / f, Math.round(a[1] * f) / f, Math.round(a[2] * f) / f]
}

/** Cubic Bézier point. */
export const bezier3 = (p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 => {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2],
  ]
}

export const quatMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

export const quatAxisAngle = (axis: Vec3, rad: number): Quat => {
  const n = normalize(axis)
  const s = Math.sin(rad / 2)
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(rad / 2)]
}

const DEG = Math.PI / 180

/**
 * Euler angles in degrees with three.js order 'XYZ': q = qx·qy·qz, i.e. the
 * rotation about Z happens first, then Y, then X (all in world axes).
 */
export const quatEuler = (xDeg: number, yDeg: number, zDeg: number): Quat => {
  const qx = quatAxisAngle([1, 0, 0], xDeg * DEG)
  const qy = quatAxisAngle([0, 1, 0], yDeg * DEG)
  const qz = quatAxisAngle([0, 0, 1], zDeg * DEG)
  return quatMul(quatMul(qx, qy), qz)
}

export const quatNormalize = (q: Quat): Quat => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}

export const quatConj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]

/** Rotate vector v by quaternion q. */
export const rotate = (q: Quat, v: Vec3): Vec3 => {
  const [qx, qy, qz, qw] = q
  // t = 2 * cross(q.xyz, v)
  const tx = 2 * (qy * v[2] - qz * v[1])
  const ty = 2 * (qz * v[0] - qx * v[2])
  const tz = 2 * (qx * v[1] - qy * v[0])
  return [
    v[0] + qw * tx + (qy * tz - qz * ty),
    v[1] + qw * ty + (qz * tx - qx * tz),
    v[2] + qw * tz + (qx * ty - qy * tx),
  ]
}

export const slerp = (a: Quat, b: Quat, t: number): Quat => {
  let [bx, by, bz, bw] = b
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw
  if (cos < 0) {
    cos = -cos
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  if (cos > 0.9995) {
    return quatNormalize([
      a[0] + (bx - a[0]) * t,
      a[1] + (by - a[1]) * t,
      a[2] + (bz - a[2]) * t,
      a[3] + (bw - a[3]) * t,
    ])
  }
  const theta = Math.acos(cos)
  const sin = Math.sin(theta)
  const wa = Math.sin((1 - t) * theta) / sin
  const wb = Math.sin(t * theta) / sin
  return [a[0] * wa + bx * wb, a[1] * wa + by * wb, a[2] * wa + bz * wb, a[3] * wa + bw * wb]
}

/** Shortest rotation taking unit vector `from` onto unit vector `to`. */
export const quatFromTo = (from: Vec3, to: Vec3): Quat => {
  const f = normalize(from)
  const t = normalize(to)
  const d = dot(f, t)
  if (d > 1 - 1e-9) return QUAT_ID
  if (d < -1 + 1e-9) {
    // 180°: any axis perpendicular to `from`.
    let axis = cross([1, 0, 0], f)
    if (len(axis) < 1e-6) axis = cross([0, 0, 1], f)
    return quatAxisAngle(axis, Math.PI)
  }
  const c = cross(f, t)
  return quatNormalize([c[0], c[1], c[2], 1 + d])
}

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x)
export const clamp01 = (x: number): number => clamp(x, 0, 1)
export const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/** Axis-aligned box. */
export interface Box3 {
  readonly min: Vec3
  readonly max: Vec3
}

export const boxCorners = (b: Box3): Vec3[] => {
  const out: Vec3[] = []
  for (const x of [b.min[0], b.max[0]])
    for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) out.push([x, y, z])
  return out
}

/** World AABB of a local box under a rigid transform. */
export const transformBox = (b: Box3, pos: Vec3, q: Quat): Box3 => {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const c of boxCorners(b)) {
    const w = add(rotate(q, c), pos)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], w[i])
      max[i] = Math.max(max[i], w[i])
    }
  }
  return { min: round3(min as unknown as Vec3), max: round3(max as unknown as Vec3) }
}

export const unionBox = (a: Box3 | null, b: Box3): Box3 =>
  a
    ? {
        min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])],
        max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])],
      }
    : b

export const boxCenter = (b: Box3): Vec3 => scale(add(b.min, b.max), 0.5)
export const boxSize = (b: Box3): Vec3 => sub(b.max, b.min)
