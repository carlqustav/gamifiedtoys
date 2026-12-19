// Booklet p. 43. Steps up: an angle, two stacked squares, then a standing round
// block on the flipped base. The booklet pegs the base into the round; here two
// short pegs join the base to the angle instead, because a round on vertical
// pegs could not also slide onto the square's sideways pegs.
import type { Vec3 } from '../../../engine/math'
import { author, FLIPPED, meta, ROUND_STANDING, t } from './common'

/** Angle with its slope towards +z (towards the climbing child). */
const ANGLE_FORWARD: Vec3 = [0, -90, 0]

export function stairway() {
  const a = author()

  a.step(t('Put the base on the floor, stepped side up.', 'Tabanı basamaklı yüzü üstte olacak şekilde yere koy.'))
  const base = a.block('base', [0, 5, 0], { rot: FLIPPED })

  a.step(t('Push two short pegs into its front side.', 'Ön yanına iki kısa pim tak.'))
  a.pegs('short', base, 'front', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Slide an angle block onto them, slope facing out: the first step.', 'Açılı bloğu eğimli yüzü dışa bakacak şekilde pimlere geçir: ilk basamak.'))
  const step1 = a.block('angle', [0, 5, 25], { rot: ANGLE_FORWARD, from: 'front' })

  a.step(t('Push two long pegs into the top of the angle block.', 'Açılı bloğun üstüne iki uzun pim tak.'))
  a.pegs('long', step1, 'top', [
    [-5, 20],
    [5, 20],
  ])

  a.step(t('Press a square block onto them.', 'Kare bloğu pimlere bastır.'))
  const step2 = a.block('square', [0, 15, 25])

  a.step(t('Push two short pegs into its top.', 'Üstüne iki kısa pim tak.'))
  a.pegs('short', step2, 'top', [
    [-5, 30],
    [5, 30],
  ])

  a.step(t('Press the second square block onto them.', 'İkinci kare bloğu pimlere bastır.'))
  const step3 = a.block('square', [0, 25, 25])

  a.step(t('Push two long pegs into its back side.', 'Arka yanına iki uzun pim tak.'))
  a.pegs('long', step3, 'back', [
    [-5, 25],
    [5, 25],
  ])

  a.step(t('Stand a round block on the base and slide it onto the pegs, flat side forward: the top step.', 'Yuvarlak bloğu tabanın üzerine dik koy ve düz yüzü önde olacak şekilde pimlere geçir: en üst basamak.'), meta('stairway').tip)
  a.block('round', [0, 25, 10], { rot: ROUND_STANDING, from: 'back' })

  return a.finish(meta('stairway'))
}
