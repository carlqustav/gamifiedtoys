// Procedural three.js meshes for the MODU parts: soft-edged EPP foam blocks
// with real holes, satin ABS pegs, foam wheels with plastic hubs, and
// twin-wheel swirly casters. Geometry and materials are shared between
// instances; recolouring a colourway only touches the shared materials.
import {
  BackSide,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Colorway, HoleDef, PartType } from '../../engine/kit'
import type { PartVisual, VisualFactory } from '../../engine/visuals'
import { holeAxis } from '../../engine/assembly/connections'
import { foamMaterial } from '../../engine/foam'
import { cutHoles, holeLining, shadeAt } from '../../engine/holes'
import {
  BASE,
  baseUndersideY,
  CASTER_STEM,
  PEG_COLLAR_RADIUS,
  PEG_RADIUS,
  WHEEL_RADIUS,
  WHEEL_THICKNESS,
} from './parts'

type P2 = readonly [number, number]

export const HIGHLIGHT = '#ff7a2f'
export const HOLE_RADIUS = 1.65

/** Replace polygon corners by circular fillets. radii[i] applies to points[i]. */
export function filletPolygon(points: readonly P2[], radii: readonly number[], segments = 5): P2[] {
  const out: P2[] = []
  const n = points.length
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const r = radii[i] ?? 0
    if (r <= 0) {
      out.push(p)
      continue
    }
    const a = points[(i + n - 1) % n]
    const b = points[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const u: P2 = [(a[0] - p[0]) / la, (a[1] - p[1]) / la]
    const v: P2 = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb]
    const phi = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])))
    if (phi > Math.PI - 1e-3 || phi < 1e-3) {
      out.push(p)
      continue
    }
    let t = r / Math.tan(phi / 2)
    t = Math.min(t, la * 0.5, lb * 0.5)
    const rr = t * Math.tan(phi / 2)
    const t1: P2 = [p[0] + u[0] * t, p[1] + u[1] * t]
    const t2: P2 = [p[0] + v[0] * t, p[1] + v[1] * t]
    const wx = u[0] + v[0]
    const wy = u[1] + v[1]
    const wl = Math.hypot(wx, wy)
    const d = rr / Math.sin(phi / 2)
    const c: P2 = [p[0] + (wx / wl) * d, p[1] + (wy / wl) * d]
    const a1 = Math.atan2(t1[1] - c[1], t1[0] - c[0])
    let da = Math.atan2(t2[1] - c[1], t2[0] - c[0]) - a1
    while (da > Math.PI) da -= 2 * Math.PI
    while (da < -Math.PI) da += 2 * Math.PI
    for (let s = 0; s <= segments; s++) {
      const ang = a1 + (da * s) / segments
      out.push([c[0] + Math.cos(ang) * rr, c[1] + Math.sin(ang) * rr])
    }
  }
  return out
}

/** Smooth shading across fillets and curves; big flat faces stay flat (area weighting). */
function smooth(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const merged = mergeVertices(g, 1e-3)
  merged.computeVertexNormals()
  g.dispose()
  return merged
}

