// Booklet p. 65. Two round blocks stand on the flipped base as posts. The arm
// (two squares on edge with an angle block at each end) has a foam wheel on
// each side of its middle square; the wheels rest on the posts and the arm
// tips on them. Press the short end and the long end throws.
//
// The arm and the stand are two pieces: nothing pegs the wheels to the posts.
import type { Vec3 } from '../../../engine/math'
import { author, FLIPPED, meta, ROUND_STANDING, t } from './common'

/** Square on edge, big faces towards ±z: the axle runs through its middle hole. */
const SQUARE_ON_EDGE: Vec3 = [90, 0, 0]
/** Round on its end, flat face towards -z (the mirror of ROUND_STANDING). */
const ROUND_STANDING_BACK: Vec3 = [0, 90, 90]
/** Angle on its side, back face towards -x / +x, so its back holes run along x one above the other. */
const ANGLE_SIDE_RIGHT: Vec3 = [90, 0, 0]
const ANGLE_SIDE_LEFT: Vec3 = [90, 180, 0]

/** Posts are 30 tall on the 10 cm base: tops at 40. Wheels (radius 9) rest there, so the axle is at 49. */
const AXLE_Y = 49

export function catapult() {
  const a = author()

  a.step(t('Put the base on the floor, stepped side up.', 'Tabanı basamaklı yüzü üstte olacak şekilde yere koy.'))
  const base = a.block('base', [0, 5, 0], { rot: FLIPPED })

  a.step(t('Push the four connector pegs into the middle of the top, long end first.', 'Dört bağlantı pimini uzun ucu önde olacak şekilde üst yüzün ortasına tak.'))
  a.pegs('connector', base, 'top', [
    [-5, -10],
    [5, -10],
    [-5, 10],
    [5, 10],
  ])

  a.step(t('Stand a round block on each pair, flat sides out: the posts.', 'Her iki pime bir yuvarlak bloğu dik koy, düz yüzleri dışa baksın: direkler.'))
  a.block('round', [0, 25, -10], { rot: ROUND_STANDING_BACK })
  a.block('round', [0, 25, 10], { rot: ROUND_STANDING })

  a.step(t('Now the arm. Hold a square block on its edge.', 'Şimdi kol. Bir kare bloğu kenarının üzerinde tut.'))
  const hub = a.block('square', [0, AXLE_Y, 0], { rot: SQUARE_ON_EDGE })

  a.step(t('Push a short peg into the middle hole on each side…', 'Her iki yüzün ortadaki deliğine birer kısa pim tak…'))
  const axles = [...a.pegs('short', hub, 'front', [[0, AXLE_Y]]), ...a.pegs('short', hub, 'back', [[0, AXLE_Y]])]

  a.step(t('…and a foam wheel onto each one.', '…ve her birine bir köpük teker geçir.'))
  axles.forEach((peg, i) => a.wheelOn(peg, i))

  a.step(t('Push two long pegs into one end of the square block.', 'Kare bloğun bir ucuna iki uzun pim tak.'))
  a.pegs('long', hub, 'right', [
    [0, AXLE_Y - 5],
    [0, AXLE_Y + 5],
  ])

  a.step(t('Slide the second square block onto them, also on its edge.', 'İkinci kare bloğu yine kenarı üzerinde pimlere geçir.'))
  const arm = a.block('square', [20, AXLE_Y, 0], { rot: SQUARE_ON_EDGE, from: 'right' })

  a.step(t('Two long pegs into its far end, then an angle block on its side: the throwing end.', 'Uzak ucuna iki uzun pim, sonra yan yatırılmış bir açılı blok: fırlatma ucu.'))
  a.pegs('long', arm, 'right', [
    [0, AXLE_Y - 5],
    [0, AXLE_Y + 5],
  ])
  a.block('angle', [40, AXLE_Y, 0], { rot: ANGLE_SIDE_RIGHT, from: 'right' })

  a.step(t('Two long pegs into the other end of the first square block, then the second angle block: the end you press. Put a soft toy on the long end and press!', 'İlk kare bloğun öbür ucuna iki uzun pim, sonra ikinci açılı blok: bastığın uç. Uzun uca yumuşak bir oyuncak koy ve bas!'))
  a.pegs('long', hub, 'left', [
    [0, AXLE_Y - 5],
    [0, AXLE_Y + 5],
  ])
  a.block('angle', [-20, AXLE_Y, 0], { rot: ANGLE_SIDE_LEFT, from: 'left' })


  return a.finish(meta('catapult'))
}
