// "Balance Tower" for the Balance Board: the set's spare blocks fall, in all
// of the set's colourways (the board keeps the guide's own), the
// player grabs the board (mouse or finger, anywhere on the view) and drags it
// left and right to catch them, and it rocks on its round block under the
// load. A falling piece drops straight down, with a faint column under it
// showing where it will land. The room is the same phone-sized one on every
// screen; the camera refits it to the view whenever the view changes shape,
// so nothing spills off screen. Runs inside the guide's own viewer (see
// engine/minigame.ts): it takes over the camera, moves and tilts the assembled
// build, adds the pieces and a play mat, and puts all of that back when it
// stops. The rules and the physics are in game.ts.
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import type { Colorway, Lang } from '../../engine/kit'
import type { Minigame, MinigameContext, MinigameDef } from '../../engine/minigame'
import { bestScore, saveScore } from '../../engine/scores'
import type { PartVisual } from '../../engine/visuals'
import { BALANCE_BOARD_BAG, BalanceGame, leftovers, MAT_TOP, PIVOT_Y, ROLL_RADIUS, SPAWN_Y, type BalanceEvent, type Piece } from './game'
import { BalanceHud } from './hud'
import { matToQuat, ORIENTATIONS } from './shapes'
import { BALANCE_TEXT } from './text'

/** Its best score is kept under this id, whichever build it was played on. */
const GAME_ID = 'balance'

/**
 * Balance Tower on a build. `inventory` is the set's parts: the game drops
 * the blocks the build leaves over. Each falls in one of `colorways`, picked
 * at random; without them, in the guide's colourway.
 */
export function balanceMinigame(
  build: string,
  inventory?: Readonly<Record<string, number>>,
  colorways: readonly Colorway[] = [],
): MinigameDef {
  return { id: GAME_ID, build, title: BALANCE_TEXT.title, blurb: BALANCE_TEXT.intro, create: () => new BalanceMinigame(inventory, colorways) }
}

const FOV = 38
/** Half the width of the room the board slides in (cm): made for a phone held upright, and the same everywhere. */
const ARENA_HALF = 72
/** Seen from the front, a little from above. */
const PITCH = (8 * Math.PI) / 180
const Z = new Vector3(0, 0, 1)
/** How the parts are turned, as three.js quaternions. */
const TURNS = ORIENTATIONS.map((m) => new Quaternion(...matToQuat(m)))
/** A lost piece shrinks away over this long (s). */
const SHRINK = 0.25

type Stage = 'intro' | 'playing' | 'ending' | 'end'

interface Saved {
  fov: number
  camPos: Vector3
  target: Vector3
  controls: { enabled: boolean; damping: boolean; autoRotate: boolean }
  sun: { pos: Vector3; target: Vector3; l: number; r: number; t: number; b: number }
  root: { pos: Vector3; quat: Quaternion }
}

interface View {
  /** Placed where the physics says: in the room, or on the build once fused. */
  readonly holder: Group
  readonly visual: PartVisual
  /** The faint column under it while it falls. */
  column: Mesh | null
}

function castShadows(o: Object3D, on: boolean): void {
  o.traverse((c) => {
    if ((c as Mesh).isMesh) {
      c.castShadow = on
      c.receiveShadow = true
    }
  })
}

