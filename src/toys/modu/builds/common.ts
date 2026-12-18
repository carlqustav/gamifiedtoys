// Shared helpers for authoring MODU builds.
//
// Conventions (world cm): +y up, the build stands around x = 0, the parts
// tray is laid out in front (+z). Block positions are bounding-box centres.
//   base   upright: top at centre + 5, wing bottoms at centre - 2, lowest point centre - 5
//          FLIPPED  = [0, 0, 180] (stepped side up)
//   round  curved side up by default, length along x
//          ROUND_DOWN      = [180, 0, 0]  curved side down
//          ROUND_DOWN_Z    = [180, 90, 0] curved side down, length along z
//          ROUND_STANDING  = [0, -90, 90] standing on its end, flat face towards +z
//   square lying flat by default; SQUARE_STANDING = [0, 0, 90] 20 cm tall, big faces towards ±x
//   angle  slope towards +x by default; ANGLE_BACK = [0, 180, 0] slope towards -x
//          upside down (slope underneath): [0, 0, 180] faces its flat end to +x, [180, 0, 0] to -x
import { Author } from '../../../engine/author'
import type { BuildMeta, Text } from '../../../engine/kit'
import type { Vec3 } from '../../../engine/math'
import { MODU_PARTS } from '../parts'
import { DREAMER_BUILDS } from './catalog'

export const t = (en: string, tr: string): Text => ({ en, tr })

export const FLIPPED: Vec3 = [0, 0, 180]
export const ROUND_DOWN: Vec3 = [180, 0, 0]
export const ROUND_DOWN_Z: Vec3 = [180, 90, 0]
export const ROUND_STANDING: Vec3 = [0, -90, 90]
export const SQUARE_STANDING: Vec3 = [0, 0, 90]
export const ANGLE_BACK: Vec3 = [0, 180, 0]
export const ANGLE_UPSIDE_DOWN_FLAT_RIGHT: Vec3 = [0, 0, 180]
export const ANGLE_UPSIDE_DOWN_FLAT_LEFT: Vec3 = [180, 0, 0]

export const author = () => new Author(MODU_PARTS)

export function meta(id: string): BuildMeta {
  const m = DREAMER_BUILDS.find((b) => b.id === id)
  if (!m) throw new Error(`No catalog entry for ${id}`)
  return m
}
