// Real holes in procedural blocks, without boolean geometry. The block's
// material cuts each opening out of the surface (a discard around the hole's
// axis), and a short tube in the block's own colour lines the cut, darker
// deeper in, like the inside of a real hole. The shadow map still sees the
// block as solid, so the lining stays in the block's shade.
import { Box3, BufferGeometry, Float32BufferAttribute, Ray, Vector3, Vector4, type MeshStandardMaterial } from 'three'
import { holeAxis } from './assembly/connections'
import type { HoleDef } from './kit'

const SEGMENTS = 20
/** Deepest lining (cm). Through-holes are lined halfway from each end. */
const MAX_DEPTH = 6
/** Lining brightness by distance from the rim (cm), standing in for ambient occlusion. */
const SHADE: readonly (readonly [number, number])[] = [
  [0, 0.85],
  [0.8, 0.6],
  [2, 0.42],
  [4, 0.32],
]
const CAP_SHADE = 0.26
/**
 * Width of the collar just under the surface around each opening (cm). The
 * cut is decided once per pixel, so antialiasing samples just outside the
 * circle lose the surface too; the collar gives them foam instead of a view
 * into the hollow block.
 */
const COLLAR = 0.5
const COLLAR_DEPTH = 0.03

export function shadeAt(d: number): number {
  for (let i = 1; i < SHADE.length; i++) {
    const [d1, s1] = SHADE[i]
    if (d <= d1) {
      const [d0, s0] = SHADE[i - 1]
      return s0 + ((s1 - s0) * Math.max(0, d - d0)) / (d1 - d0)
    }
  }
  return SHADE[SHADE.length - 1][1]
}

/** How far the opening's rim reaches along the axis either side of its centre: slanted openings are long ovals. */
export function rimReach(h: HoleDef, radius: number): number {
  const a = new Vector3(...holeAxis(h)).normalize()
  const n = new Vector3(...h.normal).normalize()
  const cos = Math.min(1, Math.abs(a.dot(n)))
  return (radius * Math.sqrt(1 - cos * cos)) / Math.max(cos, 0.2) + 0.6
}

/**
 * A copy of `material` with the openings of `holes` cut out of the surface.
 * `key` names the hole set, so each set compiles its own shader. The
 * material's own shader changes (the foam grain, see foam.ts) come along:
 * clone() leaves them behind.
 */
export function cutHoles(material: MeshStandardMaterial, holes: readonly HoleDef[], radius: number, key: string): MeshStandardMaterial {
  const cut = material.clone()
  const own = material.onBeforeCompile
  const ownKey = material.customProgramCacheKey()
  cut.onBeforeCompile = own
  cut.customProgramCacheKey = () => ownKey
  if (!holes.length) return cut
  const centres = holes.map((h) => new Vector4(h.pos[0], h.pos[1], h.pos[2], rimReach(h, radius)))
  const axes = holes.map((h) => new Vector3(...holeAxis(h)).normalize())
  cut.onBeforeCompile = (shader, renderer) => {
    own.call(cut, shader, renderer)
    shader.uniforms.holeP = { value: centres }
    shader.uniforms.holeA = { value: axes }
    shader.vertexShader =
      'varying vec3 vHoleP;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvHoleP = transformed;')
    shader.fragmentShader =
      `#define HOLE_COUNT ${holes.length}\n#define HOLE_R2 ${(radius * radius).toFixed(5)}\n` +
      'uniform vec4 holeP[ HOLE_COUNT ];\nuniform vec3 holeA[ HOLE_COUNT ];\nvarying vec3 vHoleP;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        [
          '#include <clipping_planes_fragment>',
          'for ( int i = 0; i < HOLE_COUNT; i ++ ) {',
          '\tvec3 d = vHoleP - holeP[ i ].xyz;',
          '\tfloat t = dot( d, holeA[ i ] );',
          '\tif ( abs( t ) < holeP[ i ].w && dot( d, d ) - t * t < HOLE_R2 ) discard;',
          '}',
        ].join('\n'),
      )
  }
  cut.customProgramCacheKey = () => `cut-holes:${key}:${holes.length}:${ownKey}`
  return cut
}

