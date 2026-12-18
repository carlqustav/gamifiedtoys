// Contract for the per-build minigames that come later (none exist yet; the
// "Mini game" button on the finished-build slide is a placeholder until then).
//
// A game runs inside the same three.js world as the building guide instead of
// a separate scene: it gets the live viewer (renderer, scene, camera, orbit
// controls and the render-on-demand loop via addHook) and the finished build
// with every part addressable by its placement id. When it stops it removes
// what it added and puts back what it moved, so the guide carries on as before.
import type { AssemblyView } from './assembly/AssemblyView'
import type { Build, Lang, Text } from './kit'
import type { Viewer } from './Viewer'

export interface MinigameContext {
  readonly viewer: Viewer
  /** The finished build, assembled. */
  readonly assembly: AssemblyView
  readonly build: Build
  readonly lang: Lang
  /** Element above the canvas for the game's own HUD (score, hints). */
  readonly hud: HTMLElement
  /** Ask the host to end the game and return to the finished build. */
  exit(): void
}

export interface Minigame {
  start(ctx: MinigameContext): void
  /** Undo everything start() and play changed. */
  stop(): void
}

export interface MinigameDef {
  /** Build id the game belongs to. */
  readonly build: string
  readonly title: Text
  readonly create: () => Minigame
}