/** Extrude a profile (x, y) along z, centred, with rounded cap edges. */
function extrudeProfile(points: readonly P2[], depth: number, bevel: number): BufferGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)))
  const inner = depth - 2 * bevel
  const g = new ExtrudeGeometry(shape, {
    depth: inner,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 1,
    steps: 1,
  })
  g.translate(0, 0, -inner / 2)
  return smooth(g)
}

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] => {
  const pts: P2[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return pts
}

/** Smallest corner radius of a bevelled profile (cm): above every bevel. */
const CONVEX = 1.8

/** Width of the ramp from a wing down into the curved middle (cm): it ends
 *  short of the collars of the holes at x = ±10. */
const BASE_RAMP = 2.5

export function baseProfile(): P2[] {
  const { length, height, wingThickness, plateauHalf } = BASE
  const L = length / 2
  const top = height / 2
  const wing = top - wingThickness
  const ph = plateauHalf
  // The underside: the wing, then a parabolic ramp down into the rocker
  // curve. A sharp 1.5 cm step left no room for a convex fillet wider than the
  // cap bevel, and the bevel folded there into spikes. The ramp's convex bend
  // is about 2 cm across and meets the curve tangent; its corner at the wing
  // is concave, where the bevel cannot fold.
  const ease = (t: number) => 1 - (1 - t) * (1 - t)
  const under = (x: number): number => {
    const u = (ph - Math.abs(x)) / BASE_RAMP
    if (u <= 0) return wing
    const curve = baseUndersideY(x)
    return u >= 1 ? curve : wing + (curve - wing) * ease(u)
  }
  const xs: number[] = []
  for (let x = ph; x > ph - BASE_RAMP + 1e-9; x -= 0.125) xs.push(x)
  const n = 24
  for (let i = 0; i <= n; i++) xs.push(ph - BASE_RAMP - ((2 * (ph - BASE_RAMP)) * i) / n)
  for (let x = -ph + BASE_RAMP - 0.125; x >= -ph - 1e-9; x -= 0.125) xs.push(x)
  const pts: P2[] = [[-L, top], [L, top], [L, wing], ...xs.map((x): P2 => [x, under(x)]), [-L, wing]]
  // Outer corners rounded wider than the cap bevel (1.6), so it can't fold.
  const radii = pts.map((_, i) => (i < 3 || i === pts.length - 1 ? CONVEX : 0))
  return filletPolygon(pts, radii, 5)
}

function roundProfile(): P2[] {
  // D shape in (z, y): flat bottom at y = -5, arc of radius 10 around (0, -5).
  const R = 10
  const f = CONVEX
  const cx = Math.sqrt((R - f) ** 2 - f ** 2)
  const th = Math.atan2(f, cx)
  return [
    [-cx, -5],
    [cx, -5],
    ...arc(cx, -5 + f, f, -Math.PI / 2, th, 6).slice(1),
    ...arc(0, -5, R, th, Math.PI - th, 40).slice(1, -1),
    ...arc(-cx, -5 + f, f, Math.PI - th, (3 * Math.PI) / 2, 6),
  ].slice(0, -1) as P2[]
}

function angleProfile(): P2[] {
  return filletPolygon(
    [
      [-10, -5],
      [10, -5],
      [0, 5],
      [-10, 5],
    ],
    // The sharp toe takes just over its bevel (1.4): a wider fillet there
    // would reach the holes at x = 5.
    [CONVEX, 1.45, CONVEX, CONVEX],
    6,
  )
}

/** Peg from end a (< 0) to end b (> 0) with the collar at 0; grip ribs near each end. */
function pegProfile([a, b]: readonly [number, number]): Vector2[] {
  const r = PEG_RADIUS
  const R = PEG_COLLAR_RADIUS
  const c = 0.55
  // Rib distances from an end: three on long halves, one on short ones.
  const ribs = (half: number) => (half > 5 ? [2, 3.4, 4.8] : [1.4])
  const rib = (y: number): [number, number][] => [
    [r, y - 0.25],
    [r + 0.12, y],
    [r, y + 0.25],
  ]
  const pts: [number, number][] = [
    [0, a],
    [r - 0.4, a],
    [r, a + 0.4],
  ]
  for (const d of ribs(-a)) pts.push(...rib(a + d))
  pts.push([r, -c - 0.3], [R, -c], [R, c], [r, c + 0.3])
  for (const d of ribs(b).reverse()) pts.push(...rib(b - d))
  pts.push([r, b - 0.4], [r - 0.4, b], [0, b])
  return pts.map(([x, y]) => new Vector2(x, y))
}

function wheelFoamProfile(): Vector2[] {
  const R = WHEEL_RADIUS
  const h = WHEEL_THICKNESS / 2
  const hub = 3.3
  const pts: [number, number][] = [
    [hub, h - 0.15],
    [R - 1.3, h],
    ...(arc(R - 1.3, h - 1.3, 1.3, Math.PI / 2, 0, 6).slice(1) as [number, number][]),
    ...(arc(R - 1.3, -h + 1.3, 1.3, 0, -Math.PI / 2, 6) as [number, number][]),
    [hub, -h + 0.15],
  ]
  // Lathe profiles run counter-clockwise (bottom outwards, up, top inwards) so faces point out.
  return pts.reverse().map(([x, y]) => new Vector2(x, y))
}

function wheelHubProfile(): Vector2[] {
  const h = WHEEL_THICKNESS / 2 + 0.25
  const pts: [number, number][] = [
    [PEG_RADIUS + 0.1, -h + 0.3],
    [PEG_RADIUS + 0.4, -h],
    [3.2, -h],
    [3.45, -h + 0.25],
    [3.45, h - 0.25],
    [3.2, h],
    [PEG_RADIUS + 0.4, h],
    [PEG_RADIUS + 0.1, h - 0.3],
  ]
  return pts.map(([x, y]) => new Vector2(x, y))
}

/** Mark on a hole the current step uses: a bright ring, the hole still showing through the middle. */
function markTexture(): CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,0.5)')
  g.addColorStop(0.6, 'rgba(255,255,255,0.62)')
  g.addColorStop(0.82, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.93, 'rgb(255,255,255)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.fill()
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** A wheel hub's bore, seen from inside, shaded darker towards the middle. */
function boreGeometry(radius: number, length: number): BufferGeometry {
  const g = new CylinderGeometry(radius, radius, length, 24, 6, true)
  const p = g.getAttribute('position')
  const shade: number[] = []
  for (let i = 0; i < p.count; i++) {
    const s = shadeAt(length / 2 - Math.abs(p.getY(i)))
    shade.push(s, s, s)
  }
  g.setAttribute('color', new Float32BufferAttribute(shade, 3))
  return g
}

interface Materials {
  foam: MeshStandardMaterial
  /** Inside of the holes: the foam colour, darkened by the lining's vertex colours. */
  lining: MeshStandardMaterial
  plastic: MeshStandardMaterial
  rubber: MeshStandardMaterial
  bore: MeshStandardMaterial
  mark: MeshBasicMaterial
}

/** What every block of one type shares. */
interface BlockAssets {
  geometry: BufferGeometry
  /** The foam material with this block's openings cut out. */
  material: MeshStandardMaterial
  lining: BufferGeometry | null
}

const _m = new Matrix4()
const _q = new Quaternion()
const _v = new Vector3()
const _s = new Vector3()

/** Decal transform for a hole: disc facing the outward normal, stretched into an oval on slanted holes. */
function holeMatrix(h: HoleDef, out: Matrix4): Matrix4 {
  const n = new Vector3(...h.normal).normalize()
  const axis = new Vector3(...holeAxis(h)).normalize()
  const cos = Math.abs(n.dot(axis))
  // Major axis: the drilling direction projected onto the face.
  let x = axis.clone().addScaledVector(n, -axis.dot(n))
  if (x.lengthSq() < 1e-6) x = Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0).cross(n) : new Vector3(1, 0, 0).cross(n)
  x.normalize()
  const y = new Vector3().crossVectors(n, x).normalize()
  out.makeBasis(x, y, n)
  _q.setFromRotationMatrix(out)
  _v.set(...h.pos).addScaledVector(n, 0.07)
  _s.set(HOLE_RADIUS / Math.max(cos, 0.5), HOLE_RADIUS, 1)
  return out.compose(_v, _q, _s)
}

