// One round of "Balance Tower", without any rendering. The set's spare parts
// fall one after another, each straight down at a steady speed (it never
// drifts sideways, so the faint column under it shows exactly where it will
// land). The player slides the balance board left and right to catch them.
// Once a piece touches something it is a real body (planck.js, a Box2D port):
// it tips, rolls and slides as it would. SETTLE seconds after that first
// touch, always less than the time between pieces, a piece that is touching
// the build becomes part of it, exactly as it lies, balanced or not, and
// scores; from then on it can never be lost. A piece that reaches the floor
// is lost. Points grow with the build's height: the higher the build, the
// bigger the multiplier. The board rocks on its round block: weight
// off-centre tips it, and so does sliding it about (the load leans back as
// the board speeds up), which is also how the player steadies it. The
// three.js layer (BalanceMinigame) feeds it time and input and draws what it
// reports.
//
// 2D, in cm: x along the board, y up, as seen from the front. The board's own
// frame is the build's frame (the Balance Board: a round block curved side
// down, the base flipped on top). planck works in units of 10 cm.
import { Edge, Polygon, Settings, Vec2, World, type Body } from 'planck'
import { BASE, BASE_ARC_RADIUS } from '../../toys/modu/parts'
import { area, basePoints, extent, MAX_VERTICES, ORIENTATIONS, outline, PIECE_MASS, type P2 } from './shapes'

Settings.maxPolygonVertices = MAX_VERTICES

/** The board's top (the middle of its dome), its half-length, and the centre of the round block's curve (build frame). */
export const BOARD_TOP = 20
export const BOARD_HALF = BASE.length / 2
export const PIVOT_Y = 10
export const ROLL_RADIUS = 10

/** The play mat's top: the floor lost pieces land on (cm; the studio floor is at 0, under the mat). */
export const MAT_TOP = 0.6

export const ROUND_SECONDS = 60
export const COUNTDOWN_SECONDS = 3
/** Pieces appear with their bottom this high (cm). */
export const SPAWN_Y = 175
/** Seconds from a piece's first touch to it becoming part of the build: always less than the time between pieces. */
export const SETTLE = 1
/** Seconds between pieces, at the start of the minute and at its end. */
export const SPAWN_EVERY_START = 2.4
export const SPAWN_EVERY_END = 1.7
/** Falling speed (cm/s), at the start of the minute and at its end. */
export const FALL_START = 55
export const FALL_END = 100
/** Every 10 cm of build above the board adds this to the multiplier. */
export const MULTIPLIER_STEP = 0.5
/** The board slides at up to this speed (cm/s) and reaches it quickly. */
const SLIDE_SPEED = 150
const SLIDE_GRIP = 7
/** Dragged, the board chases the finger: this fast at most, closing the gap at DRAG_GAIN per second. */
const DRAG_SPEED = 260
const DRAG_GAIN = 14
const DRAG_GRIP = 16
/** Tilt, rad: the board's ends touch the floor at MAX_TILT. */
export const MAX_TILT = 0.4
/** Tilt dynamics: spring to where the load puts it, damping, and lean from the board's acceleration. */
const STIFF = 14
const DAMP = 3.2
const LEAN = 0.0024
const LOAD_GAIN = 0.032
const BOARD_MASS = 4
/** A taller build tips further for the same load: this much more per cm of height. */
const TALL_GAIN = 0.012
/** cm/s² (a little under real gravity, so a tipping piece can be read). */
const GRAVITY = 700
const FRICTION = 0.9
const RESTITUTION = 0.05
/** A lost piece stays this long (s) before it is gone. */
const LOST_STAYS = 1.2
/** A piece that has neither joined the build nor reached the floor this long after its first touch is lost too. */
const STRAY = SETTLE + 4
const SUBSTEP = 1 / 120
/** planck units per cm. */
const U = 0.1

export type PieceState = 'falling' | 'settling' | 'fused' | 'lost'

export interface Pose {
  x: number
  y: number
  angle: number
}

