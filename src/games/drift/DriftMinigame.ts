// "Living Room Drift": the finished build, on its swirly wheels, drifting
// round a randomised living room seen from above. Runs inside the guide's own
// viewer (see engine/minigame.ts): it hides the studio floor, takes over the
// camera, moves the assembled build as the car, and puts all of that back
// when it stops.
import { Mesh, Quaternion, Raycaster, Vector3, type DirectionalLight, type Fog, type Object3D } from 'three'
import type { Lang } from '../../engine/kit'
import type { Minigame, MinigameContext, MinigameDef } from '../../engine/minigame'
import { bestScore, saveScore } from '../../engine/scores'
import { DriftGame, type GameEvent } from './game'
import { DriftHud } from './hud'
import { Rider, type RiderSeat } from './rider'
import { Room } from './room'
import { DRIFT_SLIP, DRIFT_SPEED } from './score'
import { DRIFT_TEXT } from './text'
import { generateTrack, WALL } from './track'

export interface DriftOptions {
  /** Part types that swivel like casters while the car slides. */
  readonly casterTypes?: readonly string[]
  /** The build's front is towards +x (1, default) or -x (-1). */
  readonly forward?: 1 | -1
  /** Where the gingerbread toddler sits and holds on (build-local cm). */
  readonly rider?: RiderSeat
}

/** Its best score is kept under this id, whichever build it was played on. */
const GAME_ID = 'drift'

export function driftMinigame(build: string, opts: DriftOptions = {}): MinigameDef {
  return { id: GAME_ID, build, title: DRIFT_TEXT.title, blurb: DRIFT_TEXT.intro, create: () => new DriftMinigame(opts) }
}

const FOV = 40
/** Camera tilt: angle of the view above the floor. */
const PITCH = (62 * Math.PI) / 180
/**
 * The camera keeps at least this much of the room in view around the car
 * (half-extents, cm). Phones in portrait see the car up close; wider screens
 * (desktop) see more of the room round it.
 */
const VIEW_HALF_W = 180
const VIEW_HALF_H = 165
const VIEW_HALF_H_WIDE = 260
const SUN_OFFSET = new Vector3(45, 110, 70)
const UP = new Vector3(0, 1, 0)
/** The sun's own axes: the shadow camera looks along LIGHT_DIR. */
const LIGHT_DIR = SUN_OFFSET.clone().negate().normalize()
const LIGHT_RIGHT = new Vector3().crossVectors(LIGHT_DIR, UP).normalize()
const LIGHT_UP = new Vector3().crossVectors(LIGHT_RIGHT, LIGHT_DIR).normalize()
/** Taller than anything in the room (cm), for the shadow box. */
const TALLEST = 220
/** Shadow map size over the whole room. */
const ROOM_SHADOW_MAP = 4096
/** A skid mark runs from where the wheel was to where it is, once it has moved this far (cm). */
const SKID_STEP = 4

type Stage = 'intro' | 'playing' | 'ending' | 'end'

interface Saved {
  fov: number
  near: number
  far: number
  camPos: Vector3
  target: Vector3
  controls: { enabled: boolean; damping: boolean; autoRotate: boolean; minDistance: number; maxDistance: number; maxPolarAngle: number }
  fog: Fog | null
  hidden: Object3D[]
  sun: { pos: Vector3; target: Vector3; l: number; r: number; t: number; b: number; near: number; far: number; map: number }
  root: { pos: Vector3; quat: Quaternion }
  casters: Map<Object3D, Quaternion>
}

class DriftMinigame implements Minigame {
  private readonly opts: DriftOptions
  private ctx: MinigameContext | null = null
  private saved: Saved | null = null
  private hud: DriftHud | null = null
  private room: Room | null = null
  private rider: Rider | null = null
  private game: DriftGame | null = null
  private stage: Stage = 'intro'
  private unhook: (() => void) | null = null
  private readonly keys = { left: false, right: false }
  private readonly look = new Vector3()
  /** Build-local centre of the car's footprint. */
  private readonly centre = new Vector3()
  private casters: { obj: Object3D; base: Quaternion; swivel: number; mark: Vector3 | null }[] = []
  private endTimer = 0
  private rounds = 0
  private readonly onKeyDown = (e: KeyboardEvent) => this.key(e, true)
  private readonly onKeyUp = (e: KeyboardEvent) => this.key(e, false)
  private readonly onBlur = () => {
    this.keys.left = false
    this.keys.right = false
  }

