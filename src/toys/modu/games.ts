// The Dreamer set's minigames. Kept apart from the product data (dreamer.ts),
// which scripts and tests load in Node: games bring DOM and CSS with them.
import type { MinigameDef } from '../../engine/minigame'
import { balanceMinigame } from '../../games/balance/BalanceMinigame'
import { driftMinigame } from '../../games/drift/DriftMinigame'
import { DREAMER_COLORWAYS } from './colorways'
import { DREAMER_INVENTORY } from './parts'

/**
 * Balance Tower on the Balance Board; Living Room Drift on the builds on
 * swirly wheels, with the gingerbread cookie on board holding the handles
 * (build-local cm; the seat height is found on the build).
 */
export const DREAMER_GAMES: readonly MinigameDef[] = [
  // Balance Tower: catch the set's spare blocks, in all four colourways, on the Balance Board and build high.
  balanceMinigame('balance-board', DREAMER_INVENTORY, DREAMER_COLORWAYS),
  // Handles: two short pegs at the +x end of the base.
  driftMinigame('scooter-board', {
    casterTypes: ['swirlyWheel'],
    rider: {
      seat: [2, 0],
      hands: [
        [20, 17, -10],
        [20, 17, 10],
      ],
    },
  }),
  // Each seat's handles are at its -x end, so it rides towards -x, the
  // toddler on the front seat.
  driftMinigame('long-ride', {
    casterTypes: ['swirlyWheel'],
    forward: -1,
    rider: {
      seat: [-8, 0],
      hands: [
        [-25, 31, 5],
        [-25, 31, -5],
      ],
    },
  }),
  // Sitting in the cart, facing the round push handle at its -x end and
  // holding its flat face.
  driftMinigame('wheely-cart', {
    casterTypes: ['swirlyWheel'],
    forward: -1,
    rider: {
      seat: [6, 0],
      hands: [
        [-5, 35, 6],
        [-5, 35, -6],
      ],
    },
  }),
  // On the round seat, close to the angle-block head, hands on its top.
  driftMinigame('swirly-ride', {
    casterTypes: ['swirlyWheel'],
    rider: {
      seat: [-6, 0],
      hands: [
        [3, 27, -6],
        [3, 27, 6],
      ],
    },
  }),
]
