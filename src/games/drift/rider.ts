// The drift game's rider: a gingerbread-man cookie, cut out of a flat sheet of
// dough like the real thing (a bevelled slab with the classic silhouette),
// with white icing piped round its outline, chocolate-chip eyes, an icing
// smile, gumdrop buttons and zigzags at the wrists and ankles. It sits on the
// build "folded" at the hips, legs along the seat, and holds the handles. It
// leans into the turns, wobbles after a crash and cheers when a lap is done.
//
// Rider space: origin where the rider sits on the seat, +x the way it faces,
// +y up, +z to its right. All sizes in cm, like the engine.
import {
  CanvasTexture,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import { rng } from './track'

export interface RiderSeat {
  /** Where the rider sits, build-local cm (y is found by looking down onto the build when left out). */
  readonly seat: readonly [number, number] | readonly [number, number, number]
  /** Where its hands hold on, build-local cm: one point for both hands (spread across), or one per hand. */
  readonly hands: readonly (readonly [number, number, number])[]
}

type P2 = readonly [number, number]

/** Thickness of the dough sheet and its rounded edge, cm. */
const DEPTH = 2.6
const BEVEL = 0.8
/** Where a flat face of a piece is, from its middle. */
const FACE = DEPTH / 2 + BEVEL
const ICING_R = 0.42
const Y = new Vector3(0, 1, 0)
/** Arm length as modelled; arms stretch from 9 to 21 cm to reach a handle. */
const ARM = 12
const ARM_HALF_W = 2.5

/** Baked-biscuit look: a warm base with darker freckles and paler patches. */
function biscuit(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  const r = rng(7)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 260; i++) {
    const dark = r() < 0.7
    g.fillStyle = dark ? `rgba(110, 60, 20, ${0.08 + r() * 0.18})` : `rgba(255, 236, 200, ${0.2 + r() * 0.3})`
    g.beginPath()
    g.ellipse(r() * 128, r() * 128, 0.6 + r() * 2.2, 0.5 + r() * 1.6, r() * 3, 0, Math.PI * 2)
    g.fill()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = RepeatWrapping
  t.wrapT = RepeatWrapping
  // Extruded shapes get UVs in cm: one texture tile per 14 cm.
  t.repeat.set(1 / 14, 1 / 14)
  return t
}

/** A smooth closed outline through the control points, counter-clockwise. */
function outline(ctrl: readonly P2[], n: number): P2[] {
  const curve = new CatmullRomCurve3(
    ctrl.map(([u, v]) => new Vector3(u, v, 0)),
    true,
    'centripetal',
  )
  const pts: P2[] = curve.getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.y])
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]]
    area += a[0] * b[1] - b[0] * a[1]
  }
  return area < 0 ? pts.reverse() : pts
}

/** The outline moved inwards by d (for a counter-clockwise outline). */
function inset(pts: readonly P2[], d: number): P2[] {
  const n = pts.length
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n]
    const b = pts[(i + 1) % n]
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    return [p[0] - (ty / l) * d, p[1] + (tx / l) * d] as const
  })
}

/** A rounded stub (arm or leg) along +v from 0 to len, half-width w. */
function stub(len: number, w: number): P2[] {
  return outline(
    [
      [-w, 0.6],
      [-w * 0.6, 0],
      [w * 0.6, 0],
      [w, 0.6],
      [w * 1.02, len * 0.55],
      [w * 0.95, len - w],
      [w * 0.55, len - 0.15],
      [0, len + 0.1],
      [-w * 0.55, len - 0.15],
      [-w * 0.95, len - w],
      [-w * 1.02, len * 0.55],
    ],
    48,
  )
}

/** Head and body in one piece: a big round head on a small body (u across, v up). */
function bodyOutline(): P2[] {
  const head: P2 = [0, 23.5]
  const R = 8.6
  const ctrl: P2[] = [
    [4.6, 0],
    [6.3, 1.4],
    [6.8, 6.5],
    [6.1, 11.5],
    [4.4, 14.2],
    [2.9, 15.4],
  ]
  // Over the top of the head, from the right of the neck to the left.
  const a0 = Math.atan2(15.6 - head[1], 3.2)
  for (let i = 1; i < 12; i++) {
    const a = a0 + ((Math.PI - 2 * a0) * i) / 12
    ctrl.push([head[0] + Math.cos(a) * R, head[1] + Math.sin(a) * R])
  }
  ctrl.push([-2.9, 15.4], [-4.4, 14.2], [-6.1, 11.5], [-6.8, 6.5], [-6.3, 1.4], [-4.6, 0])
  return outline(ctrl, 120)
}