export interface Piece {
  readonly id: number
  /** Part type id (square, pegLong, …). */
  readonly type: string
  /** Index into ORIENTATIONS: how the part is turned. */
  readonly orient: number
  /** Its outline seen from the front, in the part's frame, turned (cm). */
  readonly polys: readonly (readonly P2[])[]
  readonly mass: number
  state: PieceState
  /** Falling, settling and lost: where it is in the room (cm, rad). Fused: where it is on the build, in the build's frame. */
  readonly pose: Pose
  readonly prev: Pose
  /** Falling: its speed (cm/s). */
  readonly fallSpeed: number
  /** Seconds since its first touch (settling), or since it was lost. */
  timer: number
  /** Points it scored when it joined the build. */
  points: number
  body: Body | null
}

export type BalanceEvent =
  | { readonly type: 'count'; readonly n: number }
  | { readonly type: 'go' }
  | { readonly type: 'spawn'; readonly id: number }
  | { readonly type: 'touch'; readonly id: number }
  | { readonly type: 'fuse'; readonly id: number; readonly points: number; readonly multiplier: number }
  | { readonly type: 'lost'; readonly id: number }
  | { readonly type: 'gone'; readonly id: number }
  | { readonly type: 'over' }

export interface BalanceOptions {
  /** Half-width of the room the board can slide in (cm). */
  readonly arenaHalf: number
  /** The parts to drop, by type, with how many of each: a bag, shuffled, refilled when empty. */
  readonly bag?: Readonly<Record<string, number>>
  readonly duration?: number
  readonly countdown?: number
  /** Random numbers in [0, 1); Math.random by default. */
  readonly random?: () => number
}

export type Phase = 'countdown' | 'running' | 'over'

/** The Dreamer set's parts that are not in the Balance Board (it takes the base, a round block and two short pegs). */
export const BALANCE_BOARD_BAG: Readonly<Record<string, number>> = {
  square: 2,
  round: 1,
  angle: 2,
  pegLong: 8,
  pegConnector: 4,
  pegShort: 4,
  foamWheel: 4,
  swirlyWheel: 4,
}

/** What is left of a set once a build has taken its parts: the pieces Balance Tower drops. */
export function leftovers(inventory: Readonly<Record<string, number>>, used: readonly string[]): Record<string, number> {
  const left: Record<string, number> = {}
  for (const [type, n] of Object.entries(inventory)) {
    if (!(type in PIECE_MASS)) continue
    const k = n - used.filter((u) => u === type).length
    if (k > 0) left[type] = k
  }
  return left
}

/** The board's outline in its own frame (cm): the flipped base's wings and dome, then the round block under it. */
export function boardOutline(): P2[][] {
  const wingTop = 10 + BASE.wingThickness
  const half = BOARD_HALF
  const p = BASE.plateauHalf
  const r = BASE_ARC_RADIUS
  const dome: P2[] = [
    [-p, 10],
    [p, 10],
  ]
  for (let i = 0; i <= 6; i++) {
    const x = p - (i / 6) * 2 * p
    dome.push([x, BOARD_TOP - (r - Math.sqrt(r * r - x * x))])
  }
  const round: P2[] = []
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI
    round.push([ROLL_RADIUS * Math.cos(a), PIVOT_Y + ROLL_RADIUS * Math.sin(a)])
  }
  return [
    [
      [-half, 10],
      [-p, 10],
      [-p, wingTop],
      [-half, wingTop],
    ],
    [
      [p, 10],
      [half, 10],
      [half, wingTop],
      [p, wingTop],
    ],
    dome,
    round,
  ]
}

interface Fused {
  readonly piece: Piece
  /** Its outline on the build (cm, build frame). */
  readonly polys: P2[][]
  /** Its centre of mass along the build (cm). */
  readonly cx: number
}

