// The drift game's rider: a gingerbread-cookie toddler sitting on the build,
// holding its handles. Procedural like the rest of the room: puffy cookie
// shapes (flattened front to back, as a cookie is), icing piped on as tubes,
// chocolate-chip eyes and gumdrop buttons. It leans into the turns, wobbles
// after a crash and cheers when a lap is done.
//
// Rider space: origin where the rider sits on the seat, +x the way it faces,
// +y up, +z to its right. All sizes in cm, like the engine.
import {
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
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
  return t
}

const Y = new Vector3(0, 1, 0)
/** Arm length as modelled; arms stretch from 9 to 21 cm to reach a handle. */
const ARM = 12

/** Ellipsoid centre and radii; `front` gives a point on its +x face at (y, z). */
interface Blob {
  c: Vector3
  r: Vector3
}

function onFront(b: Blob, y: number, z: number, out = 0.25): Vector3 {
  const k = 1 - ((y - b.c.y) / b.r.y) ** 2 - ((z - b.c.z) / b.r.z) ** 2
  return new Vector3(b.c.x + b.r.x * Math.sqrt(Math.max(0, k)) + out, y, z)
}

export class Rider {
  readonly group = new Group()
  private readonly upper = new Group()
  private readonly arms: { pivot: Group; rest: Vector3; side: number; arm: Mesh; hand: Mesh; cuff: Mesh }[] = []
  private readonly geos: BufferGeometry[] = []
  private readonly mats: Material[] = []
  private readonly tex = biscuit()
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
    const cookie = this.mat(new MeshStandardMaterial({ color: '#c0713a', map: this.tex, roughness: 0.78 }))
    const icing = this.mat(new MeshStandardMaterial({ color: '#fffaf2', roughness: 0.38 }))
    const choc = this.mat(new MeshStandardMaterial({ color: '#3a2213', roughness: 0.3 }))
    const blush = this.mat(new MeshStandardMaterial({ color: '#f08c8c', roughness: 0.6 }))
    const gum = ['#e2453a', '#3fae4f', '#f2c14e'].map((color) => this.mat(new MeshStandardMaterial({ color, roughness: 0.25 })))

    // The legs stay on the seat; everything above the hips leans.
    this.group.add(this.upper)

    // Torso and head: big round head on a small body, toddler-style.
    const torso: Blob = { c: new Vector3(0, 9, 0), r: new Vector3(5.2, 9.5, 7.6) }
    const head: Blob = { c: new Vector3(0.4, 26.5, 0), r: new Vector3(6.6, 9.2, 9.8) }
    this.blob(torso, cookie, this.upper)
    this.blob(head, cookie, this.upper)

    // Legs straight out along the seat, feet up.
    for (const side of [-1, 1]) {
      const hip = new Vector3(1.5, 3.4, side * 4.2)
      const foot = new Vector3(14.5, 3.6, side * 4.8)
      this.limb(hip, foot, 3.3, cookie, this.group)
      const f = this.add(new SphereGeometry(1, 16, 12), cookie, this.group)
      f.scale.set(2.6, 3.6, 3.3)
      f.position.copy(foot).add(new Vector3(0.8, 1, 0))
      // Icing zigzag round the ankle.
      this.zigzag(foot.clone().add(new Vector3(-3.2, 0, 0)), new Vector3(1, 0, 0), 3.55, icing, this.group)
    }

    // Arms: from the shoulders towards the handles.
    for (const side of [-1, 1]) {
      const shoulder = new Vector3(0.6, 15, side * 7)
      const pivot = new Group()
      pivot.position.copy(shoulder)
      this.upper.add(pivot)
      // Built along +y, ARM long; the pivot turns it and update() stretches it to the handle.
      const arm = this.add(new CapsuleGeometry(2.6, ARM - 2.6, 4, 12), cookie, pivot)
      const hand = this.add(new SphereGeometry(3, 14, 10), cookie, pivot)
      const cuff = this.zigzag(new Vector3(), Y, 2.85, icing, pivot)
      const target = hands.length === 1 ? hands[0].clone().add(new Vector3(0, 0, side * 6)) : hands[side < 0 ? 0 : 1].clone()
      this.arms.push({ pivot, rest: target, side, arm, hand, cuff })
    }

