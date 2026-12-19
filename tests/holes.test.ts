// Hole linings: every hole of every block is lined from a rim on the block's
// surface down to a cap, with a collar just under the surface around it, and
// no lining pokes out of its block.
import { describe, expect, it } from 'vitest'
import { holeLining, shadeAt } from '../src/engine/holes'
import type { Vec3 } from '../src/engine/math'
import { HOLE_RADIUS, blockGeometry } from '../src/toys/modu/meshes'
import { MODU_PARTS } from '../src/toys/modu/parts'
import { inside } from './solids'

const blocks = Object.values(MODU_PARTS).filter((t) => t.kind === 'block')
const fmt = (p: Vec3) => p.map((v) => v.toFixed(2)).join(', ')

describe('hole linings', () => {
  for (const type of blocks) {
    const lining = holeLining(blockGeometry(type.id), type.holes, HOLE_RADIUS)
    const pos = lining.getAttribute('position')
    const shade = lining.getAttribute('color')
    const points = Array.from({ length: pos.count }, (_, i): Vec3 => [pos.getX(i), pos.getY(i), pos.getZ(i)])
    const isRim = (i: number) => Math.abs(shade.getX(i) - shadeAt(0)) < 1e-6
    const isCollar = (i: number) => shade.getX(i) === 1

    it(`${type.id}: lines every hole`, () => {
      expect(type.holes.length).toBeGreaterThan(0)
      expect(points.filter((_, i) => isRim(i)).length).toBe(type.holes.length * 20)
      expect(points.filter((_, i) => isCollar(i)).length).toBe(type.holes.length * 40)
    })

    it(`${type.id}: rims and collars lie on the surface`, () => {
      // These shapes have sharp edges where the blocks are rounded, so a collar
      // reaching onto a rounded edge lies a little deeper.
      const off = points.filter(
        (p, i) =>
          (isRim(i) && !(inside(type.id, p, -0.05) && !inside(type.id, p, 0.05))) ||
          (isCollar(i) && !(inside(type.id, p, 0) && !inside(type.id, p, 0.3))),
      )
      expect(off.map(fmt)).toEqual([])
    })

    it(`${type.id}: stays inside the block`, () => {
      const out = points.filter((p, i) => !isRim(i) && !isCollar(i) && !inside(type.id, p, 0.05))
      expect(out.map(fmt)).toEqual([])
    })
  }
})
