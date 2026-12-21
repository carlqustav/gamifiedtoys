// Contract between the toy-agnostic assembly view and a toy's mesh factory.
import type { Object3D } from 'three'
import type { Colorway, PartType } from './kit'

export interface PartVisual {
  /** Root object; the assembly view sets its position and rotation. */
  readonly object: Object3D
  /** Paint these hole ids highlighted (blocks only). */
  setHighlighted?(holeIds: ReadonlySet<string>): void
  dispose?(): void
}

export interface VisualFactory {
  /**
   * A part in the factory's colourway, or a block in `colorway`'s foam colour
   * when one is given (Balance Tower's falling blocks).
   */
  create(type: PartType, colorway?: Colorway): PartVisual
  setColorway(c: Colorway): void
  /** Disposes shared geometries and materials. */
  dispose(): void
}