class BlockVisual implements PartVisual {
  readonly object: Group
  /** Orange marks on the holes the current step uses. */
  private readonly marks: InstancedMesh | null
  private readonly holes: readonly HoleDef[]
  private lit = new Set<string>()

  constructor(type: PartType, assets: BlockAssets, mats: Materials, disc: BufferGeometry) {
    this.holes = type.holes
    this.object = new Group()
    this.object.name = type.id
    const body = new Mesh(assets.geometry, assets.material)
    body.castShadow = true
    body.receiveShadow = true
    this.object.add(body)
    if (assets.lining) {
      const lining = new Mesh(assets.lining, mats.lining)
      lining.receiveShadow = true
      this.object.add(lining)
    }
    if (type.holes.length) {
      const marks = new InstancedMesh(disc, mats.mark, type.holes.length)
      marks.instanceMatrix.setUsage(DynamicDrawUsage)
      marks.count = 0
      marks.renderOrder = 1
      marks.frustumCulled = false
      this.object.add(marks)
      this.marks = marks
    } else this.marks = null
  }

  setHighlighted(ids: ReadonlySet<string>): void {
    if (!this.marks) return
    if (ids.size === this.lit.size && [...ids].every((id) => this.lit.has(id))) return
    this.lit = new Set(ids)
    let n = 0
    for (const h of this.holes) if (ids.has(h.id)) this.marks.setMatrixAt(n++, holeMatrix(h, _m))
    this.marks.count = n
    this.marks.instanceMatrix.needsUpdate = true
  }