export class Rider {
  readonly group = new Group()
  private readonly upper = new Group()
  private readonly arms: { pivot: Group; rest: Vector3; side: number; piece: Group; cuff: Group }[] = []
  private readonly geos: BufferGeometry[] = []
  private readonly mats: Material[] = []
  private readonly tex = biscuit()
  private readonly cookie: Material
  private readonly icing: Material
  private lean = 0
  private wobble = 0
  private cheer = 0
  private time = 0

  /**
   * `hands`: where each hand holds on, in rider space. The arms reach for
   * them (as far as they go).
   */
  constructor(hands: readonly Vector3[]) {
    this.group.name = 'drift-rider'
    this.cookie = this.mat(new MeshStandardMaterial({ color: '#c0713a', map: this.tex, roughness: 0.8 }))
    this.icing = this.mat(new MeshStandardMaterial({ color: '#fffaf2', roughness: 0.38 }))
    const choc = this.mat(new MeshStandardMaterial({ color: '#3a2213', roughness: 0.3 }))
    const blush = this.mat(new MeshStandardMaterial({ color: '#f08c8c', roughness: 0.6 }))
    const gum = ['#e2453a', '#3fae4f', '#f2c14e'].map((color) => this.mat(new MeshStandardMaterial({ color, roughness: 0.25 })))

    // The legs stay on the seat; everything above the hips leans.
    this.group.add(this.upper)

    // Head and body: the cookie stands up, its front face towards +x.
    // Piece space (u, v, w) → rider (-w… ): turned so w (the thickness) is +x.
    const body = this.piece(bodyOutline(), this.upper)
    body.rotation.y = Math.PI / 2
    body.position.y = BEVEL
    // Face and buttons, on the front face (piece +w).
    for (const side of [-1, 1]) {
      const eye = this.add(new SphereGeometry(1, 14, 10), choc, body)
      eye.position.set(side * 3.1, 25, FACE)
      eye.scale.set(1.25, 1.5, 0.55)
      const glint = this.add(new SphereGeometry(0.4, 8, 6), this.icing, body)
      glint.position.set(side * 3.1 - 0.4, 25.6, FACE + 0.5)
      const cheek = this.add(new SphereGeometry(1, 12, 8), blush, body)
      cheek.position.set(side * 5.3, 21.8, FACE)
      cheek.scale.set(1.5, 1.1, 0.3)
    }
    this.pipe(
      Array.from({ length: 9 }, (_, i) => {
        const a = -1 + (2 * i) / 8
        return new Vector3(a * 3.4, 21 - Math.cos(a * 1.15) * 1.8, FACE)
      }),
      0.5,
      body,
    )
    ;[11, 7.5, 4].forEach((v, i) => {
      const b = this.add(new SphereGeometry(1, 14, 10), gum[i], body)
      b.position.set(0, v, FACE + 0.2)
      b.scale.set(1.45, 1.35, 0.9)
    })

    // Legs: the cookie is folded at the hips, legs flat along the seat.
    // Piece u across, v along the leg (→ +x), w up.
    for (const side of [-1, 1]) {
      const leg = this.piece(stub(13, 2.6), this.group)
      leg.rotation.set(-Math.PI / 2, 0, -Math.PI / 2)
      leg.position.set(-0.5, FACE, side * 3.5)
      this.zigzag(leg, 9.5, 2.1, [FACE])
    }

    // Arms: flat stubs from the shoulders towards the handles. Built along +y
    // in the pivot's frame, its thickness along x (so pointing forward, the
    // flat face looks up); the pivot turns them and update() stretches them.
    for (const side of [-1, 1]) {
      const pivot = new Group()
      pivot.position.set(0, 12.6, side * 5.4)
      this.upper.add(pivot)
      const piece = this.piece(stub(ARM, ARM_HALF_W), pivot)
      piece.rotation.y = Math.PI / 2
      const cuff = new Group()
      cuff.rotation.y = Math.PI / 2
      pivot.add(cuff)
      this.zigzag(cuff, 0, ARM_HALF_W - 0.4, [FACE, -FACE])
      const target = hands.length === 1 ? hands[0].clone().add(new Vector3(0, 0, side * 6)) : hands[side < 0 ? 0 : 1].clone()
      this.arms.push({ pivot, rest: target, side, piece, cuff })
    }
  }

