// Binds a build to three.js objects: one visual per placed part, the parts
// tray mat, orange hole highlights and dashed insertion guides. Every frame
// `sync` turns the player's step progress into poses. Toy-agnostic.
import {
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineDashedMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Shape,
  type Material,
} from 'three'
import type { Build, Colorway, PartType } from '../kit'
import { add, scale, unionBox, type Box3 } from '../math'
import { shadowCatcher } from '../Viewer'
import type { PartVisual, VisualFactory } from '../visuals'
import { partProgress, type BuildPlayer } from './BuildPlayer'
import { computeConnections, highlightedHoles, type Connections } from './connections'
import { approachPoint, poseAt, type PathSpec } from './path'
import { layoutTray, MAT_TOP, type TrayLayout } from './tray'

export const GUIDE_COLOR = '#ff7a2f'

export interface SyncOptions {
  /** Show orange holes and dashed guides for the active step. */
  hints: boolean
  /** Show the parts mat. */
  mat: boolean
}

function roundedRect(w: number, d: number, r: number): Shape {
  const s = new Shape()
  const x = -w / 2
  const y = -d / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + d - r)
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
  s.lineTo(x + r, y + d)
  s.quadraticCurveTo(x, y + d, x, y + d - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

export class AssemblyView {
  readonly root = new Group()
  private readonly factory: VisualFactory
  private readonly types: Readonly<Record<string, PartType>>
  private build: Build | null = null
  private visuals = new Map<string, PartVisual>()
  private specs = new Map<string, PathSpec>()
  private orders: number[] = []
  private conn: Connections | null = null
  private tray: TrayLayout | null = null
  private mat: Mesh | null = null
  private readonly guides: LineSegments
  private guideKey = ''
  private litKey = ''

  constructor(factory: VisualFactory, types: Readonly<Record<string, PartType>>) {
    this.factory = factory
    this.types = types
    this.root.name = 'assembly'
    this.guides = new LineSegments(
      new BufferGeometry(),
      new LineDashedMaterial({
        color: GUIDE_COLOR,
        dashSize: 1.4,
        gapSize: 1.1,
        depthTest: false,
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      }),
    )
    this.guides.renderOrder = 10
    this.guides.frustumCulled = false
    this.root.add(this.guides)
  }

  get current(): Build | null {
    return this.build
  }

  get connections(): Connections | null {
    return this.conn
  }

  /** Final build bounds. */
  get buildBounds(): Box3 {
    return this.tray?.buildBounds ?? { min: [0, 0, 0], max: [0, 0, 0] }
  }

  /**
   * A part of any type, outside the build, in the current colourway or a
   * block in `colorway`'s: for games that bring in more parts (Balance
   * Tower's falling blocks). The caller adds it to the scene, and removes and
   * disposes it when done.
   */
  createPart(type: string, colorway?: Colorway): PartVisual {
    const t = this.types[type]
    if (!t) throw new Error(`Unknown part type ${type}`)
    return this.factory.create(t, colorway)
  }

  /** Build plus parts mat: what the camera frames while building. */
  get workBounds(): Box3 {
    if (!this.tray) return this.buildBounds
    return unionBox(this.tray.buildBounds, this.tray.mat)
  }

  load(build: Build): void {
    this.unload()
    this.build = build
    const tray = layoutTray(build.parts, this.types)
    this.tray = tray
    this.conn = computeConnections(build.parts, this.types)

    this.orders = new Array(build.steps.length + 1).fill(1)
    for (const p of build.parts) this.orders[p.step] = Math.max(this.orders[p.step], p.order + 1)

    for (const p of build.parts) {
      const type = this.types[p.type]
      const v = this.factory.create(type)
      v.object.name = p.id
      this.visuals.set(p.id, v)
      this.root.add(v.object)
      this.specs.set(p.id, {
        tray: tray.slots.get(p.id)!,
        final: p.pose,
        enterDir: p.enterDir,
        approach: p.approach,
        spinAxis: type.kind === 'wheel' ? [0, 1, 0] : undefined,
      })
    }

    const m = tray.mat
    const w = m.max[0] - m.min[0]
    const d = m.max[2] - m.min[2]
    const geo = new ExtrudeGeometry(roundedRect(w, d, 4), { depth: MAT_TOP, bevelEnabled: false, curveSegments: 6 })
    geo.rotateX(-Math.PI / 2)
    // Flat colour plus a shadow layer, like the studio floor.
    const mat = new Mesh(geo, new MeshBasicMaterial({ color: '#e9dccb', toneMapped: false }))
    mat.position.set((m.min[0] + m.max[0]) / 2, 0, (m.min[2] + m.max[2]) / 2)
    mat.name = 'tray-mat'
    const matShadows = new Mesh(geo, shadowCatcher(0.24))
    matShadows.receiveShadow = true
    mat.add(matShadows)
    this.mat = mat
    this.root.add(mat)
    this.guideKey = ''
    this.litKey = ''
  }

  unload(): void {
    for (const v of this.visuals.values()) {
      this.root.remove(v.object)
      v.dispose?.()
    }
    this.visuals.clear()
    this.specs.clear()
    if (this.mat) {
      this.root.remove(this.mat)
      this.mat.geometry.dispose()
      ;(this.mat.material as Material).dispose()
      ;((this.mat.children[0] as Mesh).material as Material).dispose()
      this.mat = null
    }
    this.setGuides([])
    this.build = null
    this.conn = null
    this.tray = null
  }

  /** Put every part where the player says. Call each frame while animating. */
  sync(player: BuildPlayer, opts: SyncOptions): void {
    const build = this.build
    if (!build) return
    for (const p of build.parts) {
      const v = this.visuals.get(p.id)!
      const sp = player.stepProgress(p.step)
      const pose = poseAt(this.specs.get(p.id)!, partProgress(sp, p.order, this.orders[p.step]))
      v.object.position.set(pose.pos[0], pose.pos[1], pose.pos[2])
      v.object.quaternion.set(pose.quat[0], pose.quat[1], pose.quat[2], pose.quat[3])
    }
    if (this.mat) this.mat.visible = opts.mat

    const active = player.activeStep
    const show = opts.hints && active > 0 && player.stepProgress(active) > 0
    this.applyHighlights(show ? active : 0)
    this.applyGuides(show ? active : 0)
  }

  private applyHighlights(step: number): void {
    const key = String(step)
    if (key === this.litKey || !this.conn) return
    this.litKey = key
    const lit = step > 0 ? highlightedHoles(this.conn, step) : new Set<string>()
    const byBlock = new Map<string, Set<string>>()
    for (const k of lit) {
      const i = k.indexOf(':')
      const block = k.slice(0, i)
      if (!byBlock.has(block)) byBlock.set(block, new Set())
      byBlock.get(block)!.add(k.slice(i + 1))
    }
    const none = new Set<string>()
    for (const [id, v] of this.visuals) v.setHighlighted?.(byBlock.get(id) ?? none)
  }

  private applyGuides(step: number): void {
    const key = String(step)
    if (key === this.guideKey || !this.build) return
    this.guideKey = key
    const segs: number[] = []
    const conn = this.conn
    if (step > 0 && conn) {
      // Like the booklet: dashed lines along every connection made in this step.
      const holes = new Map(conn.holes.map((h) => [`${h.block}:${h.hole}`, h]))
      const seen = new Set<string>()
      for (const seat of conn.seats) {
        if (seat.step !== step) continue
        const h = holes.get(`${seat.block}:${seat.hole}`)!
        const k = h.pos.map((v) => Math.round(v * 2)).join(',')
        if (seen.has(k)) continue
        seen.add(k)
        segs.push(...add(h.pos, scale(h.axis, 5)), ...add(h.pos, scale(h.axis, -13)))
      }
      const parts = new Map(this.build.parts.map((p) => [p.id, p]))
      for (const m of conn.mounts) {
        const wheel = parts.get(m.wheel)!
        if (wheel.step !== step) continue
        const peg = parts.get(m.peg)!
        segs.push(...peg.pose.pos, ...add(approachPoint(this.specs.get(wheel.id)!), scale(wheel.enterDir, 3)))
      }
    }
    this.setGuides(segs)
  }

  private setGuides(segs: number[]): void {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(segs, 3))
    this.guides.geometry.dispose()
    this.guides.geometry = g
    if (segs.length) this.guides.computeLineDistances()
    this.guides.visible = segs.length > 0
  }

  dispose(): void {
    this.unload()
    this.guides.geometry.dispose()
    ;(this.guides.material as LineDashedMaterial).dispose()
  }
}
