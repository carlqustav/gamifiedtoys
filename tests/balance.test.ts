import { describe, expect, it } from 'vitest'
import {
  BALANCE_BOARD_BAG,
  BalanceGame,
  BOARD_HALF,
  BOARD_TOP,
  leftovers,
  MAT_TOP,
  SETTLE,
  SPAWN_EVERY_END,
  SPAWN_EVERY_START,
  type BalanceEvent,
  type Piece,
} from '../src/games/balance/game'
import { area, extent, MAX_VERTICES, ORIENTATIONS, outline } from '../src/games/balance/shapes'
import { balanceBoard } from '../src/toys/modu/builds/balanceBoard'
import { DREAMER_INVENTORY } from '../src/toys/modu/parts'

const STEP = 1 / 60

/** A running round with no countdown and no pieces falling on their own. */
function running(arenaHalf = 150): BalanceGame {
  const g = new BalanceGame({ arenaHalf, countdown: 0, random: () => 0.5 })
  hold(g)
  return g
}

/** Keep the round's own pieces from falling while a test drops its own. */
function hold(g: BalanceGame): void {
  ;(g as unknown as { spawnIn: number }).spawnIn = 1e9
}

function run(g: BalanceGame, seconds: number, input = 0): BalanceEvent[] {
  const events: BalanceEvent[] = []
  for (let t = 0; t < seconds; t += STEP) events.push(...g.update(STEP, input))
  return events
}

/** Run until the piece has joined the build or is lost (at most 8 s). */
function land(g: BalanceGame, p: Piece, input = 0): BalanceEvent[] {
  const events: BalanceEvent[] = []
  for (let t = 0; t < 8 && (p.state === 'falling' || p.state === 'settling'); t += STEP) events.push(...g.update(STEP, input))
  return events
}

/** The orientation that shows this part w wide and h tall. */
function turned(type: string, w: number, h: number): number {
  const i = ORIENTATIONS.findIndex((m) => {
    const e = extent(outline(type, m))
    return Math.abs(e.x1 - e.x0 - w) < 0.2 && Math.abs(e.y1 - e.y0 - h) < 0.2
  })
  if (i < 0) throw new Error(`${type} is never ${w} × ${h}`)
  return i
}

describe('Balance Tower: the pieces', () => {
  it('drops the set’s blocks that the Balance Board leaves over, and no pegs or wheels', () => {
    expect(leftovers(DREAMER_INVENTORY, balanceBoard().parts.map((p) => p.type))).toEqual(BALANCE_BOARD_BAG)
    expect(BALANCE_BOARD_BAG).toEqual({ square: 2, round: 1, angle: 2 })
  })

  it('draws every piece in the bag once before the bag refills', () => {
    const g = running()
    const draw = () => (g as unknown as { draw(): string }).draw()
    const total = Object.values(BALANCE_BOARD_BAG).reduce((a, b) => a + b, 0)
    for (let round = 0; round < 2; round++) {
      const counts: Record<string, number> = {}
      for (let i = 0; i < total; i++) {
        const t = draw()
        counts[t] = (counts[t] ?? 0) + 1
      }
      expect(counts).toEqual(BALANCE_BOARD_BAG)
    }
  })

  it('has 24 different quarter-turns', () => {
    expect(new Set(ORIENTATIONS.map((m) => m.join(','))).size).toBe(24)
    for (const m of ORIENTATIONS) {
      const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
      expect(det).toBe(1)
    }
  })

  it('gives every part a convex outline in every turn', () => {
    for (const type of Object.keys(BALANCE_BOARD_BAG)) {
      for (const m of ORIENTATIONS) {
        const polys = outline(type, m)
        expect(polys.length).toBeGreaterThan(0)
        for (const p of polys) {
          expect(p.length).toBeGreaterThanOrEqual(3)
          expect(p.length).toBeLessThanOrEqual(MAX_VERTICES)
          expect(area(p)).toBeGreaterThan(0.5)
        }
      }
    }
  })

  it('shows a square block 20 × 10, 20 × 20 or 10 × 20 from the front', () => {
    const sizes = new Set(
      ORIENTATIONS.map((m) => {
        const e = extent(outline('square', m))
        return `${Math.round(e.x1 - e.x0)}x${Math.round(e.y1 - e.y0)}`
      }),
    )
    expect([...sizes].sort()).toEqual(['10x20', '20x10', '20x20'])
  })
})

