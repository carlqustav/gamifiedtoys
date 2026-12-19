// Booklet p. 61. The base stands on its long edge as the tower, 30 cm tall.
// On one side, steps up: an angle block, then a square with a second angle on
// top. On the other side a round block runs out to a standing round block.
//
// The booklet pegs the upper angle straight into the base and puts the square
// on it; here the square is pegged to the base and carries the angle, so that
// no two pegs cross inside a block.
import type { Vec3 } from '../../../engine/math'
import { author, meta, ROUND_STANDING, t } from './common'

/** Base on its long edge, flat face (with all the holes) towards +z. */
const BASE_ON_EDGE: Vec3 = [90, 0, 0]
/** Angle with its slope towards +z. */
const ANGLE_FORWARD: Vec3 = [0, -90, 0]
/** Round lying along z, curved side up. */
const ROUND_ALONG_Z: Vec3 = [0, 90, 0]

export function jumpTower() {
  const a = author()

  a.step(t('Stand the base up on its long edge: the tower.', 'Tabanı uzun kenarının üzerine dik koy: kule.'))
  const tower = a.block('base', [0, 15, 0], { rot: BASE_ON_EDGE })

  a.step(t('Push two short pegs into the lowest holes of its flat face.', 'Düz yüzündeki en alt deliklere iki kısa pim tak.'))
  a.pegs('short', tower, 'front', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Slide a square block onto them, lying flat.', 'Bir kare bloğu yatık olarak pimlere geçir.'))
  const step2 = a.block('square', [0, 5, 15], { from: 'front' })

  a.step(t('Push a short peg into its top, at the outer edge.', 'Üstüne, dış kenara bir kısa pim tak.'))
  a.pegs('short', step2, 'top', [[5, 20]])

  a.step(t('Press an angle block onto it, slope facing out: the second step.', 'Açılı bloğu eğimli yüzü dışa bakacak şekilde bastır: ikinci basamak.'))
  a.block('angle', [0, 15, 15], { rot: ANGLE_FORWARD })

  a.step(t('Push a long peg into the outer side of the square block.', 'Kare bloğun dış yanına bir uzun pim tak.'))
  a.pegs('long', step2, 'front', [[-5, 5]])

  a.step(t('Slide the second angle block onto it, slope facing out: the first step.', 'İkinci açılı bloğu eğimli yüzü dışa bakacak şekilde geçir: ilk basamak.'))
  a.block('angle', [0, 5, 35], { rot: ANGLE_FORWARD, from: 'front' })

  a.step(t('Now the other side: two short pegs into the lowest holes there.', 'Şimdi öbür taraf: oradaki en alt deliklere iki kısa pim tak.'))
  a.pegs('short', tower, 'back', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Slide a round block onto them, curved side up.', 'Bir yuvarlak bloğu kavisli yüzü üstte olacak şekilde pimlere geçir.'))
  const beam = a.block('round', [0, 5, -20], { rot: ROUND_ALONG_Z, from: 'back' })

  a.step(t('Push two long pegs into its far end.', 'Uzak ucuna iki uzun pim tak.'))
  a.pegs('long', beam, 'back', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Stand the second round block on its end and slide it onto them.', 'İkinci yuvarlak bloğu ucunun üzerine dik koy ve pimlere geçir.'), meta('jump-tower').tip)
  a.block('round', [0, 15, -40], { rot: ROUND_STANDING, from: 'back' })

  return a.finish(meta('jump-tower'))
}
