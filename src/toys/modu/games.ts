// The Dreamer set's minigames. Kept apart from the product data (dreamer.ts),
// which scripts and tests load in Node: games bring DOM and CSS with them.
import type { MinigameDef } from '../../engine/minigame'
import { driftMinigame } from '../../games/drift/DriftMinigame'

/** The two builds on swirly wheels drift round a living room. */
export const DREAMER_GAMES: readonly MinigameDef[] = ['scooter-board', 'long-ride'].map((id) =>
  driftMinigame(id, { casterTypes: ['swirlyWheel'] }),
)