/** The drop column's look: a soft teal band, its edges a little stronger. */
function columnTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')!
  const fade = g.createLinearGradient(0, 0, 0, 64)
  // Strongest at the floor end (the bottom of the texture), where it lands.
  fade.addColorStop(0, 'rgba(81,161,161,0.04)')
  fade.addColorStop(1, 'rgba(81,161,161,0.16)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = 'rgba(81,161,161,0.3)'
  g.fillRect(0, 0, 2, 64)
  g.fillRect(62, 0, 2, 64)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

class BalanceMinigame implements Minigame {
  private ctx: MinigameContext | null = null
  private saved: Saved | null = null
  private hud: BalanceHud | null = null
  private game: BalanceGame | null = null
  private stage: Stage = 'intro'
  private unhook: (() => void) | null = null
  private readonly keys = { left: false, right: false }
  /** World-space things: the play mat, pieces in the air or on the floor, their drop columns. */
  private readonly world = new Group()
  /** Pieces that joined the build, in the build's frame. */
  private readonly stackGroup = new Group()
  private readonly views = new Map<number, View>()
  private shrinking: { view: View; t: number }[] = []
  private readonly columnGeo = new PlaneGeometry(1, 1)
  private columnMat: MeshBasicMaterial | null = null
  private mat: Mesh | null = null
  private bag: Readonly<Record<string, number>> = BALANCE_BOARD_BAG
  private endTimer = 0
  private rounds = 0
  private readonly onKeyDown = (e: KeyboardEvent) => this.key(e, true)
  private readonly onKeyUp = (e: KeyboardEvent) => this.key(e, false)
  private readonly onBlur = () => {
    this.keys.left = false
    this.keys.right = false
    this.letGo()
  }
  /** The drag in progress: which pointer, where it grabbed (world x) and where the board was then. */
  private drag: { id: number; grabX: number; boardX: number } | null = null
  private readonly ray = new Raycaster()
  private readonly front = new Plane(new Vector3(0, 0, 1), 0)
  private readonly ndc = new Vector2()
  private readonly hit = new Vector3()
  /** The view's shape the camera was last fitted to. */
  private framedAspect = 0
  private readonly onPointerDown = (e: PointerEvent) => this.grab(e)
  private readonly onPointerMove = (e: PointerEvent) => this.move(e)
  private readonly onPointerUp = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.letGo()
  }

  private readonly inventory: Readonly<Record<string, number>> | undefined
  private readonly colorways: readonly Colorway[]
  /** The colourway the last block fell in: the next one takes another. */
  private lastColor = -1

  constructor(inventory: Readonly<Record<string, number>> | undefined, colorways: readonly Colorway[]) {
    this.inventory = inventory
    this.colorways = colorways
  }

  /** A colourway for the next block, never the same twice in a row. */
  private nextColor(): Colorway | undefined {
    const n = this.colorways.length
    if (!n) return undefined
    let i = Math.floor(Math.random() * n)
    if (n > 1 && i === this.lastColor) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n
    this.lastColor = i
    return this.colorways[i]
  }

  start(ctx: MinigameContext): void {
    this.ctx = ctx
    const { viewer, assembly } = ctx
    if (this.inventory) this.bag = leftovers(this.inventory, ctx.build.parts.map((p) => p.type))
    const c = viewer.controls
    const sc = viewer.sun.shadow.camera
    this.saved = {
      fov: viewer.camera.fov,
      camPos: viewer.camera.position.clone(),
      target: c.target.clone(),
      controls: { enabled: c.enabled, damping: c.enableDamping, autoRotate: c.autoRotate },
      sun: { pos: viewer.sun.position.clone(), target: viewer.sun.target.position.clone(), l: sc.left, r: sc.right, t: sc.top, b: sc.bottom },
      root: { pos: assembly.root.position.clone(), quat: assembly.root.quaternion.clone() },
    }
    c.enabled = false
    c.enableDamping = false
    c.autoRotate = false
    viewer.camera.fov = FOV
    viewer.camera.updateProjectionMatrix()
    this.world.name = 'balance-world'
    this.stackGroup.name = 'balance-stack'
    viewer.add(this.world)
    assembly.root.add(this.stackGroup)
    this.columnMat = new MeshBasicMaterial({ map: columnTexture(), transparent: true, depthWrite: false, toneMapped: false })

    this.hud = new BalanceHud(ctx.hud, ctx.lang, () => ctx.exit())
    window.addEventListener('keydown', this.onKeyDown, true)
    window.addEventListener('keyup', this.onKeyUp, true)
    window.addEventListener('blur', this.onBlur)
    const canvas = viewer.renderer.domElement
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointercancel', this.onPointerUp)
    canvas.style.cursor = 'grab'
    this.unhook = viewer.addHook((dt) => this.frame(dt))
    this.newRound()
    this.stage = 'intro'
    this.hud.intro(() => this.play(), bestScore(GAME_ID))
  }

  setLang(lang: Lang): void {
    this.hud?.setLang(lang)
  }

  stop(): void {
    const ctx = this.ctx
    const s = this.saved
    if (!ctx || !s) return
    this.unhook?.()
    window.removeEventListener('keydown', this.onKeyDown, true)
    window.removeEventListener('keyup', this.onKeyUp, true)
    window.removeEventListener('blur', this.onBlur)
    const canvas = ctx.viewer.renderer.domElement
    canvas.removeEventListener('pointerdown', this.onPointerDown)
    canvas.removeEventListener('pointermove', this.onPointerMove)
    canvas.removeEventListener('pointerup', this.onPointerUp)
    canvas.removeEventListener('pointercancel', this.onPointerUp)
    canvas.style.cursor = ''
    this.drag = null
    this.hud?.dispose()
    this.clearPieces()
    this.disposeMat()
    this.columnGeo.dispose()
    this.columnMat?.map?.dispose()
    this.columnMat?.dispose()
    this.columnMat = null
    const { viewer, assembly } = ctx
    viewer.remove(this.world)
    this.stackGroup.removeFromParent()
    const c = viewer.controls
    c.enabled = s.controls.enabled
    c.enableDamping = s.controls.damping
    c.autoRotate = s.controls.autoRotate
    viewer.camera.fov = s.fov
    viewer.camera.updateProjectionMatrix()
    viewer.camera.position.copy(s.camPos)
    c.target.copy(s.target)
    const sun = viewer.sun
    sun.position.copy(s.sun.pos)
    sun.target.position.copy(s.sun.target)
    const sc = sun.shadow.camera
    sc.left = s.sun.l
    sc.right = s.sun.r
    sc.top = s.sun.t
    sc.bottom = s.sun.b
    sc.updateProjectionMatrix()
    assembly.root.position.copy(s.root.pos)
    assembly.root.quaternion.copy(s.root.quat)
    viewer.invalidate()
    this.ctx = null
    this.saved = null
    this.hud = null
    this.game = null
    this.unhook = null
  }

  private newRound(): void {
    const ctx = this.ctx!
    this.clearPieces()
    this.drag = null
    this.game = new BalanceGame({ arenaHalf: ARENA_HALF, bag: this.bag })
    this.playMat(ARENA_HALF)
    this.frameCamera()
    this.place()
    this.hud!.update(this.hudState())
    ctx.viewer.invalidate()
  }

  private play(): void {
    this.hud!.closeCard()
    this.hud!.setPlaying(true)
    this.hud!.showCount(3)
    this.stage = 'playing'
    this.ctx!.viewer.invalidate()
  }

  private again(): void {
    this.rounds++
    this.newRound()
    this.play()
  }

  /** A long play mat on the floor: the room the board slides in. */
  private playMat(arenaHalf: number): void {
    this.disposeMat()
    const m = new Mesh(new BoxGeometry(arenaHalf * 2 + 16, MAT_TOP, 70), new MeshStandardMaterial({ color: '#e7d3b8', roughness: 0.9 }))
    // Its top is the floor lost pieces land on.
    m.position.set(0, MAT_TOP / 2, 0)
    m.receiveShadow = true
    m.name = 'balance-mat'
    this.world.add(m)
    this.mat = m
  }

  private disposeMat(): void {
    if (!this.mat) return
    this.mat.removeFromParent()
    this.mat.geometry.dispose()
    ;(this.mat.material as MeshStandardMaterial).dispose()
    this.mat = null
  }

  /** The whole room in view, from the floor to where the pieces appear, whatever the view's shape. */
  private frameCamera(): void {
    const { viewer } = this.ctx!
    const arenaHalf = ARENA_HALF
    this.framedAspect = viewer.aspect
    const half = (FOV * Math.PI) / 360
    const tanV = Math.tan(half)
    const top = SPAWN_Y + 28
    const cy = top / 2
    const dist = Math.max((top / 2 + 26) / tanV, (arenaHalf + 16) / (tanV * viewer.aspect))
    const look = new Vector3(0, cy, 0)
    viewer.camera.position.set(0, cy + Math.sin(PITCH) * dist, Math.cos(PITCH) * dist)
    viewer.controls.target.copy(look)
    viewer.camera.lookAt(look)
    const sun = viewer.sun
    sun.target.position.set(0, 40, 0)
    sun.position.set(60, 260, 160)
    const sc = sun.shadow.camera
    const r = arenaHalf + 70
    sc.left = -r
    sc.right = r
    sc.top = r
    sc.bottom = -r
    sc.updateProjectionMatrix()
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return
    const k = e.key
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.keys.left = down
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.keys.right = down
    else if (k === 'Escape') {
      if (down) this.ctx?.exit()
    } else if (k === 'ArrowUp' || k === 'ArrowDown' || k === ' ') {
      if (k !== ' ') e.preventDefault()
      e.stopPropagation()
      return
    } else return
    e.preventDefault()
    e.stopPropagation()
    if (down && this.stage === 'intro' && (k.startsWith('Arrow') || k === 'a' || k === 'A' || k === 'd' || k === 'D')) this.play()
    this.ctx?.viewer.invalidate()
  }

  private input(): number {
    return (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0)
  }

  /** World x on the board's plane under a pointer, or null. */
  private pointerX(e: PointerEvent): number | null {
    const { viewer } = this.ctx!
    const r = viewer.renderer.domElement.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, viewer.camera)
    return this.ray.ray.intersectPlane(this.front, this.hit) ? this.hit.x : null
  }

  /** Grab the board anywhere on the view; it then follows the pointer's moves. */
  private grab(e: PointerEvent): void {
    const game = this.game
    if (!game || this.stage !== 'playing' || this.drag) return
    const x = this.pointerX(e)
    if (x === null) return
    e.preventDefault()
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    this.drag = { id: e.pointerId, grabX: x, boardX: game.boardX }
    game.dragTo = game.boardX
    this.ctx!.viewer.renderer.domElement.style.cursor = 'grabbing'
    this.hud?.dragged()
    this.ctx!.viewer.invalidate()
  }

  private move(e: PointerEvent): void {
    const d = this.drag
    if (!d || d.id !== e.pointerId || !this.game) return
    const x = this.pointerX(e)
    if (x === null) return
    this.game.dragTo = d.boardX + (x - d.grabX)
    this.ctx!.viewer.invalidate()
  }

  private letGo(): void {
    this.drag = null
    if (this.game) this.game.dragTo = null
    if (this.ctx) this.ctx.viewer.renderer.domElement.style.cursor = 'grab'
  }

  private frame(dt: number): boolean {
    const game = this.game
    if (!game || !this.hud) return false
    // The view changed shape (a resized window, a turned phone): refit the same room.
    if (Math.abs(this.ctx!.viewer.aspect - this.framedAspect) > 1e-3) this.frameCamera()
    // The exit question stops the clock.
    if ((this.stage === 'playing' || this.stage === 'ending') && !this.hud!.paused) {
      for (const e of game.update(dt, this.input())) this.onEvent(e)
      if (this.stage === 'ending') {
        this.endTimer -= dt
        if (this.endTimer <= 0) this.showEnd()
      }
    }
    this.place()
    const busy = this.shrink(dt)
    this.hud.update(this.hudState())
    return this.stage === 'playing' || this.stage === 'ending' || busy
  }

  private hudState() {
    const g = this.game!
    return { timeLeft: g.timeLeft, score: g.score, height: g.height, multiplier: g.multiplier }
  }

  private dropView(v: View): void {
    v.holder.removeFromParent()
    v.visual.dispose?.()
    v.column?.removeFromParent()
  }

  private clearPieces(): void {
    for (const v of this.views.values()) this.dropView(v)
    for (const s of this.shrinking) this.dropView(s.view)
    this.views.clear()
    this.shrinking = []
  }

  private removeColumn(v: View): void {
    v.column?.removeFromParent()
    v.column = null
  }

  private onEvent(e: BalanceEvent): void {
    const hud = this.hud!
    const game = this.game!
    switch (e.type) {
      case 'count':
        hud.showCount(e.n)
        break
      case 'go':
        hud.showCount('go')
        break
      case 'spawn': {
        const p = game.pieces.find((q) => q.id === e.id)
        if (!p) break
        const visual = this.ctx!.assembly.createPart(p.type, this.nextColor())
        visual.object.quaternion.copy(TURNS[p.orient])
        // No shadow while it falls: high up, it would land on the floor far
        // behind the mat and look like a grey patch floating in the air.
        castShadows(visual.object, false)
        const holder = new Group()
        holder.name = `balance-piece-${p.id}`
        holder.add(visual.object)
        this.world.add(holder)
        const column = new Mesh(this.columnGeo, this.columnMat!)
        column.name = 'balance-column'
        column.renderOrder = 1
        this.world.add(column)
        this.views.set(p.id, { holder, visual, column })
        break
      }
      case 'touch': {
        const v = this.views.get(e.id)
        if (v) {
          this.removeColumn(v)
          castShadows(v.visual.object, true)
        }
        break
      }
      case 'fuse': {
        const v = this.views.get(e.id)
        const p = game.pieces.find((q) => q.id === e.id)
        if (v && p) {
          // Onto the build, where it lies.
          this.stackGroup.add(v.holder)
          v.holder.position.set(p.pose.x, p.pose.y, 0)
          v.holder.quaternion.setFromAxisAngle(Z, p.pose.angle)
        }
        hud.joined(e.points, e.multiplier)
        break
      }
      case 'lost': {
        const v = this.views.get(e.id)
        if (v) this.removeColumn(v)
        hud.dropped()
        break
      }
      case 'gone': {
        const v = this.views.get(e.id)
        if (v) {
          this.views.delete(e.id)
          this.shrinking.push({ view: v, t: 0 })
        }
        break
      }
      case 'over':
        hud.setPlaying(false)
        this.stage = 'ending'
        this.endTimer = 1.3
        break
    }
  }

  private showEnd(): void {
    const g = this.game!
    const { previous, best } = saveScore(GAME_ID, g.score)
    this.stage = 'end'
    this.hud!.end(
      { score: g.score, best, previousBest: previous, joined: g.fusedCount, dropped: g.lostCount, height: g.height },
      Math.floor(Math.random() * 3) + this.rounds,
      () => this.again(),
      () => this.ctx?.exit(),
    )
  }

  /** Board and pieces where the game says (between physics steps), and each falling piece's column. */
  private place(): void {
    const ctx = this.ctx!
    const g = this.game!
    const pose = g.pose
    const root = ctx.assembly.root
    const th = pose.tilt
    // Rolling on the round block: turn about its curve's centre, which moves back by r·tilt.
    root.quaternion.setFromAxisAngle(Z, th)
    root.position.set(pose.boardX - ROLL_RADIUS * th + PIVOT_Y * Math.sin(th), PIVOT_Y * (1 - Math.cos(th)), 0)

    for (const p of g.pieces) {
      if (p.state === 'fused') continue
      const v = this.views.get(p.id)
      if (!v) continue
      this.placePiece(p, v)
    }
  }

  private placePiece(p: Piece, v: View): void {
    const g = this.game!
    const at = g.piecePose(p)
    v.holder.position.set(at.x, at.y, 0)
    v.holder.quaternion.setFromAxisAngle(Z, at.angle)
    if (v.column && p.state === 'falling') {
      // Straight down from the piece to the floor; it never moves sideways.
      const c = g.column(p)
      const h = Math.max(0.01, c.bottom)
      v.column.scale.set(c.x1 - c.x0, h, 1)
      v.column.position.set((c.x0 + c.x1) / 2, h / 2, 0)
    }
  }

  /** Lost pieces shrink away. Returns true while any does. */
  private shrink(dt: number): boolean {
    this.shrinking = this.shrinking.filter((s) => {
      s.t += dt
      const u = s.t / SHRINK
      s.view.holder.scale.setScalar(Math.max(0.001, 1 - u))
      if (u >= 1) {
        this.dropView(s.view)
        return false
      }
      return true
    })
    return this.shrinking.length > 0
  }
}