  constructor(opts: DriftOptions) {
    this.opts = opts
  }

  start(ctx: MinigameContext): void {
    this.ctx = ctx
    const { viewer, assembly } = ctx
    const c = viewer.controls
    const scene = viewer.scene
    const hidden = ['floor', 'floor-shadows'].map((n) => scene.getObjectByName(n)).filter((o): o is Object3D => !!o && o.visible)
    const sc = viewer.sun.shadow.camera
    const types = new Set(this.opts.casterTypes ?? [])
    const casters = new Map<Object3D, Quaternion>()
    for (const p of ctx.build.parts) {
      if (!types.has(p.type)) continue
      const obj = assembly.root.getObjectByName(p.id)
      if (obj) casters.set(obj, obj.quaternion.clone())
    }
    this.saved = {
      fov: viewer.camera.fov,
      near: viewer.camera.near,
      far: viewer.camera.far,
      camPos: viewer.camera.position.clone(),
      target: c.target.clone(),
      controls: {
        enabled: c.enabled,
        damping: c.enableDamping,
        autoRotate: c.autoRotate,
        minDistance: c.minDistance,
        maxDistance: c.maxDistance,
        maxPolarAngle: c.maxPolarAngle,
      },
      fog: scene.fog as Fog | null,
      hidden,
      sun: {
        pos: viewer.sun.position.clone(),
        target: viewer.sun.target.position.clone(),
        l: sc.left,
        r: sc.right,
        t: sc.top,
        b: sc.bottom,
        near: sc.near,
        far: sc.far,
        map: viewer.sun.shadow.mapSize.x,
      },
      root: { pos: assembly.root.position.clone(), quat: assembly.root.quaternion.clone() },
      casters,
    }
    this.casters = [...casters].map(([obj, base]) => ({ obj, base, swivel: 0, mark: null }))

    for (const o of hidden) o.visible = false
    scene.fog = null
    c.enabled = false
    c.enableDamping = false
    c.autoRotate = false
    c.minDistance = 1
    c.maxDistance = 5000
    c.maxPolarAngle = Math.PI / 2
    viewer.camera.fov = FOV
    viewer.camera.updateProjectionMatrix()

    const b = assembly.buildBounds
    this.centre.set((b.min[0] + b.max[0]) / 2, 0, (b.min[2] + b.max[2]) / 2)

    if (this.opts.rider) this.seatRider(this.opts.rider)

    this.hud = new DriftHud(
      ctx.hud,
      ctx.lang,
      () => ctx.exit(),
      () => this.resetCar(),
    )
    window.addEventListener('keydown', this.onKeyDown, true)
    window.addEventListener('keyup', this.onKeyUp, true)
    window.addEventListener('blur', this.onBlur)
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
    this.hud?.dispose()
    this.room?.dispose()
    this.rider?.dispose()
    const { viewer, assembly } = ctx
    for (const o of s.hidden) o.visible = true
    viewer.scene.fog = s.fog
    const c = viewer.controls
    c.enabled = s.controls.enabled
    c.enableDamping = s.controls.damping
    c.autoRotate = s.controls.autoRotate
    c.minDistance = s.controls.minDistance
    c.maxDistance = s.controls.maxDistance
    c.maxPolarAngle = s.controls.maxPolarAngle
    viewer.camera.fov = s.fov
    viewer.camera.near = s.near
    viewer.camera.far = s.far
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
    sc.near = s.sun.near
    sc.far = s.sun.far
    sc.updateProjectionMatrix()
    setShadowMap(sun, s.sun.map)
    assembly.root.position.copy(s.root.pos)
    assembly.root.quaternion.copy(s.root.quat)
    for (const [obj, q] of s.casters) obj.quaternion.copy(q)
    viewer.invalidate()
    this.ctx = null
    this.saved = null
    this.hud = null
    this.room = null
    this.rider = null
    this.game = null
    this.unhook = null
  }

