// Booklet p. 59. A table and two stools, three separate pieces. The table: two
// standing round blocks pegged flat to flat into a column, the base on top.
// Each stool: a square on four long pegs as legs, with a foam-wheel cushion.
import type { Vec3 } from '../../../engine/math'
import type { Author, BlockRef } from '../../../engine/author'
import { author, meta, t } from './common'

/** Round standing on its end, flat face towards +x. */
const ROUND_UP_FLAT_RIGHT: Vec3 = [0, 0, 90]
/** Round standing on its end, flat face towards -x. */
const ROUND_UP_FLAT_LEFT: Vec3 = [0, 0, -90]

function stool(a: Author, x: number, z: number, first: boolean) {
  // Long pegs as legs: the square sits 7.5 cm up, its centre at 12.5.
  const seat: BlockRef = a.define('square', [x, 12.5, z])
  a.step(
    first
      ? t('Stand four long pegs on the floor and press a square block onto them: a stool.', 'Dört uzun pimi yere dik koy ve üzerlerine bir kare bloğu bastır: bir tabure.')
      : t('Build the second stool the same way.', 'İkinci tabureyi de aynı şekilde yap.'),
  )
  a.pegs(
    'long',
    seat,
    'bottom',
    [
      [x - 5, z - 5],
      [x + 5, z - 5],
      [x - 5, z + 5],
      [x + 5, z + 5],
    ],
    // Stood on the floor from above; the square then comes down onto them.
    { from: 'top' },
  )
  a.place(seat, { from: 'top' })

  a.step(
    first
      ? t('A short peg in the middle and a foam wheel on it: the cushion.', 'Ortasına bir kısa pim, üstüne bir köpük teker: minder.')
      : t('Give it a cushion too.', 'Ona da bir minder tak.'),
  )
  const [peg] = a.pegs('short', seat, 'top', [[x, z]])
  a.wheelOn(peg)
}

export function tableStools() {
  const a = author()

  a.step(t('Stand a round block on its end, flat side facing in.', 'Bir yuvarlak bloğu ucunun üzerine dik koy, düz yüzü içe baksın.'))
  const legA = a.block('round', [-5, 15, 0], { rot: ROUND_UP_FLAT_RIGHT })

  a.step(t('Push two short pegs into its flat side.', 'Düz yüzüne iki kısa pim tak.'))
  a.pegs('short', legA, 'right', [
    [0, 10],
    [0, 20],
  ])

  a.step(t('Press the second round block onto them, flat to flat: the table leg.', 'İkinci yuvarlak bloğu düz yüzler birbirine gelecek şekilde bastır: masa ayağı.'))
  const legB = a.block('round', [5, 15, 0], { rot: ROUND_UP_FLAT_LEFT, from: 'right' })

  a.step(t('Push a short peg into the top of each round block.', 'Her yuvarlak bloğun üstüne bir kısa pim tak.'))
  a.pegs('short', legA, 'top', [[-5, -5]])
  a.pegs('short', legB, 'top', [[5, 5]])

  a.step(t('Press the base onto them, flat side up: the table top.', 'Tabanı düz yüzü üstte olacak şekilde pimlere bastır: masa tablası.'))
  a.block('base', [0, 35, 0])

  stool(a, -45, 10, true)
  stool(a, 45, 10, false)

  return a.finish(meta('table-stools'))
}
