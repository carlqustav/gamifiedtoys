// Contract for the per-build minigames. A product lists its games
// (Product.minigames); the finished-build slide offers a build's game with its
// "Mini game" button, and shows the button as "Soon" for builds without one.
// Games: src/games/drift (the builds on swirly wheels) and src/games/balance
// (the Balance Board).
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
  /** The guide's language changed mid-game: say everything again in it. */
  setLang(lang: Lang): void
  /** Undo everything start() and play changed. */
  stop(): void
}

export interface MinigameDef {
  /** The game, shared by every build it runs on: its best score is kept under this id (see scores.ts). */
  readonly id: string
  /** Build id the game belongs to. */
  readonly build: string
  readonly title: Text
  /** One line about the game, for the catalog's Games tab. */
  readonly blurb?: Text
  readonly create: () => Minigame
}
