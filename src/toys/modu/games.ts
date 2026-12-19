// The Dreamer set's minigames. Kept apart from the product data (dreamer.ts),
// which scripts and tests load in Node: games bring DOM and CSS with them.
import type { MinigameDef } from '../../engine/minigame'
import { driftMinigame } from '../../games/drift/DriftMinigame'

/**
 * The two builds on swirly wheels drift round a living room, with the
 * gingerbread toddler on board holding the handles (build-local cm; the
 * seat height is found on the build).
 */
export const DREAMER_GAMES: readonly MinigameDef[] = [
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
]
