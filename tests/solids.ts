// Solid shapes of the MODU parts for tests: is a part-local point inside the
// part, at least `inset` cm in from its surface? (A negative inset allows
// points that far outside.) Edges are taken as sharp, so the real, rounded
// parts lie inside these shapes.
import type { Vec3 } from '../src/engine/math'
import { BASE, WHEEL_RADIUS, WHEEL_THICKNESS, baseUndersideY } from '../src/toys/modu/parts'

export function inside(type: string, p: Vec3, inset: number): boolean {
  const [x, y, z] = p
  switch (type) {
    case 'square':
      return Math.abs(x) < 10 - inset && Math.abs(y) < 5 - inset && Math.abs(z) < 10 - inset
    case 'round':
      return Math.abs(x) < 15 - inset && y > -5 + inset && Math.hypot(y + 5, z) < 10 - inset
    case 'angle':
      return Math.abs(z) < 10 - inset && Math.abs(y) < 5 - inset && x > -10 + inset && x < 5 - y - inset * Math.SQRT2
    case 'base': {
      const bottom = Math.abs(x) > BASE.plateauHalf ? BASE.height / 2 - BASE.wingThickness : baseUndersideY(x)
      return Math.abs(x) < 25 - inset && Math.abs(z) < 15 - inset && y < 5 - inset && y > bottom + inset
    }
    case 'foamWheel':
      return Math.abs(y) < WHEEL_THICKNESS / 2 - inset && Math.hypot(x, z) < WHEEL_RADIUS - inset
    default:
      return false
  }
}