  /**
   * Sit the gingerbread toddler on the build, facing the way it drives. The
   * seat height is found by looking straight down onto the build.
   */
  private seatRider(seat: RiderSeat): void {
    const root = this.ctx!.assembly.root
    const [sx, a, b] = seat.seat
    const sz = b ?? a
    let sy = b === undefined ? NaN : a
    if (Number.isNaN(sy)) {
      root.updateMatrixWorld(true)
      const from = root.localToWorld(new Vector3(sx, 500, sz))
      const down = new Vector3(0, -1, 0).applyQuaternion(root.getWorldQuaternion(new Quaternion()))
      const shown = (o: Object3D | null): boolean => !o || (o.visible && shown(o.parent))
      const hit = new Raycaster(from, down).intersectObject(root, true).find((h) => (h.object as Mesh).isMesh && shown(h.object))
      sy = hit ? root.worldToLocal(hit.point.clone()).y : 0
    }
    const face = this.opts.forward === -1 ? Math.PI : 0
    const turn = new Quaternion().setFromAxisAngle(UP, face)
    const back = turn.clone().invert()
    const origin = new Vector3(sx, sy, sz)
    const hands = seat.hands.map((h) => new Vector3(h[0], h[1], h[2]).sub(origin).applyQuaternion(back))
    const rider = new Rider(hands)
    rider.group.position.copy(origin)
    rider.group.quaternion.copy(turn)
    root.add(rider.group)
    this.rider = rider
  }

