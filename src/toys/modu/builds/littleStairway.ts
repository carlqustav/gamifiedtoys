// Booklet p. 21. The base upside down, a round block curved side down on its
// arc, and a square block on top: three steps up.
import { author, FLIPPED, meta, ROUND_DOWN, t } from './common'

export function littleStairway() {
  const a = author()
  // Flipped, the base's arc is on top: 10 cm high in the middle, the wings 7.
  // The round block's curved underside rests on the top of the arc; the long
  // pegs bridge the small gap either side of it.

  a.step(t('Turn the base upside down so the curved middle is on top.', 'Tabanı ters çevir; kavisli orta kısım üstte kalsın.'))
  const base = a.block('base', [0, 5, 0], { rot: FLIPPED })

  a.step(t('Push four long pegs into the curved middle, two at each end of it.', 'Kavisli ortaya, iki ucuna ikişer olmak üzere dört uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-10, -5],
    [-10, 5],
    [10, -5],
    [10, 5],
  ])

  a.step(
    t('Press a round block onto them, curved side down, flat side up: the second step.', 'Yuvarlak bloğu kavisli yüzü altta, düz yüzü üstte olacak şekilde pimlere bastır: ikinci basamak.'),
    meta('little-stairway').tip,
  )
  const round = a.block('round', [0, 15, 0], { rot: ROUND_DOWN })

  a.step(t('Push two short pegs into its flat top.', 'Düz üst yüzüne iki kısa pim tak.'))
  a.pegs('short', round, 'top', [
    [-5, 0],
    [0, 5],
  ])

  a.step(t('Press a square block on top: the highest step.', 'En üste kare bloğu bastır: en yüksek basamak.'))
  a.block('square', [-5, 25, 0])

  return a.finish(meta('little-stairway'))
}