/** How far down a hole's lining can go before its tube touches another hole's bore (cm). */
function clearDepth(h: HoleDef, holes: readonly HoleDef[], p: Vector3, a: Vector3, sides: readonly Vector3[], R: number): number {
  const others = holes
    .filter((o) => o !== h)
    .map((o) => ({ q: new Vector3(...o.pos), b: new Vector3(...holeAxis(o)).normalize() }))
    // Parallel neighbours never meet; only bores at an angle can cross this one.
    .filter((o) => Math.abs(o.b.dot(a)) < 0.95)
  const x = new Vector3()
  const d = new Vector3()
  const room = (R + 0.15) ** 2
  for (let t = 0; t <= MAX_DEPTH; t += 0.1) {
    for (const side of sides) {
      x.copy(p).addScaledVector(side, R).addScaledVector(a, t)
      for (const o of others) {
        d.subVectors(x, o.q)
        const along = d.dot(o.b)
        if (along > -0.5 && along < 2 * MAX_DEPTH && d.lengthSq() - along * along < room) return Math.max(0, t - 0.25)
      }
    }
  }
  return Infinity
}

/** The block's triangles, three corners each, with their bounding boxes. */
function triangles(g: BufferGeometry): { corners: Vector3[]; boxes: Box3[] } {
  const p = g.getAttribute('position')
  const index = g.getIndex()
  const n = index ? index.count : p.count
  const corners: Vector3[] = []
  const boxes: Box3[] = []
  for (let i = 0; i < n; i++) corners.push(new Vector3().fromBufferAttribute(p, index ? index.getX(i) : i))
  for (let i = 0; i < n; i += 3) boxes.push(new Box3().setFromPoints([corners[i], corners[i + 1], corners[i + 2]]))
  return { corners, boxes }
}

/**
 * Linings for the holes of a block: per hole a tube from the rim, where it
 * meets the block's surface, to a cap, and a collar just under the surface
 * around the rim. Inward-facing, with vertex colours that darken with depth
 * (use the block's material with vertexColors).
 */