    // The face, piped on the front of the head.
    for (const side of [-1, 1]) {
      const eye = this.add(new SphereGeometry(1.45, 12, 10), choc, this.upper)
      eye.position.copy(onFront(head, 28.6, side * 3.6, -0.35))
      eye.scale.set(0.6, 1.15, 1)
      const glint = this.add(new SphereGeometry(0.42, 8, 6), icing, this.upper)
      glint.position.copy(onFront(head, 29.3, side * 3.6 - 0.45, 0.35))
      const cheek = this.add(new SphereGeometry(1.7, 12, 8), blush, this.upper)
      cheek.position.copy(onFront(head, 25.2, side * 6.1, -0.5))
      cheek.scale.set(0.35, 0.8, 1)
      // Eyebrows: little icing arcs.
      this.pipe(
        [-1, -0.3, 0.3, 1].map((u) => onFront(head, 31.3 + (1 - u * u) * 0.6, side * 3.6 + u * 1.8, 0.2)),
        0.42,
        icing,
        this.upper,
      )
    }
    // A big smile.
    this.pipe(
      Array.from({ length: 9 }, (_, i) => {
        const a = -1 + (2 * i) / 8
        return onFront(head, 24.4 - Math.cos(a * 1.1) * 2.1, a * 3.8, 0.15)
      }),
      0.55,
      icing,
      this.upper,
    )
    // Icing scallops round the face, and a curl on top (what the camera mostly sees).
    this.pipe(
      Array.from({ length: 48 }, (_, i) => {
        // Just in front of the head's outline, with a wavy (scalloped) edge.
        const a = (i / 48) * Math.PI * 2
        const k = 0.92 + 0.025 * Math.sin(a * 10)
        return new Vector3(
          head.c.x + head.r.x * Math.sqrt(1 - k * k) + 0.15,
          head.c.y + Math.sin(a) * head.r.y * k,
          head.c.z + Math.cos(a) * head.r.z * k,
        )
      }),
      0.45,
      icing,
      this.upper,
      true,
    )
    this.pipe(
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 21) * Math.PI * 3.2
        const rad = 3.6 * (1 - i / 26)
        return new Vector3(head.c.x + Math.cos(a) * rad, head.c.y + head.r.y - 0.3 - (rad * rad) / 30, Math.sin(a) * rad)
      }),
      0.55,
      icing,
      this.upper,
    )
    // Gumdrop buttons down the tummy.
    ;[13.5, 9.5, 5.5].forEach((y, i) => {
      const b = this.add(new SphereGeometry(1.5, 14, 10), gum[i], this.upper)
      b.position.copy(onFront(torso, y, 0, -0.2))
      b.scale.set(0.8, 0.9, 1)
    })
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

  private blob(b: Blob, mat: Material, parent: Object3D): Mesh {
    const m = this.add(new SphereGeometry(1, 32, 24), mat, parent)
    m.position.copy(b.c)
    m.scale.copy(b.r)
    return m
  }

  private limb(a: Vector3, b: Vector3, radius: number, mat: Material, parent: Object3D): Mesh {
    const d = b.clone().sub(a)
    const m = this.add(new CapsuleGeometry(radius, Math.max(0.1, d.length()), 4, 12), mat, parent)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(Y, d.normalize())
    return m
  }

  /** A piped line of icing through the points. */
  private pipe(points: Vector3[], radius: number, mat: Material, parent: Object3D, closed = false): Mesh {
    const curve = new CatmullRomCurve3(points, closed)
    const m = this.add(new TubeGeometry(curve, points.length * 6, radius, 6, closed), mat, parent)
    m.castShadow = false
    return m
  }

  /** Icing zigzag round a limb at `at`, the limb running along `axis`. */
  private zigzag(at: Vector3, axis: Vector3, radius: number, mat: Material, parent: Object3D): Mesh {
    const q = new Quaternion().setFromUnitVectors(Y, axis.clone().normalize())
    const pts = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2
      return new Vector3(Math.cos(a) * radius, i % 2 ? 0.8 : -0.8, Math.sin(a) * radius).applyQuaternion(q).add(at)
    })
    return this.pipe(pts, 0.42, mat, parent, true)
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
      const reach = Math.min(21, Math.max(9, hold.length() - 2.5)) * (1 - up) + ARM * up
      a.arm.scale.y = reach / ARM
      a.arm.position.y = reach / 2
      a.hand.position.y = reach + 0.5
      a.cuff.position.y = reach - 2.4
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
