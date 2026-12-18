import { describe, expect, it } from 'vitest'
import { FLIGHT_END, approachPoint, insertDirection, poseAt, type PathSpec } from '../src/engine/assembly/path'
import { MAT_TOP, buildBounds, layoutTray } from '../src/engine/assembly/tray'
import { isAuthored, type Build } from '../src/engine/kit'
import { cross, dist, dot, len, quatEuler, sub, transformBox, type Box3, type Quat, type Vec3 } from '../src/engine/math'
import { makeDreamer } from '../src/toys/modu/dreamer'

const quatDist = (a: Quat, b: Quat) => 1 - Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])

const spec: PathSpec = {
  tray: { pos: [12, 2.3, 55], quat: quatEuler(90, 0, 0) },
  final: { pos: [-5, 20, 0], quat: quatEuler(0, 0, 0) },
  enterDir: [0, 1, 0],
  approach: 12,
}

describe('poseAt', () => {
  it('starts on the tray and ends in place', () => {
    const a = poseAt(spec, 0)
    expect(a.phase).toBe('tray')
    expect(a.pos).toEqual(spec.tray.pos)
    expect(a.quat).toEqual(spec.tray.quat)
    const b = poseAt(spec, 1)
    expect(b.phase).toBe('placed')
    expect(b.pos).toEqual(spec.final.pos)
    expect(b.quat).toEqual(spec.final.quat)
  })

  it('is continuous at both ends and at the flight/insertion seam', () => {
    const eps = 1e-6
    expect(dist(poseAt(spec, eps).pos, spec.tray.pos)).toBeLessThan(1e-3)
    expect(dist(poseAt(spec, 1 - eps).pos, spec.final.pos)).toBeLessThan(1e-3)
    const before = poseAt(spec, FLIGHT_END - eps)
    const after = poseAt(spec, FLIGHT_END + eps)
    expect(before.phase).toBe('flight')
    expect(after.phase).toBe('insert')
    expect(dist(before.pos, after.pos)).toBeLessThan(1e-3)
    expect(quatDist(before.quat, after.quat)).toBeLessThan(1e-6)
    // The seam is the approach point, already in the final orientation.
    expect(dist(after.pos, approachPoint(spec))).toBeLessThan(1e-3)
  })

  it('also lands spinning parts in their final orientation', () => {
    const spinning: PathSpec = { ...spec, spinAxis: [0, 1, 0] }
    const p = poseAt(spinning, FLIGHT_END - 1e-7)
    expect(quatDist(p.quat, spec.final.quat)).toBeLessThan(1e-6)
  })

  it('inserts only along the enter direction', () => {
    for (let p = FLIGHT_END + 0.01; p < 1; p += 0.03) {
      const pose = poseAt(spec, p)
      expect(pose.phase).toBe('insert')
      const off = sub(pose.pos, spec.final.pos)
      expect(len(cross(off, spec.enterDir))).toBeLessThan(1e-9)
      expect(dot(off, spec.enterDir)).toBeGreaterThanOrEqual(0)
      expect(len(off)).toBeLessThanOrEqual(spec.approach + 1e-9)
      expect(pose.quat).toEqual(spec.final.quat)
    }
    expect(dist(insertDirection(spec), [0, -1, 0])).toBeLessThan(1e-12)
  })

  it('moves monotonically closer during insertion', () => {
    let last = Infinity
    for (let p = FLIGHT_END; p <= 1; p += 0.01) {
      const d = dist(poseAt(spec, p).pos, spec.final.pos)
      expect(d).toBeLessThanOrEqual(last + 1e-9)
      last = d
    }
  })
})

const product = makeDreamer()
const builds = product.builds.filter(isAuthored) as Build[]
const overlap = (a: Box3, b: Box3, eps = 1e-6) =>
  a.min[0] < b.max[0] - eps &&
  b.min[0] < a.max[0] - eps &&
  a.min[1] < b.max[1] - eps &&
  b.min[1] < a.max[1] - eps &&
  a.min[2] < b.max[2] - eps &&
  b.min[2] < a.max[2] - eps

describe.each(builds.map((b) => [b.id, b] as const))('tray layout of %s', (_id, build) => {
  const types = product.partTypes
  const tray = layoutTray(build.parts, types)
  const slotBox = (id: string): Box3 => {
    const part = build.parts.find((p) => p.id === id)!
    const pose = tray.slots.get(id)!
    return transformBox(types[part.type].bounds, pose.pos, pose.quat)
  }

  it('has a slot for every part, lying on the mat', () => {
    expect(tray.slots.size).toBe(build.parts.length)
    for (const p of build.parts) {
      const b = slotBox(p.id)
      expect(b.min[1]).toBeCloseTo(MAT_TOP, 6)
      expect(b.min[0]).toBeGreaterThanOrEqual(tray.mat.min[0] - 1e-6)
      expect(b.max[0]).toBeLessThanOrEqual(tray.mat.max[0] + 1e-6)
      expect(b.min[2]).toBeGreaterThanOrEqual(tray.mat.min[2] - 1e-6)
      expect(b.max[2]).toBeLessThanOrEqual(tray.mat.max[2] + 1e-6)
    }
  })

  it('keeps slots apart from each other and in front of the build', () => {
    const boxes = build.parts.map((p) => [p.id, slotBox(p.id)] as const)
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        expect(overlap(boxes[i][1], boxes[j][1]), `${boxes[i][0]} / ${boxes[j][0]}`).toBe(false)
    const bb = buildBounds(build.parts, types)
    expect(tray.mat.min[2]).toBeGreaterThan(bb.max[2])
  })

  it('flies every part above the floor', () => {
    for (const p of build.parts) {
      const s: PathSpec = { tray: tray.slots.get(p.id)!, final: p.pose, enterDir: p.enterDir, approach: p.approach }
      for (let t = 0; t <= 1; t += 0.02) {
        const pose = poseAt(s, t)
        const b = transformBox(types[p.type].bounds, pose.pos, pose.quat)
        // The rotating bounding box is loose; the origin itself must stay up.
        expect(pose.pos[1], `${p.id} at ${t.toFixed(2)}`).toBeGreaterThanOrEqual(-1e-6)
        expect(b.max[1]).toBeGreaterThan(0)
      }
    }
  })
})

describe('enter directions', () => {
  it('are unit vectors with a positive approach', () => {
    for (const b of builds)
      for (const p of b.parts) {
        expect(Math.abs(len(p.enterDir as Vec3) - 1), `${b.id}/${p.id}`).toBeLessThan(1e-9)
        expect(p.approach, `${b.id}/${p.id}`).toBeGreaterThan(0)
      }
  })
})
