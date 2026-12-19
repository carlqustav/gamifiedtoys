// Booklet p. 35. A line to climb along: an angle ramp, a standing square, a
// round block lying across the upside-down base, and another standing square.
import { author, FLIPPED, meta, ROUND_DOWN_Z, t } from './common'

/** Square standing on its edge, its dice faces towards ±z. */
const SQUARE_UP_Z: [number, number, number] = [90, 0, 0]
/** Angle with its slope facing +z (its back towards -z). */
const ANGLE_TO_FRONT: [number, number, number] = [0, -90, 0]

export function obstacleCourse1() {
  const a = author()

  a.step(t('Turn the base upside down, curved middle on top.', 'Tabanı ters çevir; kavisli orta kısım üstte kalsın.'))
  const base = a.block('base', [0, 5, 0], { rot: FLIPPED })

  a.step(t('Push two short pegs into the middle of each long side.', 'Her uzun kenarın ortasına iki kısa pim tak.'))
  a.pegs('short', base, 'back', [
    [-5, 5],
    [5, 5],
  ])
  a.pegs('short', base, 'front', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Stand a square block up against the back and press it onto the pegs.', 'Bir kare bloğu arka kenara dik olarak daya ve pimlere bastır.'))
  const back = a.block('square', [0, 10, -20], { rot: SQUARE_UP_Z, from: 'back' })

  a.step(t('Push two long pegs into it, high up, facing the base.', 'Tabana bakan yüzüne, yukarıya iki uzun pim tak.'))
  a.pegs('long', back, 'front', [
    [-5, 15],
    [5, 15],
  ])

  a.step(
    t('Lay a round block across the base, curved side down, and slide it onto those pegs.', 'Yuvarlak bloğu kavisli yüzü altta olacak şekilde tabanın üzerine enine yatır ve o pimlere geçir.'),
  )
  const round = a.block('round', [0, 15, 0], { rot: ROUND_DOWN_Z, from: 'front' })

  a.step(t('Push two long pegs into its other end.', 'Öbür ucuna iki uzun pim tak.'))
  a.pegs('long', round, 'front', [
    [-5, 15],
    [5, 15],
  ])

  a.step(t('Press the second square block onto the front, standing up.', 'İkinci kare bloğu dik olarak öne bastır.'))
  const front = a.block('square', [0, 10, 20], { rot: SQUARE_UP_Z, from: 'front' })

  a.step(t('Push two short pegs into its front, low down.', 'Önüne, aşağıya iki kısa pim tak.'))
  a.pegs('short', front, 'front', [
    [-5, 5],
    [5, 5],
  ])

  a.step(t('Finish with an angle block as a ramp up to the course.', 'Parkura çıkan bir rampa olarak açılı blokla bitir.'))
  a.block('angle', [0, 5, 35], { rot: ANGLE_TO_FRONT, from: 'front' })

  return a.finish(meta('obstacle-course-1'))
}