describe('Balance Tower: the round', () => {
  it('maps between the board and the room both ways, tilted or not', () => {
    for (const [bx, tilt] of [
      [0, 0],
      [40, 0.2],
      [-70, -0.35],
    ]) {
      for (const [x, y] of [
        [0, BOARD_TOP],
        [BOARD_HALF, BOARD_TOP + 30],
        [-12, 4],
      ]) {
        const [wx, wy] = BalanceGame.toWorld(bx, tilt, x, y)
        const [lx, ly] = BalanceGame.toBoard(bx, tilt, wx, wy)
        expect(lx).toBeCloseTo(x, 6)
        expect(ly).toBeCloseTo(y, 6)
      }
    }
  })

  it('takes less time for a piece to join the build than between two pieces', () => {
    expect(SETTLE).toBeLessThan(SPAWN_EVERY_END)
    expect(SETTLE).toBeLessThan(SPAWN_EVERY_START)
  })

  it('drops a piece straight down, unturned, even while the board moves under it', () => {
    const g = running()
    const p = g.drop(10, 'square')
    g.dragTo = 40
    const x = p.pose.x
    const col = g.column(p)
    for (;;) {
      g.update(STEP, 0)
      if (p.state !== 'falling') break
      expect(p.pose.x).toBe(x)
      expect(p.pose.angle).toBe(0)
      // The column under it stays put too.
      const c = g.column(p)
      expect(c.x0).toBe(col.x0)
      expect(c.x1).toBe(col.x1)
      expect(c.x1 - c.x0).toBeCloseTo(20, 6)
    }
  })

  it('makes a piece part of the build SETTLE seconds after it lands, and scores it then', () => {
    const g = running()
    const p = g.drop(0, 'square')
    let touched = -1
    let fused = -1
    let t = 0
    while (p.state !== 'fused' && t < 8) {
      for (const e of g.update(STEP, 0)) {
        if (e.type === 'touch' && e.id === p.id) touched = t
        if (e.type === 'fuse' && e.id === p.id) fused = t
      }
      if (fused < 0) expect(g.score).toBe(0)
      t += STEP
    }
    expect(p.state).toBe('fused')
    expect(fused - touched).toBeGreaterThan(SETTLE - 2 * STEP)
    expect(fused - touched).toBeLessThan(SETTLE + 2 * STEP)
    expect(g.score).toBe(p.points)
    expect(p.points).toBeGreaterThan(0)
    expect(g.fusedCount).toBe(1)
    // It lies on the board's top, level.
    expect(p.pose.y - 5).toBeCloseTo(BOARD_TOP, 0)
    expect(p.pose.angle).toBeCloseTo(0, 2)
  })

  it('grows the multiplier with the build’s height', () => {
    const g = running()
    expect(g.multiplier).toBe(1)
    const pieces = [0, 1, 2].map(() => {
      const p = g.drop(0, 'square')
      land(g, p)
      return p
    })
    expect(pieces.map((p) => p.state)).toEqual(['fused', 'fused', 'fused'])
    expect(g.height).toBeGreaterThan(29)
    expect(g.multiplier).toBeGreaterThanOrEqual(2.5)
    // Each piece higher up scored more than the one under it.
    expect(pieces[1].points).toBeGreaterThan(pieces[0].points)
    expect(pieces[2].points).toBeGreaterThan(pieces[1].points)
  })

  it('loses a piece that falls beside the board, with no points', () => {
    const g = running()
    const p = g.drop(70, 'square')
    const events = land(g, p)
    expect(p.state).toBe('lost')
    expect(g.lostCount).toBe(1)
    expect(g.score).toBe(0)
    expect(events.some((e) => e.type === 'lost' && e.id === p.id)).toBe(true)
    // It lies on the mat for a moment, then is gone.
    expect(run(g, 2).some((e) => e.type === 'gone' && e.id === p.id)).toBe(true)
    expect(g.pieces).not.toContain(p)
  })

  it('lets a piece hanging off the board’s end tip off and be lost', () => {
    const g = running()
    // Its centre 6 cm past the end: most of it hangs over nothing.
    const p = g.drop(BOARD_HALF + 6, 'square')
    land(g, p)
    expect(p.state).toBe('lost')
    expect(g.score).toBe(0)
  })

  it('never loses a piece that joined the build, however the board is thrown about', () => {
    const g = running()
    const p = g.drop(-15, 'square')
    land(g, p)
    expect(p.state).toBe('fused')
    const score = g.score
    for (let i = 0; i < 6; i++) {
      g.dragTo = i % 2 ? 120 : -120
      run(g, 0.5)
    }
    expect(p.state).toBe('fused')
    expect(g.pieces).toContain(p)
    expect(g.score).toBe(score)
    expect(g.lostCount).toBe(0)
  })

  it('tips towards the side with the weight', () => {
    const g = running()
    land(g, g.drop(-15, 'square'))
    run(g, 2)
    // Positive tilt lifts the right end: the left end, with the block, goes down.
    expect(g.tilt).toBeGreaterThan(0.05)
  })

  it('never tips what is on the build through the floor', () => {
    const g = running()
    // A square block lying flat on the board's left end, sticking out past it.
    land(g, g.drop(-12, 'square'))
    land(g, g.drop(-22, 'square', turned('square', 20, 10)))
    land(g, g.drop(-18, 'square'))
    for (let t = 0; t < 4; t += STEP) {
      g.update(STEP, 0)
      expect(g.lowest()).toBeGreaterThan(-0.01)
    }
    expect(g.tilt).toBeGreaterThan(0)
  })

  it('steadies when the board slides towards its low side', () => {
    const still = running()
    const slid = running()
    for (const g of [still, slid]) {
      land(g, g.drop(-15, 'square'))
      run(g, 2)
    }
    // Low side is the left: sliding left leans the load back to the right.
    run(still, 0.25)
    run(slid, 0.25, -1)
    expect(slid.tilt).toBeLessThan(still.tilt - 0.025)
  })

  it('slides the board to where it is dragged, and stops there when let go', () => {
    const g = running()
    g.dragTo = 30
    run(g, 1)
    expect(g.boardX).toBeCloseTo(30, 0)
    g.dragTo = null
    const at = g.boardX
    run(g, 1)
    expect(Math.abs(g.boardX - at)).toBeLessThan(2)
    // Dragged past the end of the room, it stops at the end.
    g.dragTo = 500
    run(g, 2)
    expect(g.boardX).toBeCloseTo(150 - BOARD_HALF, 6)
  })

  it('keeps the board inside the room', () => {
    const g = running(80)
    run(g, 3, 1)
    expect(g.boardX).toBeCloseTo(80 - BOARD_HALF, 6)
    run(g, 3, -1)
    expect(g.boardX).toBeCloseTo(-(80 - BOARD_HALF), 6)
  })

  it('runs a one-minute round of pieces from the bag, then stops sending them', () => {
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const g = new BalanceGame({ arenaHalf: 72, countdown: 0, random })
    const events = run(g, 61)
    expect(events.filter((e) => e.type === 'over')).toHaveLength(1)
    const spawns = events.filter((e) => e.type === 'spawn').length
    // One every 2.4 s at first and every 1.7 s at the end.
    expect(spawns).toBeGreaterThanOrEqual(25)
    expect(spawns).toBeLessThanOrEqual(36)
    expect(g.phase).toBe('over')
    expect(run(g, 5).some((e) => e.type === 'spawn')).toBe(false)
    // Nothing ever sinks through the mat.
    for (const p of g.pieces) if (p.state !== 'fused') expect(p.pose.y).toBeGreaterThan(MAT_TOP - 1)
  })

  it('draws the board and the pieces between physics steps', () => {
    const g = running()
    const p = g.drop(0, 'square')
    run(g, 0.5, 1)
    const a = g.pose.boardX
    const ya = g.piecePose(p).y
    g.update(0.004, 1)
    // Less than one physics step later, the drawn board and piece have still moved on.
    expect(g.pose.boardX).toBeGreaterThan(a)
    expect(g.pose.boardX).toBeLessThanOrEqual(g.boardX + 1e-9)
    expect(g.piecePose(p).y).toBeLessThan(ya)
  })
})