export class BalanceGame {
  readonly arenaHalf: number
  readonly duration: number
  phase: Phase = 'countdown'
  timeLeft: number
  countdown: number
  /** Where the board is (its centre, world x) and how fast it slides. */
  boardX = 0
  boardV = 0
  /** Tilt, rad: positive lifts the right end (+x). */
  tilt = 0
  spin = 0
  score = 0
  /** Pieces that became part of the build, and pieces lost. */
  fusedCount = 0
  lostCount = 0
  /** Every piece in play: falling, settling, part of the build, or lost (for a moment). */
  readonly pieces: Piece[] = []
  /** Where the player is dragging the board to (world x of its centre), or null when it is let go. */
  dragTo: number | null = null
  /** Height of the build above the board's top (cm). */
  height = 0
  private readonly world: World
  private readonly ground: Body
  private readonly build: Body
  private readonly fused: Fused[] = []
  /** The board's own corners, for keeping it off the floor (not the round block, which rolls on it). */
  private readonly boardCorners: P2[]
  private readonly bagSpec: Readonly<Record<string, number>>
  private bag: string[] = []
  private readonly random: () => number
  private nextId = 1
  private spawnIn = 0.4
  private acc = 0
  private accel = 0
  private readonly prevBoard = { boardX: 0, tilt: 0 }

  constructor(opts: BalanceOptions) {
    this.arenaHalf = opts.arenaHalf
    this.duration = opts.duration ?? ROUND_SECONDS
    this.timeLeft = this.duration
    this.countdown = opts.countdown ?? COUNTDOWN_SECONDS
    this.random = opts.random ?? Math.random
    this.bagSpec = opts.bag ?? BALANCE_BOARD_BAG
    if (this.countdown <= 0) this.phase = 'running'

    this.world = new World({ gravity: Vec2(0, -GRAVITY * U), allowSleep: false })
    this.ground = this.world.createBody({ type: 'static' })
    this.ground.createFixture(new Edge(Vec2(-1000 * U, MAT_TOP * U), Vec2(1000 * U, MAT_TOP * U)), { friction: FRICTION })
    this.ground.setUserData('ground')
    this.build = this.world.createBody({ type: 'kinematic' })
    this.build.setUserData('build')
    const board = boardOutline()
    for (const poly of board) this.build.createFixture(new Polygon(poly.map(([x, y]) => Vec2(x * U, y * U))), { friction: FRICTION })
    this.boardCorners = board.slice(0, 3).flat()
    this.placeBuild(0)
  }

  /** Multiplier for the next piece that joins the build: grows with the build's height. */
  get multiplier(): number {
    return 1 + MULTIPLIER_STEP * Math.floor(this.height / 10)
  }

  /** How far between two physics steps to draw (0..1). */
  get alpha(): number {
    return Math.min(1, this.acc / SUBSTEP)
  }

  /** The board as it should be drawn now, between physics steps. */
  get pose(): { boardX: number; tilt: number } {
    const a = this.alpha
    const p = this.prevBoard
    return { boardX: p.boardX + (this.boardX - p.boardX) * a, tilt: p.tilt + (this.tilt - p.tilt) * a }
  }

  /** A piece as it should be drawn now (a fused piece stays put on the build). */
  piecePose(p: Piece): Pose {
    if (p.state === 'fused') return p.pose
    const a = this.alpha
    return {
      x: p.prev.x + (p.pose.x - p.prev.x) * a,
      y: p.prev.y + (p.pose.y - p.prev.y) * a,
      angle: p.prev.angle + (p.pose.angle - p.prev.angle) * a,
    }
  }

  /**
   * Under a falling piece, the column it falls down (world cm): its left and
   * right edges and its bottom. It never moves sideways, so the column shows
   * where it will come down.
   */
  column(p: Piece): { x0: number; x1: number; bottom: number } {
    const e = extent(p.polys)
    return { x0: p.pose.x + e.x0, x1: p.pose.x + e.x1, bottom: this.piecePose(p).y + e.y0 }
  }

