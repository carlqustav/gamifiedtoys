// Booklet p. 63. Stepping stones in a row: the base, a bridge of two squares
// on two angle blocks (with a tunnel underneath), and a log of two round
// blocks end to end. The booklet lays them out loose; here each group is
// pegged so it holds together when stepped on, making four pieces.
import { ANGLE_BACK, author, meta, t } from './common'

export function obstacleCourse2() {
  const a = author()

  a.step(t('Put the base on the floor, flat side up: it rocks a little underfoot.', 'Tabanı düz yüzü üstte olacak şekilde yere koy: basınca biraz sallanır.'))
  a.block('base', [-65, 5, 0])

  a.step(t('Put an angle block next to it, slope towards the base.', 'Yanına bir açılı blok koy, eğimi tabana baksın.'))
  const rampUp = a.block('angle', [-20, 5, 0], { rot: ANGLE_BACK })

  a.step(t('Push two short pegs into its top.', 'Üstüne iki kısa pim tak.'))
  a.pegs('short', rampUp, 'top', [
    [-15, -5],
    [-15, 5],
  ])

  a.step(t('Press a square block onto them, reaching over the gap.', 'Bir kare bloğu boşluğun üzerine uzanacak şekilde pimlere bastır.'))
  a.block('square', [-10, 15, 0])

  a.step(t('The second angle block a little further on, slope facing away.', 'İkinci açılı bloğu biraz ileriye koy, eğimi dışa baksın.'))
  const rampDown = a.block('angle', [20, 5, 0])

  a.step(t('Two short pegs into its top and the second square block on them: the bridge.', 'Üstüne iki kısa pim, onların üstüne ikinci kare blok: köprü.'))
  a.pegs('short', rampDown, 'top', [
    [15, -5],
    [15, 5],
  ])
  a.block('square', [10, 15, 0])

  a.step(t('Lay a round block down, curved side up, and push two long pegs into its end.', 'Bir yuvarlak bloğu kavisli yüzü üstte olacak şekilde yatır ve ucuna iki uzun pim tak.'))
  const log = a.block('round', [55, 5, 0])
  a.pegs('long', log, 'right', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Slide the second round block onto them: a long log to balance on.', 'İkinci yuvarlak bloğu pimlere geçir: üzerinde dengede yürünecek uzun bir kütük.'), meta('obstacle-course-2').tip)
  a.block('round', [85, 5, 0], { from: 'right' })

  return a.finish(meta('obstacle-course-2'))
}
