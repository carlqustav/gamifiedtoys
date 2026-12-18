// Booklet p. 19. Table: the base on four long-peg legs. Chair: a square seat with a standing round backrest.
import { author, meta, ROUND_STANDING, t } from './common'

export function chairTable() {
  const a = author()
  // Legs: the lower half of a long peg (7.5 cm) under the wing bottoms (centre - 2).
  const top = a.define('base', [0, 9.5, 0])

  a.step(t('Stand four long pegs up where the table legs will go.', 'Masa ayaklarının geleceği yerlere dört uzun pimi dik koy.'))
  a.pegs(
    'long',
    top,
    'bottom',
    [
      [-20, -10],
      [20, -10],
      [-20, 10],
      [20, 10],
    ],
    { from: 'top' },
  )

  a.step(t('Press the base onto the legs, flat side up: that is the table.', 'Tabanı düz yüzü üstte olacak şekilde ayakların üzerine bastır: masa hazır.'))
  a.place(top)

  a.step(t('Next to it, lay a square block on the floor: the seat of the chair.', 'Yanına bir kare bloğu yere koy: sandalyenin oturağı.'))
  const seat = a.block('square', [-45, 5, 5])

  a.step(t('Push two short pegs into the back of the seat.', 'Oturağın arkasındaki iki deliğe kısa pim tak.'))
  a.pegs('short', seat, 'back', [
    [-50, 5],
    [-40, 5],
  ])

  a.step(
    t(
      'Stand a round block on its end behind the seat and push it onto the pegs: the backrest.',
      'Yuvarlak bloğu oturağın arkasında ucunun üzerinde dik tut ve pimlere geçir: sırtlık.',
    ),
  )
  a.block('round', [-45, 15, -10], { rot: ROUND_STANDING, from: 'back' })

  return a.finish(meta('chair-table'))
}