  dispose(): void {
    this.marks?.dispose()
  }
}

export class ModuMeshFactory implements VisualFactory {
  private readonly geometries = new Map<string, BufferGeometry>()
  private readonly blocks = new Map<string, BlockAssets>()
  /** Blocks made in another colourway than the factory's (see create). */
  private readonly tinted = new Map<string, { material: MeshStandardMaterial; lining: MeshStandardMaterial }>()
  private readonly mats: Materials
  private readonly disc: BufferGeometry
  private readonly markTex: CanvasTexture

  constructor(colorway: Colorway) {
    this.markTex = markTexture()
    this.mats = {
      foam: foamMaterial(),
      // Inside the holes: plain, its depth shading in the vertex colours.
      lining: new MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: 0.8, vertexColors: true }),
      plastic: new MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMapIntensity: 1 }),
      rubber: new MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.65, metalness: 0 }),
      bore: new MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMapIntensity: 1, vertexColors: true, side: BackSide }),
      mark: new MeshBasicMaterial({
        map: this.markTex,
        color: HIGHLIGHT,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      }),
    }
    this.disc = new CircleGeometry(1, 24)
    this.setColorway(colorway)
  }

  setColorway(c: Colorway): void {
    for (const m of [this.mats.foam, this.mats.lining, ...[...this.blocks.values()].map((b) => b.material)]) m.color.set(c.block)
    this.mats.plastic.color.set(c.accent)
    this.mats.bore.color.set(c.accent)
  }

  private block(type: PartType): BlockAssets {
    let b = this.blocks.get(type.id)
    if (!b) {
      const geometry = blockGeometry(type.id)
      b = {
        geometry,
        material: cutHoles(this.mats.foam, type.holes, HOLE_RADIUS, type.id),
        lining: type.holes.length ? holeLining(geometry, type.holes, HOLE_RADIUS) : null,
      }
      this.blocks.set(type.id, b)
    }
    return b
  }

  private geometry(id: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geometries.get(id)
    if (!g) {
      g = make()
      this.geometries.set(id, g)
    }
    return g
  }

  /**
   * A block's materials in a foam colour of its own: kept apart from the
   * factory's, so setColorway never recolours them.
   */
  private tint(type: PartType, color: string): { material: MeshStandardMaterial; lining: MeshStandardMaterial } {
    const key = `${color}|${type.id}`
    let t = this.tinted.get(key)
    if (!t) {
      const material = cutHoles(this.mats.foam, type.holes, HOLE_RADIUS, type.id)
      material.color.set(color)
      const lining = this.mats.lining.clone()
      lining.color.set(color)
      t = { material, lining }
      this.tinted.set(key, t)
    }
    return t
  }

  create(type: PartType, colorway?: Colorway): PartVisual {
    switch (type.kind) {
      case 'block': {
        const assets = this.block(type)
        if (!colorway) return new BlockVisual(type, assets, this.mats, this.disc)
        const t = this.tint(type, colorway.block)
        return new BlockVisual(type, { ...assets, material: t.material }, { ...this.mats, lining: t.lining }, this.disc)
      }
      case 'peg': {
        const geo = this.geometry(type.id, () => new LatheGeometry(pegProfile(type.span ?? [-5, 5]), 28))
        const mesh = new Mesh(geo, this.mats.plastic)
        mesh.castShadow = true
        mesh.receiveShadow = true
        const g = new Group()
        g.name = type.id
        g.add(mesh)
        return { object: g }
      }
      case 'wheel':
        return { object: this.wheel() }
      case 'caster':
        return { object: this.caster() }
    }
  }

  private wheel(): Group {
    const g = new Group()
    g.name = 'foamWheel'
    const foam = new Mesh(
      this.geometry('wheelFoam', () => smoothLathe(wheelFoamProfile(), 48)),
      this.mats.foam,
    )
    const hub = new Mesh(this.geometry('wheelHub', () => smoothLathe(wheelHubProfile(), 32)), this.mats.plastic)
    const bore = new Mesh(this.geometry('wheelBore', () => boreGeometry(PEG_RADIUS + 0.1, WHEEL_THICKNESS + 0.3)), this.mats.bore)
    for (const m of [foam, hub, bore]) {
      m.castShadow = true
      m.receiveShadow = true
      g.add(m)
    }
    return g
  }

  private caster(): Group {
    const g = new Group()
    g.name = 'swirlyWheel'
    const stem = new Mesh(this.geometry('casterStem', () => new CylinderGeometry(1.3, 1.3, CASTER_STEM, 20)), this.mats.plastic)
    stem.position.y = CASTER_STEM / 2
    const plate = new Mesh(
      this.geometry('casterPlate', () => smoothLathe(
        [
          [0, -1.25],
          [2.4, -1.25],
          [3.2, -1.0],
          [3.6, -0.7],
          [3.6, -0.3],
          [3.3, 0],
          [0, 0],
        ].map(([x, y]) => new Vector2(x, y)),
        32,
      )),
      this.mats.plastic,
    )
    const fork = new Mesh(
      this.geometry('casterFork', () => new RoundedBoxGeometry(4.6, 3.4, 3.2, 2, 0.6)),
      this.mats.rubber,
    )
    fork.position.set(0, -2.7, 0.5)
    g.add(stem, plate, fork)
    const tyre = this.geometry('casterTyre', () => smoothLathe(
      [
        [0.9, -0.65],
        [1.7, -0.65],
        [2.1, -0.3],
        [2.1, 0.3],
        [1.7, 0.65],
        [0.9, 0.65],
      ].map(([x, y]) => new Vector2(x, y)),
      28,
    ))
    const cap = this.geometry('casterCap', () => new CylinderGeometry(1, 1, 0.3, 18))
    for (const sx of [-1, 1]) {
      const w = new Mesh(tyre, this.mats.rubber)
      w.rotation.z = Math.PI / 2
      w.position.set(sx * 1.55, -4.9, 1.1)
      const c = new Mesh(cap, this.mats.plastic)
      c.rotation.z = Math.PI / 2
      c.position.set(sx * 2.25, -4.9, 1.1)
      g.add(w, c)
    }
    g.traverse((o) => {
      if ((o as Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return g
  }

  dispose(): void {
    for (const g of this.geometries.values()) g.dispose()
    this.geometries.clear()
    for (const b of this.blocks.values()) {
      b.geometry.dispose()
      b.material.dispose()
      b.lining?.dispose()
    }
    this.blocks.clear()
    for (const t of this.tinted.values()) {
      t.material.dispose()
      t.lining.dispose()
    }
    this.tinted.clear()
    this.disc.dispose()
    this.markTex.dispose()
    for (const m of Object.values(this.mats) as Material[]) m.dispose()
  }
}

function smoothLathe(points: Vector2[], segments: number): BufferGeometry {
  return smooth(new LatheGeometry(points, segments))
}

export function blockGeometry(id: string): BufferGeometry {
  switch (id) {
    case 'square':
      return new RoundedBoxGeometry(20, 10, 20, 4, 1.5)
    case 'round': {
      const g = extrudeProfile(roundProfile(), 30, 1.4)
      // Profile is (z, y); extrusion along z becomes the block's length along x.
      g.rotateY(Math.PI / 2)
      return g
    }
    case 'angle':
      return extrudeProfile(angleProfile(), 20, 1.4)
    case 'base':
      return extrudeProfile(baseProfile(), BASE.width, 1.6)
    default:
      throw new Error(`Unknown MODU block: ${id}`)
  }
}
