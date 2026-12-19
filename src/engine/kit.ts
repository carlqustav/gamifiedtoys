// Generic model for a construction toy and its builds. Nothing here is MODU
// specific: another toy provides its own part types and builds in this shape.
import type { Box3, Quat, Vec3 } from './math'
import type { MinigameDef } from './minigame'

export type Lang = 'tr' | 'en'
export type Text = Readonly<Record<Lang, string>>

export interface Pose {
  readonly pos: Vec3
  readonly quat: Quat
}

/** block: structural piece with holes. peg: connector. wheel: mounts on a peg. caster: plugs into a hole. */
export type PartKind = 'block' | 'peg' | 'wheel' | 'caster'

export interface HoleDef {
  readonly id: string
  /** Centre of the opening on the surface, part-local. */
  readonly pos: Vec3
  /** Outward surface normal at the opening (orients the hole decal). */
  readonly normal: Vec3
  /** Drilling direction into the part. Defaults to -normal; differs on slopes and curves. */
  readonly axis?: Vec3
}

export interface PartType {
  readonly id: string
  readonly kind: PartKind
  readonly name: Text
  /** Part-local bounding box. Not necessarily centred (casters hang below their mount point). */
  readonly bounds: Box3
  /** Orientation when lying on the parts tray. */
  readonly rest: Quat
  readonly holes: readonly HoleDef[]
  /**
   * Pegs: extent along local +Y with the collar at the origin, as
   * [end inside the hole (< 0), free end (> 0)]. Symmetric pegs are [-L/2, L/2].
   */
  readonly span?: readonly [number, number]
}

export interface Placement {
  readonly id: string
  readonly type: string
  /** Final pose in the finished build (world, cm). */
  readonly pose: Pose
  /** Unit vector from the final position towards the approach point (where insertion starts). */
  readonly enterDir: Vec3
  /** Distance of the approach point from the final position, cm. */
  readonly approach: number
  /** 1-based action step that adds this part. */
  readonly step: number
  /** Stagger order inside the step (0 goes first). */
  readonly order: number
}

export interface StepDef {
  readonly text: Text
  readonly tip?: Text
}

export type Category = 'ride' | 'balance' | 'furniture' | 'climb' | 'pretend'

export interface BuildMeta {
  readonly id: string
  readonly name: Text
  /** Page in the manufacturer's booklet. */
  readonly page: number
  /** Age range in years. */
  readonly ages: readonly [number, number]
  /** Booklet's build time in minutes (0.25 = 15 s). */
  readonly minutes: number
  readonly categories: readonly Category[]
  readonly description: Text
  /** The booklet's tip bubble, if the page has one. */
  readonly tip?: Text
}

export interface Build extends BuildMeta {
  readonly steps: readonly StepDef[]
  readonly parts: readonly Placement[]
  /** Show the swirly-wheel safety note on the Play step. */
  readonly safety?: boolean
}

export interface Colorway {
  readonly id: string
  readonly name: Text
  /** Foam blocks and foam wheels. */
  readonly block: string
  /** Pegs, wheel hubs, caster bodies. */
  readonly accent: string
}

/** A product: one physical set with its parts, colourways and builds. One HTML file each. */
export interface Product {
  readonly id: string
  readonly name: Text
  readonly brand: string
  readonly partTypes: Readonly<Record<string, PartType>>
  /** What is in the box, by part type id. */
  readonly inventory: Readonly<Record<string, number>>
  readonly colorways: readonly Colorway[]
  /** All builds from the booklet; entries without steps are listed but not yet animated. */
  readonly builds: readonly (Build | BuildMeta)[]
  readonly bookletUrl?: string
  /** Games played with a finished build, in the same 3D scene (see minigame.ts). */
  readonly minigames?: readonly MinigameDef[]
  /** A picture of each build (URL by build id) for the catalog; builds without one get a 3D render. */
  readonly pictures?: Readonly<Record<string, string>>
}

export const isAuthored = (b: Build | BuildMeta): b is Build => 'steps' in b && 'parts' in b