  /** A fresh room and car on the start line; the round waits for play(). */
  private newRound(): void {
    const ctx = this.ctx!
    this.room?.dispose()
    const track = generateTrack(Math.floor(Math.random() * 0xffffffff))
    this.room = new Room(track)
    ctx.viewer.add(this.room.group)
    const b = ctx.assembly.buildBounds
    const long = (b.max[0] - b.min[0]) / 2
    const wide = (b.max[2] - b.min[2]) / 2
    this.game = new DriftGame(track, { halfLength: long, halfWidth: wide })
    for (const c of this.casters) {
      c.swivel = -Math.PI / 2
      c.mark = null
    }
    this.fitSun()
    this.placeCar(0)
    this.follow(0, true)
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

  private key(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return
    const k = e.key
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.keys.left = down
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.keys.right = down
    else if (k === 'Escape') {
      if (down) this.ctx?.exit()
    } else if (k === 'r' || k === 'R') {
      if (down && !e.repeat) this.resetCar()
    } else if (k === 'ArrowUp' || k === 'ArrowDown' || k === ' ') {
      // Don't let the page or the guide react underneath; space still presses focused buttons.
      if (k !== ' ') e.preventDefault()
      e.stopPropagation()
      return
    } else return
    e.preventDefault()
    e.stopPropagation()
    // An arrow key on the intro card starts the round.
    if (down && this.stage === 'intro' && (k.startsWith('Arrow') || k === 'a' || k === 'A' || k === 'd' || k === 'D')) this.play()
    this.ctx?.viewer.invalidate()
  }

  /** Stuck: back to the middle of the lane, facing the race. */
  private resetCar(): void {
    if (this.stage !== 'playing' || !this.game) return
    for (const e of this.game.reset()) this.onEvent(e)
    for (const c of this.casters) c.mark = null
    this.ctx?.viewer.invalidate()
  }

  private steering(): number {
    const h = this.hud!.held
    return (this.keys.left || h.left ? 1 : 0) - (this.keys.right || h.right ? 1 : 0)
  }

  private frame(dt: number): boolean {
    const game = this.game
    const hud = this.hud
    if (!game || !hud) return false
    // The exit question stops the clock.
    if ((this.stage === 'playing' || this.stage === 'ending') && !this.hud!.paused) {
      const events = game.update(dt, this.steering())
      for (const e of events) this.onEvent(e)
      if (this.stage === 'ending') {
        this.endTimer -= dt
        if (this.endTimer <= 0) this.showEnd()
      }
    }
    this.placeCar(dt)
    this.rider?.update(dt, game.steer, game.speed)
    const settling = this.follow(dt, false)
    hud.update(this.hudState())
    return this.stage === 'playing' || this.stage === 'ending' || settling
  }

  private hudState() {
    const g = this.game!
    return {
      timeLeft: g.timeLeft,
      score: g.score.banked,
      lap: g.lap,
      drifting: g.phase === 'running' && g.score.active && g.score.pending > 0,
      multiplier: g.score.total,
      lapBonus: g.score.lapBonus,
      pending: g.score.pending,
    }
  }

  private onEvent(e: GameEvent): void {
    const hud = this.hud!
    switch (e.type) {
      case 'count':
        hud.showCount(e.n)
        break
      case 'go':
        hud.showCount('go')
        break
      case 'bank':
        hud.bank(e.points, e.multiplier)
        break
      case 'crash':
        hud.crash(e.lost)
        this.rider?.crashed()
        break
      case 'lap':
        hud.lapDone(e.lap, this.game!.score.lapBonus)
        this.rider?.cheered()
        break
      case 'reset':
        hud.wasReset(e.lost)
        break
      case 'over':
        this.rider?.cheered()
        hud.setPlaying(false)
        this.stage = 'ending'
        this.endTimer = 1.3
        break
    }
  }

  private showEnd(): void {
    const g = this.game!
    const score = g.score.banked
    const { previous, best } = saveScore(GAME_ID, score)
    this.stage = 'end'
    this.hud!.end(
      { score, best, previousBest: previous, bestDrift: g.score.best, laps: g.laps, crashes: g.crashes },
      Math.floor(Math.random() * 3) + this.rounds,
      () => this.again(),
      () => this.ctx?.exit(),
    )
  }

  /** Move the build to the car's pose and swivel its casters into the slide. */
  private placeCar(dt: number): void {
    const ctx = this.ctx!
    const g = this.game!
    const car = g.pose
    const root = ctx.assembly.root
    const turn = car.heading + (this.opts.forward === -1 ? Math.PI : 0)
    root.quaternion.setFromAxisAngle(UP, turn)
    // World = R·local + position; put the footprint centre on the car.
    const c = this.centre.clone().applyQuaternion(root.quaternion)
    root.position.set(car.x - c.x, 0, -car.y - c.z)

    if (!this.casters.length) return
    const speed = g.speed
    // Direction of travel in the build's own frame, as an angle from its +x.
    const beta = g.slip + (this.opts.forward === -1 ? Math.PI : 0)
    const want = beta - Math.PI / 2
    const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1
    const q = new Quaternion()
    const sliding = g.phase === 'running' && Math.abs(g.slip) > DRIFT_SLIP && speed > DRIFT_SPEED
    if (sliding) root.updateMatrixWorld()
    const pos = new Vector3()
    for (const cs of this.casters) {
      if (speed > 15) {
        let d = want - cs.swivel
        d = Math.atan2(Math.sin(d), Math.cos(d))
        cs.swivel += d * k
      }
      cs.obj.quaternion.copy(cs.base).multiply(q.setFromAxisAngle(UP, cs.swivel))
      if (!sliding || !this.room) {
        cs.mark = null
        continue
      }
      cs.obj.getWorldPosition(pos)
      if (!cs.mark) cs.mark = pos.clone()
      const dx = pos.x - cs.mark.x
      const dz = pos.z - cs.mark.z
      const len = Math.hypot(dx, dz)
      if (len >= SKID_STEP) {
        this.room.skid((pos.x + cs.mark.x) / 2, (pos.z + cs.mark.z) / 2, Math.atan2(-dz, dx), len + 1)
        cs.mark.copy(pos)
      }
    }
  }

  /**
   * The sun's shadow box round the whole room, once a round: every shadow is
   * there from the start, and no edge of the box follows the car. A larger
   * map keeps them as sharp as the guide's.
   */
  private fitSun(): void {
    const sun = this.ctx!.viewer.sun
    const room = this.game!.track.room
    const hx = room.w / 2 + WALL + 10
    const hz = room.d / 2 + WALL + 10
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    let d0 = Infinity
    let d1 = -Infinity
    const p = new Vector3()
    for (const x of [-hx, hx])
      for (const y of [0, TALLEST])
        for (const z of [-hz, hz]) {
          p.set(x, y, z)
          const a = p.dot(LIGHT_RIGHT)
          const b = p.dot(LIGHT_UP)
          const d = p.dot(LIGHT_DIR)
          a0 = Math.min(a0, a)
          a1 = Math.max(a1, a)
          b0 = Math.min(b0, b)
          b1 = Math.max(b1, b)
          d0 = Math.min(d0, d)
          d1 = Math.max(d1, d)
        }
    const eye = LIGHT_RIGHT.clone()
      .multiplyScalar((a0 + a1) / 2)
      .addScaledVector(LIGHT_UP, (b0 + b1) / 2)
      .addScaledVector(LIGHT_DIR, d0 - 20)
    sun.position.copy(eye)
    sun.target.position.copy(eye).addScaledVector(LIGHT_DIR, 100)
    const sc = sun.shadow.camera
    sc.left = -(a1 - a0) / 2
    sc.right = (a1 - a0) / 2
    sc.top = (b1 - b0) / 2
    sc.bottom = -(b1 - b0) / 2
    sc.near = 1
    sc.far = d1 - d0 + 40
    sc.updateProjectionMatrix()
    setShadowMap(sun, ROOM_SHADOW_MAP)
  }

  /** Top-down chase camera; returns true while it is still catching up. */
  private follow(dt: number, snap: boolean): boolean {
    const ctx = this.ctx!
    const { viewer } = ctx
    const car = this.game!.pose
    const lead = 0.4
    const goal = new Vector3(car.x + car.vx * lead, 0, -(car.y + car.vy * lead))
    const half = (FOV * Math.PI) / 360
    const tanV = Math.tan(half)
    const halfH = viewer.aspect >= 1 ? VIEW_HALF_H_WIDE : VIEW_HALF_H
    const dist = Math.max(halfH / tanV, VIEW_HALF_W / (tanV * viewer.aspect))

    // Keep the room filling the view: stop following before the far wall,
    // near wall or side walls would bring the studio floor into the picture.
    // When the room is smaller than the view (tall phones), centre it.
    const h = Math.sin(PITCH) * dist
    const back = Math.cos(PITCH) * dist
    const far = h / Math.tan(PITCH - half) - back
    const near = back - h / Math.tan(PITCH + half)
    const side = dist * tanV * viewer.aspect
    const room = this.game!.track.room
    const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)))
    goal.x = clamp(goal.x, -room.w / 2 + side, room.w / 2 - side)
    goal.z = clamp(goal.z, -room.d / 2 + far, room.d / 2 - near)

    if (snap) this.look.copy(goal)
    else this.look.lerp(goal, 1 - Math.exp(-5 * dt))
    viewer.camera.position.set(this.look.x, this.look.y + Math.sin(PITCH) * dist, this.look.z + Math.cos(PITCH) * dist)
    // Depth range to suit the chase distance: with the guide's 1 cm near plane,
    // cushions and book stacks a hair apart flicker through each other.
    const zNear = Math.round(dist * 0.35)
    if (viewer.camera.near !== zNear) {
      viewer.camera.near = zNear
      viewer.camera.far = dist * 3
      viewer.camera.updateProjectionMatrix()
    }
    viewer.controls.target.copy(this.look)
    viewer.camera.lookAt(this.look)

    return this.look.distanceToSquared(goal) > 0.25
  }
}

/** Change a light's shadow map size; the old map is dropped and made again at the next render. */
function setShadowMap(light: DirectionalLight, size: number): void {
  if (light.shadow.mapSize.x === size) return
  light.shadow.mapSize.set(size, size)
  light.shadow.map?.dispose()
  light.shadow.map = null
}
