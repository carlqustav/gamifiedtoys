import { describe, expect, it } from 'vitest'
import { BalanceGame, BOARD_HALF, BOARD_TOP, MAX_TILT, PIECE_H, PIECE_W, ROW_BONUS, SPILL, type BalanceEvent, type PieceKind } from '../src/games/balance/game'

/** A running round with no countdown and no blocks falling on their own. */
function running(arenaHalf = 150): BalanceGame {
  const g = new BalanceGame({ arenaHalf, countdown: 0, random: () => 0.5 })
  hold(g)
  return g
}

let ids = 1000
/**
 * Drop a block a little above the stack so that it lands at board-frame x
 * (the board may be tilted), and let it land.
 */
function drop(g: BalanceGame, kind: PieceKind, x: number, input = 0): BalanceEvent[] {
  const [wx] = BalanceGame.toWorld(g.boardX, g.tilt, x, BOARD_TOP + (g.height + 1) * PIECE_H)
  g.falling = { id: ids++, kind, x: wx, y: BOARD_TOP + (g.height + 2) * PIECE_H, vy: 80 }
  const events: BalanceEvent[] = []
  for (let i = 0; i < 240 && g.falling; i++) events.push(...g.update(1 / 60, input))
  hold(g)
  return events
}

/** Keep the round's own blocks from falling while a test drops its own. */
function hold(g: BalanceGame): void {
  ;(g as unknown as { spawnIn: number }).spawnIn = 1e9
}

function settle(g: BalanceGame, seconds: number, input = 0): BalanceEvent[] {
  const events: BalanceEvent[] = []
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...g.update(1 / 60, input))
  return events
}

