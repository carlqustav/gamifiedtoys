// Booklet p. 41. The base standing on its long edge as the backrest, two
// standing squares as legs and a round block between them as the seat.
import { author, meta, ROUND_DOWN, SQUARE_STANDING, t } from './common'

/** Base on its long edge, its flat face (with all the holes) towards +z. */
const BASE_ON_EDGE: [number, number, number] = [90, 0, 0]

export function bench() {
  const a = author()

  a.step(t('Stand the base up on its long edge, flat face forward: the backrest.', 'Tabanı uzun kenarının üzerine dik koy, düz yüzü önde olsun: sırtlık.'))
  const back = a.block('base', [0, 15, -15], { rot: BASE_ON_EDGE })

  a.step(t('Push a long peg into the bottom hole at its left end.', 'Sol ucundaki alt deliğe bir uzun pim tak.'))
  a.pegs('long', back, 'front', [[-20, 5]])

  a.step(t('Stand a square block up in front of it and press it onto the peg: the first leg.', 'Önüne bir kare bloğu dik koy ve pime bastır: birinci ayak.'))
  const left = a.block('square', [-20, 10, 0], { rot: SQUARE_STANDING, from: 'front' })

  a.step(t('Push a long and a short peg into its inner side.', 'İç yanına bir uzun ve bir kısa pim tak.'))
  a.pegs('long', left, 'right', [[5, 15]])
  a.pegs('short', left, 'right', [[-5, 15]])

  a.step(t('Slide a round block onto them, curved side down: the seat.', 'Yuvarlak bloğu kavisli yüzü altta olacak şekilde pimlere geçir: oturak.'))
  const seat = a.block('round', [0, 15, 0], { rot: ROUND_DOWN, from: 'right' })

  a.step(t('A long and a short peg into the other end of the seat.', 'Oturağın öbür ucuna bir uzun ve bir kısa pim tak.'))
  a.pegs('long', seat, 'right', [[5, 15]])
  a.pegs('short', seat, 'right', [[-5, 15]])

  a.step(t('Press the second square block on, standing up: the second leg.', 'İkinci kare bloğu dik olarak tak: ikinci ayak.'))
  a.block('square', [20, 10, 0], { rot: SQUARE_STANDING, from: 'right' })

  return a.finish(meta('bench'))
}