export function holeLining(block: BufferGeometry, holes: readonly HoleDef[], radius: number): BufferGeometry {
  const { corners, boxes } = triangles(block)
  const ray = new Ray()
  const hit = new Vector3()
  /** Distance along the ray to the nearest triangle beyond `min`, or null. */
  const firstHit = (origin: Vector3, dir: Vector3, near: number[] | null, min = 0): number | null => {
    ray.set(origin, dir)
    let best: number | null = null
    const count = near ? near.length : boxes.length
    for (let c = 0; c < count; c++) {
      const i = 3 * (near ? near[c] : c)
      if (!ray.intersectTriangle(corners[i], corners[i + 1], corners[i + 2], false, hit)) continue
      const d = hit.distanceTo(origin)
      if (d > min && (best === null || d < best)) best = d
    }
    return best
  }

  // A polygon with its sides on the cut circle would leave slivers open: put its corners outside.
  const R = radius / Math.cos(Math.PI / SEGMENTS)
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const index: number[] = []
  const vertex = (p: Vector3, n: Vector3, shade: number): number => {
    pos.push(p.x, p.y, p.z)
    nor.push(n.x, n.y, n.z)
    col.push(shade, shade, shade)
    return pos.length / 3 - 1
  }

  for (const h of holes) {
    const p = new Vector3(...h.pos)
    const a = new Vector3(...holeAxis(h)).normalize()
    const n = new Vector3(...h.normal).normalize()
    const u = (Math.abs(a.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).cross(a).normalize()
    const v = new Vector3().crossVectors(a, u)
    const reach = rimReach(h, radius)
    const lead = reach + 3

    // Rim: where each side of the tube meets the block's surface; the same
    // further out for the collar.
    const zone = new Box3()
      .setFromPoints([p.clone().addScaledVector(a, -lead), p.clone().addScaledVector(a, reach + 1)])
      .expandByScalar(R + COLLAR + 0.5)
    const near = boxes.flatMap((b, i) => (b.intersectsBox(zone) ? [i] : []))
    const surfaceAt = (side: Vector3, radial: number): number => {
      const s = firstHit(p.clone().addScaledVector(side, radial).addScaledVector(a, -lead), a, near)
      // Fallback: the face's plane through the opening.
      const plane = (radial * side.dot(n)) / Math.max(-a.dot(n), 0.2)
      return s !== null && Math.abs(s - lead) <= reach + COLLAR + 0.5 ? s - lead : plane
    }
    const sides: Vector3[] = []
    const rim: number[] = []
    const rimOut: number[] = []
    for (let k = 0; k < SEGMENTS; k++) {
      const phi = (2 * Math.PI * k) / SEGMENTS
      const side = u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(v, Math.sin(phi))
      sides.push(side)
      rim.push(surfaceAt(side, R))
      rimOut.push(surfaceAt(side, R + COLLAR))
    }
    const collarIn = sides.map((side, k) => vertex(p.clone().addScaledVector(side, R).addScaledVector(a, rim[k] + COLLAR_DEPTH), n, 1))
    const collarOut = sides.map((side, k) =>
      vertex(p.clone().addScaledVector(side, R + COLLAR).addScaledVector(a, rimOut[k] + COLLAR_DEPTH), n, 1),
    )
    for (let k = 0; k < SEGMENTS; k++) {
      const k1 = (k + 1) % SEGMENTS
      index.push(collarIn[k], collarIn[k1], collarOut[k1], collarIn[k], collarOut[k1], collarOut[k])
    }

    // Depth: halfway through when the hole goes right through, at most
    // MAX_DEPTH, and short of any other hole's bore: a lining running across
    // another bore shows inside it as odd bands and crescents.
    const exit = firstHit(p.clone().addScaledVector(a, 0.3), a, null, 0.05)
    const through = exit === null ? 2 * MAX_DEPTH : exit + 0.3
    const clear = clearDepth(h, holes, p, a, sides, R)
    const depth = Math.max(Math.min(MAX_DEPTH, through / 2 - 0.05, clear), Math.max(...rim) + 0.5)

    // Tube: rings at set distances below the rim, then the bottom.
    const steps = [...SHADE.map(([d]) => d), Infinity]
    const rings = steps.map((d, j) =>
      sides.map((side, k) => {
        // The rim ring sits a hair above the surface: any lower and the
        // background shows through the slit between surface and lining.
        const z = Math.min(rim[k] + d, depth) - (j === 0 ? 0.01 : 0)
        const at = p.clone().addScaledVector(side, R).addScaledVector(a, z)
        return vertex(at, side.clone().negate(), shadeAt(z - rim[k]))
      }),
    )
    for (let j = 0; j + 1 < rings.length; j++) {
      for (let k = 0; k < SEGMENTS; k++) {
        const k1 = (k + 1) % SEGMENTS
        const [A, B, C, D] = [rings[j][k], rings[j][k1], rings[j + 1][k1], rings[j + 1][k]]
        index.push(A, C, B, A, D, C)
      }
    }

    // Cap, facing the opening.
    const back = a.clone().negate()
    const centre = vertex(p.clone().addScaledVector(a, depth), back, CAP_SHADE)
    const edge = sides.map((side) => vertex(p.clone().addScaledVector(side, R).addScaledVector(a, depth), back, CAP_SHADE))
    for (let k = 0; k < SEGMENTS; k++) index.push(centre, edge[(k + 1) % SEGMENTS], edge[k])
  }

  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(index)
  return g
}