  private mat<M extends Material>(m: M): M {
    this.mats.push(m)
    return m
  }

  private add(geo: BufferGeometry, mat: Material, parent: Object3D): Mesh {
    this.geos.push(geo)
    const m = new Mesh(geo, mat)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  /**
   * A cut-out piece of dough in piece space: the outline in (u, v), the
   * thickness along w, icing piped just inside the edge on both faces.
   */
  private piece(pts: readonly P2[], parent: Object3D): Group {
    const g = new Group()
    parent.add(g)
    const shape = new Shape(pts.map(([u, v]) => new Vector2(u, v)))
    const geo = new ExtrudeGeometry(shape, {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 3,
      curveSegments: 6,
    })
    geo.translate(0, 0, -DEPTH / 2)
    this.add(geo, this.cookie, g)
    const ring = inset(pts, 1.15)
    for (const w of [FACE, -FACE]) this.pipe(ring.map(([u, v]) => new Vector3(u, v, w)), ICING_R, g, true)
    return g
  }

  /** A piped line of icing through the points. */
  private pipe(points: Vector3[], radius: number, parent: Object3D, closed = false): Mesh {
    const curve = new CatmullRomCurve3(points, closed)
    const m = this.add(new TubeGeometry(curve, points.length * 4, radius, 6, closed), this.icing, parent)
    m.castShadow = false
    return m
  }

  /** An icing zigzag across a stub at v, half-width w, on the given faces. */
  private zigzag(parent: Object3D, v: number, w: number, faces: readonly number[]): void {
    for (const face of faces) {
      const pts = Array.from({ length: 7 }, (_, i) => new Vector3(-w + (2 * w * i) / 6, v + (i % 2 ? 0.75 : -0.75), face))
      this.pipe(pts, ICING_R, parent)
    }
  }

  crashed(): void {
    this.wobble = 1
  }

  cheered(): void {
    this.cheer = 1.1
  }

  /** steer: -1 right .. 1 left, as the game's input; speed in cm/s. */
  update(dt: number, steer: number, speed: number): void {
    this.time += dt
    // Lean into the turn (left is -z), more at speed.
    const want = -steer * 0.22 * Math.min(1, speed / 150)
    this.lean += (want - this.lean) * (1 - Math.exp(-6 * dt))
    this.wobble = Math.max(0, this.wobble - dt * 1.4)
    this.cheer = Math.max(0, this.cheer - dt)
    const wob = Math.sin(this.time * 22) * 0.14 * this.wobble
    const up = Math.min(1, this.cheer * 3)
    // Leaning forward to the handles; sitting up to cheer.
    this.upper.rotation.set(this.lean + wob, 0, -0.16 * (1 - up) - 0.04 * Math.min(1, speed / 200) + wob * 0.5)
    // A little bounce as the wheels roll.
    this.upper.position.y = Math.abs(Math.sin(this.time * 9)) * 0.35 * Math.min(1, speed / 150)

    // Arms: hold on, or both up in the air for a cheer.
    for (const a of this.arms) {
      const shoulder = a.pivot.position.clone().applyEuler(this.upper.rotation).add(this.upper.position)
      const hold = a.rest.clone().sub(shoulder)
      const reach = Math.min(21, Math.max(9, hold.length() - 1.5)) * (1 - up) + ARM * up
      a.piece.scale.y = reach / ARM
      a.cuff.position.y = reach - 3.2
      const cheer = new Vector3(0.15, 1, a.side * 0.45).normalize()
      const wave = Math.sin(this.time * 14 + a.side) * 0.12 * up
      const dir = hold.normalize().multiplyScalar(1 - up).add(cheer.multiplyScalar(up)).normalize()
      dir.z += wave
      // Into the upper body's frame.
      dir.applyQuaternion(this.upper.quaternion.clone().invert()).normalize()
      a.pivot.quaternion.setFromUnitVectors(Y, dir)
    }
  }

  dispose(): void {
    this.group.removeFromParent()
    for (const g of this.geos) g.dispose()
    for (const m of this.mats) m.dispose()
    this.tex.dispose()
  }
}
