// "Balance Tower" for the Balance Board: blocks from the set fall, the player
// grabs the board (mouse or finger, anywhere on the view) and drags it left
// and right to catch them, and it rocks on its round block under the load.
// The room is the same phone-sized one on every screen; the camera refits it
// to the view whenever the view changes shape, so nothing spills off screen. Runs inside the guide's own viewer (see engine/minigame.ts): it takes
// over the camera, moves and tilts the assembled build, adds the blocks and a
// play mat, and puts all of that back when it stops.
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import type { Lang } from '../../engine/kit'
import type { Minigame, MinigameContext, MinigameDef } from '../../engine/minigame'
import { bestScore, saveScore } from '../../engine/scores'
import type { PartVisual } from '../../engine/visuals'
import { BalanceGame, BOARD_TOP, PIECE_H, PIVOT_Y, ROLL_RADIUS, SPAWN_Y, type BalanceEvent, type PieceKind } from './game'
import { BalanceHud } from './hud'
import { BALANCE_TEXT } from './text'

/** Its best score is kept under this id, whichever build it was played on. */
const GAME_ID = 'balance'

export function balanceMinigame(build: string): MinigameDef {
  return { id: GAME_ID, build, title: BALANCE_TEXT.title, blurb: BALANCE_TEXT.intro, create: () => new BalanceMinigame() }
}

const FOV = 38
/** Half the width of the room the board slides in (cm): made for a phone held upright, and the same everywhere. */
const ARENA_HALF = 72
/** Seen from the front, a little from above. */
const PITCH = (8 * Math.PI) / 180
const Z = new Vector3(0, 0, 1)
const UP = new Vector3(0, 1, 0)
const GRAVITY = 980
/** The angle block turns its slope towards the camera, so all blocks show a 10 cm tall front. */
const KIND_QUAT: Readonly<Record<PieceKind, Quaternion>> = {
  square: new Quaternion(),
  round: new Quaternion(),
  angle: new Quaternion().setFromAxisAngle(UP, -Math.PI / 2),
}

type Stage = 'intro' | 'playing' | 'ending' | 'end'

interface Saved {
  fov: number
  camPos: Vector3
  target: Vector3
  controls: { enabled: boolean; damping: boolean; autoRotate: boolean }
  sun: { pos: Vector3; target: Vector3; l: number; r: number; t: number; b: number }
  root: { pos: Vector3; quat: Quaternion }
}

interface Piece {
  visual: PartVisual
  kind: PieceKind
  /** Shown height in the board's frame, easing down when a row below clears. */
  y: number
}

interface Loose {
  piece: Piece
  vel: Vector3
  spin: number
  rest: number
}

function castShadows(o: Object3D, on: boolean): void {
  o.traverse((c) => {
    if ((c as Mesh).isMesh) {
      c.castShadow = on
      c.receiveShadow = true
    }
  })
}