  /** The board's frame → world, for a board at x with this tilt (rolling on its round block). */
  static toWorld(boardX: number, tilt: number, x: number, y: number): [number, number] {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    // Rotate about the curve's centre, which rolls along: it moves back by r·tilt.
    const dx = x
    const dy = y - PIVOT_Y
    return [boardX - ROLL_RADIUS * tilt + dx * c - dy * s, PIVOT_Y + dx * s + dy * c]
  }

  static toBoard(boardX: number, tilt: number, wx: number, wy: number): [number, number] {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const dx = wx - (boardX - ROLL_RADIUS * tilt)
    const dy = wy - PIVOT_Y
    return [dx * c + dy * s, PIVOT_Y - dx * s + dy * c]
  }

  /** Advance by dt seconds; input -1 (slide left) .. 1 (slide right). */
  update(dt: number, input: number): BalanceEvent[] {
    const events: BalanceEvent[] = []
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.countdown)
      this.countdown -= dt
      const now = Math.ceil(this.countdown)
      if (this.countdown <= 0) {
        this.phase = 'running'
        events.push({ type: 'go' })
        dt = -this.countdown
        this.countdown = 0
      } else {
        if (now !== before) events.push({ type: 'count', n: now })
        return events
      }
    }
    this.acc += dt
    while (this.acc >= SUBSTEP) {
      this.acc -= SUBSTEP
      this.step(SUBSTEP, input, events)
    }
    return events
  }

  /** Drop a piece now, at world x (tests). */
  drop(x: number, type: string, orient = 0): Piece {
    return this.spawn([], x, type, orient)
  }

  /** The lowest point of the board and what is on it, in the room at this tilt (cm above the floor). */
  lowest(tilt = this.tilt): number {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    let low = Infinity
    const at = ([x, y]: P2) => {
      low = Math.min(low, PIVOT_Y + x * s + (y - PIVOT_Y) * c)
    }
    this.boardCorners.forEach(at)
    for (const f of this.fused) for (const poly of f.polys) poly.forEach(at)
    return low
  }

  private step(dt: number, input: number, events: BalanceEvent[]): void {
    const running = this.phase === 'running'
    this.prevBoard.boardX = this.boardX
    this.prevBoard.tilt = this.tilt
    for (const p of this.pieces) Object.assign(p.prev, p.pose)

    // Slide: towards where it is dragged, or as the keys say.
    const room = this.arenaHalf - BOARD_HALF
    const drag = running && this.dragTo !== null
    let want = 0
    if (drag) {
      const to = Math.max(-room, Math.min(room, this.dragTo!))
      want = Math.max(-DRAG_SPEED, Math.min(DRAG_SPEED, (to - this.boardX) * DRAG_GAIN))
    } else if (running) want = Math.max(-1, Math.min(1, input)) * SLIDE_SPEED
    const v0 = this.boardV
    this.boardV += (want - this.boardV) * (1 - Math.exp(-(drag ? DRAG_GRIP : SLIDE_GRIP) * dt))
    this.boardX += this.boardV * dt
    if (Math.abs(this.boardX) > room) {
      this.boardX = Math.sign(this.boardX) * room
      this.boardV = 0
    }
    this.accel = (this.boardV - v0) / dt
    this.rock(dt)
    this.placeBuild(dt)

    // Falling pieces keep their line: straight down, steady, unturned.
    for (const p of this.pieces) if (p.state === 'falling') p.body!.setLinearVelocity(Vec2(0, -p.fallSpeed * U))
    this.world.step(dt, 8, 3)

    for (const p of [...this.pieces]) this.follow(p, dt, running, events)

    if (running) {
      this.timeLeft -= dt
      if (this.timeLeft <= 0) {
        this.timeLeft = 0
        this.phase = 'over'
        events.push({ type: 'over' })
      }
    }
    if (this.phase === 'running') {
      this.spawnIn -= dt
      if (this.spawnIn <= 0) {
        this.spawn(events)
        const t = 1 - this.timeLeft / this.duration
        this.spawnIn = SPAWN_EVERY_START + (SPAWN_EVERY_END - SPAWN_EVERY_START) * t
      }
    }
  }

  /** Tip the board towards where its load puts it, without putting anything on it through the floor. */
  private rock(dt: number): void {
    let load = 0
    let mass = BOARD_MASS
    for (const f of this.fused) {
      load += f.piece.mass * f.cx
      mass += f.piece.mass
    }
    // Pieces still settling weigh on it too, where they touch it.
    for (const p of this.pieces) {
      if (p.state !== 'settling' || !this.touches(p.body!, this.build)) continue
      const c = this.build.getLocalPoint(p.body!.getWorldCenter())
      load += p.mass * (c.x / U)
      mass += p.mass
    }
    const tall = 1 + TALL_GAIN * this.height
    const target = Math.max(-MAX_TILT, Math.min(MAX_TILT, ((-LOAD_GAIN * load) / mass) * tall))
    this.spin += (STIFF * (target - this.tilt) - DAMP * this.spin + LEAN * this.accel) * dt
    let tilt = this.tilt + this.spin * dt
    if (Math.abs(tilt) > MAX_TILT) {
      tilt = Math.sign(tilt) * MAX_TILT
      this.spin = 0
    }
    if (this.lowest(tilt) < 0) {
      // Tip only as far as it can go.
      let ok = this.lowest(this.tilt) >= 0 ? this.tilt : 0
      let bad = tilt
      for (let i = 0; i < 12; i++) {
        const mid = (ok + bad) / 2
        if (this.lowest(mid) < 0) bad = mid
        else ok = mid
      }
      tilt = ok
      this.spin = 0
    }
    this.tilt = tilt
  }

  /** Move the board's body to where the board is, by its velocity, so what rests on it is carried along. */
  private placeBuild(dt: number): void {
    const [ox, oy] = BalanceGame.toWorld(this.boardX, this.tilt, 0, 0)
    const b = this.build
    if (dt <= 0) {
      b.setTransform(Vec2(ox * U, oy * U), this.tilt)
      return
    }
    const p = b.getPosition()
    b.setLinearVelocity(Vec2((ox * U - p.x) / dt, (oy * U - p.y) / dt))
    b.setAngularVelocity((this.tilt - b.getAngle()) / dt)
  }

  private touches(a: Body, other: Body | 'any'): boolean {
    for (let e = a.getContactList(); e; e = e.next) {
      if (!e.contact.isTouching()) continue
      if (other === 'any' || e.other === other) return true
    }
    return false
  }

  /** After a physics step: read where a piece is and move it on through its states. */
  private follow(p: Piece, dt: number, running: boolean, events: BalanceEvent[]): void {
    const body = p.body
    if (!body) return
    const pos = body.getPosition()
    p.pose.x = pos.x / U
    p.pose.y = pos.y / U
    p.pose.angle = body.getAngle()
    const gone = p.pose.y < -60 || Math.abs(p.pose.x) > this.arenaHalf + 80
    switch (p.state) {
      case 'falling':
        if (this.touches(body, 'any')) {
          // From its first touch it is a real body: it tips, rolls and slides.
          p.state = 'settling'
          p.timer = 0
          body.setFixedRotation(false)
          body.setGravityScale(1)
          events.push({ type: 'touch', id: p.id })
          if (this.touches(body, this.ground)) this.lose(p, events)
        } else if (gone) this.lose(p, events)
        break
      case 'settling':
        p.timer += dt
        if (gone || this.touches(body, this.ground) || p.timer > STRAY) this.lose(p, events)
        else if (running && p.timer >= SETTLE && this.touches(body, this.build)) this.fuse(p, events)
        break
      case 'lost':
        p.timer += dt
        if (p.timer >= LOST_STAYS || gone) {
          this.world.destroyBody(body)
          p.body = null
          this.pieces.splice(this.pieces.indexOf(p), 1)
          events.push({ type: 'gone', id: p.id })
        }
        break
    }
  }

  private lose(p: Piece, events: BalanceEvent[]): void {
    p.state = 'lost'
    p.timer = 0
    this.lostCount++
    events.push({ type: 'lost', id: p.id })
  }

  /** The piece becomes part of the build exactly as it lies, and scores. */
  private fuse(p: Piece, events: BalanceEvent[]): void {
    const body = p.body!
    const toBuild = (lx: number, ly: number): P2 => {
      const b = this.build.getLocalPoint(body.getWorldPoint(Vec2(lx * U, ly * U)))
      return [b.x / U, b.y / U]
    }
    const polys = p.polys.map((poly) => poly.map(([x, y]) => toBuild(x, y)))
    for (const poly of polys) this.build.createFixture(new Polygon(poly.map(([x, y]) => Vec2(x * U, y * U))), { friction: FRICTION })
    const centre = this.build.getLocalPoint(body.getWorldCenter())
    const [ox, oy] = toBuild(0, 0)
    const angle = body.getAngle() - this.build.getAngle()
    this.world.destroyBody(body)
    p.body = null
    p.state = 'fused'
    Object.assign(p.pose, { x: ox, y: oy, angle })
    Object.assign(p.prev, p.pose)
    this.fused.push({ piece: p, polys, cx: centre.x / U })
    for (const poly of polys) for (const [, y] of poly) this.height = Math.max(this.height, y - BOARD_TOP)
    const multiplier = this.multiplier
    p.points = Math.round(basePoints(p.type) * multiplier)
    this.score += p.points
    this.fusedCount++
    events.push({ type: 'fuse', id: p.id, points: p.points, multiplier })
  }

  /** The next part from the bag; the bag refills, shuffled, when it runs out. */
  private draw(): string {
    if (!this.bag.length) {
      for (const [type, n] of Object.entries(this.bagSpec)) for (let i = 0; i < n; i++) this.bag.push(type)
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]
      }
    }
    return this.bag.pop()!
  }

  private spawn(events: BalanceEvent[], at?: number, type = this.draw(), orient = Math.floor(this.random() * ORIENTATIONS.length)): Piece {
    const polys = outline(type, ORIENTATIONS[orient])
    const e = extent(polys)
    // Anywhere the board can reach, clear of the room's edges, and away from another falling piece's column if it can be.
    const lo = -this.arenaHalf + 4 - e.x0
    const hi = this.arenaHalf - 4 - e.x1
    let x = at ?? lo + this.random() * (hi - lo)
    if (at === undefined) {
      const clash = () =>
        this.pieces.some((q) => {
          if (q.state !== 'falling') return false
          const c = this.column(q)
          return Math.min(x + e.x1, c.x1) - Math.max(x + e.x0, c.x0) > -4
        })
      for (let tries = 0; tries < 6 && clash(); tries++) x = lo + this.random() * (hi - lo)
    }
    const y = SPAWN_Y - e.y0
    const t = 1 - this.timeLeft / this.duration
    const mass = PIECE_MASS[type]
    const body = this.world.createBody({
      type: 'dynamic',
      position: Vec2(x * U, y * U),
      fixedRotation: true,
      gravityScale: 0,
      // Foam on foam: wheels and pegs lying end-on roll, but not far.
      angularDamping: 3.5,
      linearDamping: 0.05,
    })
    const total = polys.reduce((s, poly) => s + area(poly), 0) * U * U
    for (const poly of polys)
      body.createFixture(new Polygon(poly.map(([px, py]) => Vec2(px * U, py * U))), { density: mass / total, friction: FRICTION, restitution: RESTITUTION })
    const p: Piece = {
      id: this.nextId++,
      type,
      orient,
      polys,
      mass,
      state: 'falling',
      pose: { x, y, angle: 0 },
      prev: { x, y, angle: 0 },
      fallSpeed: FALL_START + (FALL_END - FALL_START) * t,
      timer: 0,
      points: 0,
      body,
    }
    body.setUserData(p.id)
    this.pieces.push(p)
    events.push({ type: 'spawn', id: p.id })
    return p
  }
}
