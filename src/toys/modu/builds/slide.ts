// Booklet p. 57. All seven blocks: two squares stand on edge as cheeks, two
// round blocks between them make the platform, the base hangs between the
// cheeks on two pegs and slopes down to the floor, and an angle block on the
// outside of each cheek is the step up.
//
// The booklet rests the base on the angle blocks' slopes. Here it hinges on the
// pegs in its long sides: they stay horizontal however far the base tilts, so
// the tilt is simply whatever brings its low end down to the floor.
import type { Vec3 } from '../../../engine/math'
import { BASE } from '../parts'
import { author, meta, ROUND_DOWN_Z, t } from './common'

/** Square on edge, big faces towards ±z (dice holes run along z). */
const SQUARE_ON_EDGE: Vec3 = [90, 0, 0]
/** Round lying along z, curved side up. */
const ROUND_ALONG_Z: Vec3 = [0, 90, 0]

const QX = -15
/** Where the hinge pegs run through the cheeks. */
const HINGE: readonly [number, number] = [QX + 5, 15]

/** The base's tilt (degrees, nose down towards +x) and centre, hinged at its high-end wing side hole. */
function slideBase(): { tilt: number; centre: Vec3 } {
  const top = BASE.height / 2
  const wingBottom = top - BASE.wingThickness
  const hinge: [number, number] = [-20, (top + wingBottom) / 2]
  // The low end's bottom corner is rounded (radius 1.6): its arc centre must sit 1.6 above the floor.
  const fillet = 1.6
  const corner: [number, number] = [BASE.length / 2 - fillet, wingBottom + fillet]
  const dx = corner[0] - hinge[0]
  const dy = corner[1] - hinge[1]
  // HINGE.y - dx·sinθ + dy·cosθ = fillet
  const k = HINGE[1] - fillet
  const th = Math.asin(k / Math.hypot(dx, dy)) - Math.atan2(-dy, dx)
  const c = Math.cos(th)
  const s = Math.sin(th)
  // centre = hinge(world) − R(−θ)·hinge(local)
  const rx = hinge[0] * c + hinge[1] * s
  const ry = -hinge[0] * s + hinge[1] * c
  return { tilt: (th * 180) / Math.PI, centre: [HINGE[0] - rx, HINGE[1] - ry, 0] }
}

export function slide() {
  const a = author()
  const sb = slideBase()

  a.step(t('Stand a square block on its edge: one side of the slide.', 'Bir kare bloğu kenarının üzerine dik koy: kaydırağın bir yanı.'))
  const cheekL = a.block('square', [QX, 10, -20], { rot: SQUARE_ON_EDGE })

  a.step(t('Push three long pegs into its inner face: two at the back, one at the top front.', 'İç yüzüne üç uzun pim tak: ikisi arkaya, biri üstte öne.'))
  a.pegs('long', cheekL, 'front', [
    [QX - 5, 5],
    [QX - 5, 15],
    HINGE,
  ])

  a.step(t('Slide a round block onto the lowest peg, curved side down.', 'Bir yuvarlak bloğu kavisli yüzü altta olacak şekilde en alttaki pime geçir.'))
  const low = a.block('round', [QX - 10, 5, 0], { rot: ROUND_DOWN_Z, from: 'front' })

  a.step(t('Slide the second round block on top of it, curved side up: the platform.', 'İkinci yuvarlak bloğu kavisli yüzü üstte olacak şekilde onun üstüne geçir: çıkış yeri.'))
  const high = a.block('round', [QX - 10, 15, 0], { rot: ROUND_ALONG_Z, from: 'front' })

  a.step(t('Hang the base on the front peg, flat side up, and let its far end rest on the floor: the slide.', 'Tabanı düz yüzü üstte olacak şekilde öndeki pime as ve öbür ucunu yere indir: kaydırak.'))
  const base = a.block('base', sb.centre, { rot: [0, 0, -sb.tilt], from: 'front' })

  a.step(t('Push a long peg into the other side of the base and into the ends of both round blocks.', 'Tabanın öbür yanına ve iki yuvarlak bloğun uçlarına birer uzun pim tak.'))
  a.pegs('long', base, 'front', [HINGE])
  a.pegs('long', low, 'front', [[QX - 5, 5]])
  a.pegs('long', high, 'front', [[QX - 5, 15]])

  a.step(t('Press the second square block onto all three: the other side.', 'İkinci kare bloğu üç pime birden bastır: öbür yan.'))
  const cheekR = a.block('square', [QX, 10, 20], { rot: SQUARE_ON_EDGE, from: 'front' })

  a.step(t('Push a long peg into the low front hole on the outside of each side.', 'İki yanın dış yüzündeki alt ön deliğe birer uzun pim tak.'))
  a.pegs('long', cheekL, 'back', [[QX + 5, 5]])
  a.pegs('long', cheekR, 'front', [[QX + 5, 5]])

  a.step(t('Slide an angle block onto each: the steps up. Climb, sit and slide!', 'Her birine bir açılı blok geçir: çıkış basamakları. Tırman, otur ve kay!'))
  a.block('angle', [QX + 10, 5, -35], { from: 'back' })
  a.block('angle', [QX + 10, 5, 35], { from: 'front' })

  return a.finish(meta('slide'))
}