describe('Balance Tower', () => {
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

  it('catches a block in the middle and stays level', () => {
    const g = running()
    const events = drop(g, 'square', 0)
    expect(events).toContainEqual(expect.objectContaining({ type: 'land', points: 10 }))
    expect(g.stack).toHaveLength(1)
    expect(g.stack[0].level).toBe(0)
    settle(g, 2)
    expect(Math.abs(g.tilt)).toBeLessThan(0.01)
    expect(g.score).toBe(10)
  })

  it('stacks a block on another one row up, for more points', () => {
    const g = running()
    drop(g, 'square', 0)
    const events = drop(g, 'square', 2)
    expect(events).toContainEqual(expect.objectContaining({ type: 'land', points: 20 }))
    expect(g.height).toBe(2)
  })

  it('tips towards the side with the weight', () => {
    const g = running()
    drop(g, 'square', -15)
    settle(g, 2)
    // Positive tilt lifts the right end: the left end, with the block, goes down.
    expect(g.tilt).toBeGreaterThan(0.05)
    expect(g.tilt).toBeLessThan(SPILL)
  })

  it('steadies when the board slides towards its low side', () => {
    const still = running()
    const slid = running()
    for (const g of [still, slid]) {
      drop(g, 'square', -15)
      settle(g, 2)
    }
    // Low side is the left: sliding left leans the stack back to the right.
    settle(still, 0.25)
    settle(slid, 0.25, -1)
    expect(slid.tilt).toBeLessThan(still.tilt - 0.025)
  })

  it('lets the top block slide off when tipped too far, taking its points', () => {
    const g = running()
    drop(g, 'square', -17)
    drop(g, 'square', -17)
    settle(g, 1.5)
    expect(g.spills).toBe(0)
    // A third one on that side is one too many.
    const before = g.score + 30
    const events = [...drop(g, 'square', -17), ...settle(g, 1.5)]
    const spill = events.find((e) => e.type === 'spill')
    expect(spill).toBeDefined()
    expect(spill).toMatchObject({ dir: -1 })
    expect(g.spills).toBeGreaterThan(0)
    expect(g.score).toBeLessThan(before)
    expect(Math.abs(g.tilt)).toBeLessThanOrEqual(MAX_TILT)
  })

  it('clears a row filled from end to end', () => {
    const g = running()
    drop(g, 'round', -10)
    const events = drop(g, 'square', 15)
    expect(events).toContainEqual(expect.objectContaining({ type: 'row', points: ROW_BONUS }))
    expect(g.stack).toHaveLength(0)
    expect(g.rows).toBe(1)
    expect(g.score).toBe(10 + 10 + ROW_BONUS)
  })

  it('drops what was above a cleared row by one row', () => {
    const g = running()
    drop(g, 'round', -10)
    drop(g, 'square', -10)
    expect(g.stack.find((p) => p.kind === 'square')!.level).toBe(1)
    drop(g, 'square', 15)
    expect(g.stack).toHaveLength(1)
    expect(g.stack[0].level).toBe(0)
  })

  it('misses a block that falls beside the board', () => {
    const g = running()
    g.falling = { id: 1, kind: 'square', x: 100, y: 60, vy: 80 }
    const events = settle(g, 2)
    expect(events).toContainEqual({ type: 'miss', id: 1 })
    expect(g.stack).toHaveLength(0)
  })

  it('catches a block wherever it touches, hanging off or not', () => {
    const g = running()
    // Its middle is past the board's end, but it touches the board: caught.
    g.falling = { id: 2, kind: 'square', x: BOARD_HALF + 4, y: 60, vy: 80 }
    expect(settle(g, 2)).toContainEqual(expect.objectContaining({ type: 'land', id: 2 }))
    // One that only grazes the edge falls past.
    const h = running()
    h.falling = { id: 3, kind: 'square', x: BOARD_HALF + PIECE_W.square / 2 - 0.5, y: 60, vy: 80 }
    expect(settle(h, 2)).toContainEqual({ type: 'miss', id: 3 })
  })

  it('catches a block on the first block it touches, even over a gap', () => {
    const g = running()
    drop(g, 'square', -15)
    // Half over the square, half over the empty board: it sits on the square.
    const events = drop(g, 'square', 0)
    expect(events).toContainEqual(expect.objectContaining({ type: 'land', points: 20 }))
    expect(g.stack.at(-1)!.level).toBe(1)
  })

  it('finds a block to fill a gap in the lowest unfinished row', () => {
    const g = running()
    // An empty board: a round, flush with one end, leaving room for a square.
    const first = g.gapToFill()!
    expect(first.kind).toBe('round')
    expect(Math.abs(first.x)).toBeCloseTo(BOARD_HALF - PIECE_W.round / 2, 6)
    drop(g, 'round', first.x)
    const second = g.gapToFill()!
    expect(PIECE_W[second.kind]).toBe(20)
    expect(second.x).toBeCloseTo(-Math.sign(first.x) * (BOARD_HALF - 10), 6)
    // And that block clears the row.
    expect(drop(g, second.kind, second.x)).toContainEqual(expect.objectContaining({ type: 'row' }))
  })

  it('sends most blocks over a gap they fit', () => {
    let fits = 0
    for (let seed = 1; seed <= 40; seed++) {
      let a = seed * 2654435761
      const random = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296)
      const g = new BalanceGame({ arenaHalf: 72, countdown: 0, random })
      settle(g, 1)
      const f = g.falling!
      const [bx] = BalanceGame.toBoard(g.boardX, g.tilt, f.x, BOARD_TOP)
      if (Math.abs(Math.abs(bx) - (BOARD_HALF - PIECE_W[f.kind] / 2)) < 0.5) fits++
    }
    expect(fits).toBeGreaterThan(20)
  })

  it('slides the board to where it is dragged, and stops there when let go', () => {
    const g = running()
    g.dragTo = 30
    settle(g, 1)
    expect(g.boardX).toBeCloseTo(30, 0)
    g.dragTo = null
    const at = g.boardX
    settle(g, 1)
    expect(Math.abs(g.boardX - at)).toBeLessThan(2)
    // Dragged past the end of the room, it stops at the end.
    g.dragTo = 500
    settle(g, 2)
    expect(g.boardX).toBeCloseTo(150 - BOARD_HALF, 6)
  })

  it('leans the stack back when the board is dragged towards its low side', () => {
    const still = running()
    const dragged = running()
    for (const g of [still, dragged]) {
      drop(g, 'square', -15)
      settle(g, 2)
    }
    dragged.dragTo = dragged.boardX - 40
    settle(still, 0.25)
    settle(dragged, 0.25)
    expect(dragged.tilt).toBeLessThan(still.tilt - 0.025)
  })

  it('keeps the board inside the room', () => {
    const g = running(80)
    settle(g, 3, 1)
    expect(g.boardX).toBeCloseTo(80 - BOARD_HALF, 6)
    settle(g, 3, -1)
    expect(g.boardX).toBeCloseTo(-(80 - BOARD_HALF), 6)
  })

  it('runs a one-minute round, then stops sending blocks', () => {
    const g = new BalanceGame({ arenaHalf: 150, countdown: 0, random: () => 0.3 })
    const events = settle(g, 61)
    expect(events.filter((e) => e.type === 'over')).toHaveLength(1)
    expect(events.some((e) => e.type === 'spawn')).toBe(true)
    expect(g.phase).toBe('over')
    const after = settle(g, 5)
    expect(after.some((e) => e.type === 'spawn')).toBe(false)
  })

  it('draws the board between physics steps', () => {
    const g = running()
    settle(g, 0.5, 1)
    const a = g.pose.boardX
    g.update(0.004, 1)
    const b = g.pose.boardX
    // Less than one physics step later, the drawn board has still moved on.
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThanOrEqual(g.boardX + 1e-9)
  })
})