class BalanceMinigame implements Minigame {
  private ctx: MinigameContext | null = null
  private saved: Saved | null = null
  private hud: BalanceHud | null = null
  private game: BalanceGame | null = null
  private stage: Stage = 'intro'
  private unhook: (() => void) | null = null
  private readonly keys = { left: false, right: false }
  /** World-space things: the play mat, the falling block, blocks tumbling to the floor. */
  private readonly world = new Group()
  /** Blocks on the board, in the board's frame. */
  private readonly stackGroup = new Group()
  private readonly pieces = new Map<number, Piece>()
  private loose: Loose[] = []
  private popping: { piece: Piece; t: number }[] = []
  private ghost: Object3D | null = null
  private readonly ghostMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false })
  private mat: Mesh | null = null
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

  start(ctx: MinigameContext): void {
    this.ctx = ctx
    const { viewer, assembly } = ctx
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
    this.ghostMat.dispose()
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
    this.game = new BalanceGame({ arenaHalf: ARENA_HALF })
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
    const m = new Mesh(new BoxGeometry(arenaHalf * 2 + 16, 0.6, 70), new MeshStandardMaterial({ color: '#e7d3b8', roughness: 0.9 }))
    m.position.set(0, 0.3, 0)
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

  /** The whole room in view, from the floor to where the blocks appear, whatever the view's shape. */
  private frameCamera(): void {
    const { viewer } = this.ctx!
    const arenaHalf = ARENA_HALF
    this.framedAspect = viewer.aspect
    const half = (FOV * Math.PI) / 360
    const tanV = Math.tan(half)
    const top = SPAWN_Y + PIECE_H + 18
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
    const busy = this.animate(dt)
    this.hud.update(this.hudState())
    return this.stage === 'playing' || this.stage === 'ending' || busy
  }

  private hudState() {
    const g = this.game!
    return { timeLeft: g.timeLeft, score: g.score, height: g.height }
  }

  private newPiece(kind: PieceKind): Piece {
    const visual = this.ctx!.assembly.createPart(kind)
    visual.object.quaternion.copy(KIND_QUAT[kind])
    // No shadow while it falls: high up, it would land on the floor far
    // behind the mat and look like a grey patch floating in the air.
    castShadows(visual.object, false)
    return { visual, kind, y: 0 }
  }

  private dropPiece(p: Piece): void {
    p.visual.object.removeFromParent()
    p.visual.dispose?.()
  }

  private clearPieces(): void {
    for (const p of this.pieces.values()) this.dropPiece(p)
    for (const l of this.loose) this.dropPiece(l.piece)
    for (const p of this.popping) this.dropPiece(p.piece)
    this.pieces.clear()
    this.loose = []
    this.popping = []
    this.setGhost(null)
  }

  /** The see-through copy of the falling block where it would land. */
  private setGhost(p: Piece | null): void {
    this.ghost?.removeFromParent()
    this.ghost = null
    if (!p) return
    const g = p.visual.object.clone(true)
    g.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh) {
        m.material = this.ghostMat
        m.castShadow = false
        m.receiveShadow = false
      }
    })
    g.visible = false
    this.stackGroup.add(g)
    this.ghost = g
  }

  private onEvent(e: BalanceEvent): void {
    const hud = this.hud!
    switch (e.type) {
      case 'count':
        hud.showCount(e.n)
        break
      case 'go':
        hud.showCount('go')
        break
      case 'spawn': {
        const p = this.newPiece(e.kind)
        this.pieces.set(e.id, p)
        this.world.add(p.visual.object)
        this.setGhost(p)
        break
      }
      case 'land': {
        const p = this.pieces.get(e.id)
        const s = this.game!.stack.find((q) => q.id === e.id)
        if (p && s) {
          this.stackGroup.add(p.visual.object)
          p.visual.object.quaternion.copy(KIND_QUAT[p.kind])
          castShadows(p.visual.object, true)
          p.y = BOARD_TOP + s.level * PIECE_H + PIECE_H / 2
        }
        this.setGhost(null)
        hud.landed(e.points)
        break
      }
      case 'row':
        for (const id of e.ids) {
          const p = this.pieces.get(id)
          if (!p) continue
          this.pieces.delete(id)
          this.popping.push({ piece: p, t: 0 })
        }
        hud.row(e.points)
        break
      case 'spill': {
        const p = this.pieces.get(e.id)
        if (p) {
          this.pieces.delete(e.id)
          // Off the board and into the room, sliding down the slope.
          this.world.attach(p.visual.object)
          this.loose.push({ piece: p, vel: new Vector3(e.dir * 110, 40, 0), spin: e.dir * -4, rest: 0 })
        }
        hud.spilled(e.lost)
        break
      }
      case 'miss': {
        const p = this.pieces.get(e.id)
        if (p) {
          this.pieces.delete(e.id)
          this.loose.push({ piece: p, vel: new Vector3(0, -60, 0), spin: 0, rest: 0 })
        }
        this.setGhost(null)
        hud.missed()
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
      { score: g.score, best, previousBest: previous, caught: g.caught, rows: g.rows, spills: g.spills },
      Math.floor(Math.random() * 3) + this.rounds,
      () => this.again(),
      () => this.ctx?.exit(),
    )
  }

  /** Board, stack, falling block and ghost where the game says (between physics steps). */
  private place(): void {
    const ctx = this.ctx!
    const g = this.game!
    const pose = g.pose
    const root = ctx.assembly.root
    const th = pose.tilt
    // Rolling on the round block: turn about its curve's centre, which moves back by r·tilt.
    root.quaternion.setFromAxisAngle(Z, th)
    root.position.set(pose.boardX - ROLL_RADIUS * th + PIVOT_Y * Math.sin(th), PIVOT_Y * (1 - Math.cos(th)), 0)

    const f = g.falling
    const fp = f ? this.pieces.get(f.id) : undefined
    if (f && fp) {
      fp.visual.object.position.set(f.x, pose.fallY + PIECE_H / 2, 0)
      if (this.ghost) {
        const [lx] = BalanceGame.toBoard(g.boardX, g.tilt, f.x, f.y)
        const top = g.restingTop(f.kind, lx)
        this.ghost.visible = top !== null && f.y > top + 2
        if (top !== null) this.ghost.position.set(lx, top + PIECE_H / 2, 0)
      }
    }
  }

  /** Stacked blocks settle, cleared rows pop, loose blocks tumble to the floor. Returns true while anything moves. */
  private animate(dt: number): boolean {
    const g = this.game!
    let busy = false
    const k = 1 - Math.exp(-14 * dt)
    for (const s of g.stack) {
      const p = this.pieces.get(s.id)
      if (!p) continue
      const want = BOARD_TOP + s.level * PIECE_H + PIECE_H / 2
      p.y += (want - p.y) * k
      if (Math.abs(want - p.y) > 0.05) busy = true
      else p.y = want
      p.visual.object.position.set(s.x, p.y, 0)
    }
    this.popping = this.popping.filter((pp) => {
      pp.t += dt
      const u = pp.t / 0.32
      const s = u < 0.35 ? 1 + 0.5 * u : Math.max(0, 1.175 * (1 - (u - 0.35) / 0.65))
      pp.piece.visual.object.scale.setScalar(Math.max(0.001, s))
      if (u >= 1) {
        this.dropPiece(pp.piece)
        return false
      }
      busy = true
      return true
    })
    const q = new Quaternion()
    this.loose = this.loose.filter((l) => {
      const o = l.piece.visual.object
      if (o.position.y > PIECE_H / 2 + 0.6 || l.vel.y > 0) {
        l.vel.y -= GRAVITY * dt
        o.position.addScaledVector(l.vel, dt)
        o.quaternion.premultiply(q.setFromAxisAngle(Z, l.spin * dt))
        if (o.position.y < PIECE_H / 2 + 0.6) {
          o.position.y = PIECE_H / 2 + 0.6
          l.vel.set(0, 0, 0)
          l.spin = 0
        }
      } else l.rest += dt
      if (l.rest > 0.7) {
        this.dropPiece(l.piece)
        return false
      }
      busy = true
      return true
    })
    return busy
  }
}
