// Booklet p. 55. Two standing squares hold an oven (a round block) between them
// and carry the base as the worktop, with two foam-wheel hobs. A standing round
// block at the back is the wall, two angle blocks on top make the hood.
import type { Vec3 } from '../../../engine/math'
import { author, meta, ROUND_STANDING, SQUARE_STANDING, t } from './common'

/** Angle with its slope towards +z, over the worktop. */
const ANGLE_FORWARD: Vec3 = [0, -90, 0]

export function playKitchen() {
  const a = author()
  // The oven and its legs sit 5 cm towards the front so that the legs' top
  // holes (z = 0 and 10) line up with the base's wing holes.

  a.step(t('Stand a square block up on its side: the first leg.', 'Bir kare bloğu yan yüzünün üzerine dik koy: birinci ayak.'))
  const legL = a.block('square', [-20, 10, 5], { rot: SQUARE_STANDING })

  a.step(t('Push two long pegs into its lower holes, on the inner side.', 'İç yüzündeki alt deliklere iki uzun pim tak.'))
  a.pegs('long', legL, 'right', [
    [0, 5],
    [10, 5],
  ])

  a.step(t('Slide a round block onto them, curved side up: the oven.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde pimlere geçir: fırın.'))
  const oven = a.block('round', [0, 5, 5], { from: 'right' })

  a.step(t('Push two long pegs into the other end of the oven.', 'Fırının öbür ucuna iki uzun pim tak.'))
  a.pegs('long', oven, 'right', [
    [0, 5],
    [10, 5],
  ])

  a.step(t('Slide the second square block onto them, standing up: the second leg.', 'İkinci kare bloğu dik olarak pimlere geçir: ikinci ayak.'))
  const legR = a.block('square', [20, 10, 5], { rot: SQUARE_STANDING, from: 'right' })

  a.step(t('Two short pegs in the top of the oven are its knobs.', 'Fırının üstündeki iki kısa pim düğmeleri olur.'))
  a.pegs('short', oven, 'top', [
    [0, 0],
    [0, 10],
  ])

  a.step(t('Push the four connector pegs into the tops of the legs, long end first.', 'Dört bağlantı pimini uzun ucu önde olacak şekilde ayakların üstüne tak.'))
  a.pegs('connector', legL, 'top', [
    [-20, 0],
    [-20, 10],
  ])
  a.pegs('connector', legR, 'top', [
    [20, 0],
    [20, 10],
  ])

  a.step(t('Press the base onto them, flat side up: the worktop.', 'Tabanı düz yüzü üstte olacak şekilde pimlere bastır: tezgâh.'))
  const top = a.block('base', [0, 22, 0])

  a.step(t('Push two short pegs into the front of the worktop.', 'Tezgâhın ön tarafına iki kısa pim tak.'))
  const hobPegs = a.pegs('short', top, 'top', [
    [-10, 5],
    [10, 5],
  ])

  a.step(t('Lay a foam wheel on each: the hobs.', 'Her birine bir köpük teker yatır: ocaklar.'), meta('play-kitchen').tip)
  hobPegs.forEach((peg, i) => a.wheelOn(peg, i))

  a.step(t('Push two long pegs into the back of the worktop.', 'Tezgâhın arka tarafına iki uzun pim tak.'))
  a.pegs('long', top, 'top', [
    [-5, -10],
    [5, -10],
  ])

  a.step(t('Stand a round block on them, flat side forward: the wall.', 'Yuvarlak bloğu düz yüzü önde olacak şekilde pimlerin üzerine dik koy: duvar.'))
  const wall = a.block('round', [0, 42, -10], { rot: ROUND_STANDING })

  a.step(t('Push a long peg into its top.', 'Üstüne bir uzun pim tak.'))
  a.pegs('long', wall, 'top', [[-5, -10]])

  a.step(t('Press an angle block onto it, slope facing forward: the hood.', 'Açılı bloğu eğimli yüzü öne bakacak şekilde bastır: davlumbaz.'))
  const hood = a.block('angle', [0, 62, -5], { rot: ANGLE_FORWARD })

  a.step(t('Push a short peg into its side.', 'Yan yüzüne bir kısa pim tak.'))
  a.pegs('short', hood, 'right', [[-10, 62]])

  a.step(t('Slide the second angle block onto it: the shelf.', 'İkinci açılı bloğu pime geçir: raf.'))
  a.block('angle', [20, 62, -5], { rot: ANGLE_FORWARD, from: 'right' })

  return a.finish(meta('play-kitchen'))
}
