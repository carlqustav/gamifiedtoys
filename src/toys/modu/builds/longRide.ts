// Booklet p. 49. A beam of two squares between upside-down angle blocks on swirly wheels, two round seats with handles.
import { ANGLE_UPSIDE_DOWN_FLAT_LEFT, ANGLE_UPSIDE_DOWN_FLAT_RIGHT, author, meta, t } from './common'

export function longRide() {
  const a = author()
  // The beam rides 7 cm up on the swirly wheels: block centres at y = 12.

  a.step(
    t('Turn an angle block upside down, slope underneath: one end of the ride.', 'Bir açılı bloğu eğimi altta kalacak şekilde ters çevir: bineğin bir ucu.'),
  )
  const end1 = a.block('angle', [-30, 12, 0], { rot: ANGLE_UPSIDE_DOWN_FLAT_RIGHT })

  a.step(t('Push a long and a short peg into its flat end.', 'Düz ucuna bir uzun ve bir kısa pim tak.'))
  a.pegs('long', end1, 'right', [[-5, 12]])
  a.pegs('short', end1, 'right', [[5, 12]])

  a.step(t('Slide a square block onto them.', 'Kare bloğu pimlere geçir.'))
  const sq1 = a.block('square', [-10, 12, 0], { from: 'right' })

  a.step(t('Push two long pegs into its other side.', 'Öbür yanına iki uzun pim tak.'))
  a.pegs('long', sq1, 'right', [
    [-5, 12],
    [5, 12],
  ])

  a.step(t('Slide on the second square block.', 'İkinci kare bloğu geçir.'))
  const sq2 = a.block('square', [10, 12, 0], { from: 'right' })

  a.step(t('Push a short and a long peg into its far side.', 'Öbür yanına bir kısa ve bir uzun pim tak.'))
  a.pegs('short', sq2, 'right', [[-5, 12]])
  a.pegs('long', sq2, 'right', [[5, 12]])

  a.step(t('Slide on the second angle block, upside down: the other end.', 'İkinci açılı bloğu ters olarak geçir: bineğin öbür ucu.'))
  const end2 = a.block('angle', [30, 12, 0], { rot: ANGLE_UPSIDE_DOWN_FLAT_LEFT, from: 'right' })

  a.step(t('Push a swirly wheel into each hole under the angle blocks.', 'Açılı blokların altındaki deliklere birer döner teker tak.'))
  a.casters(
    end1,
    [
      [-25, -5],
      [-25, 5],
    ],
    { from: 'below' },
  )
  a.casters(
    end2,
    [
      [25, -5],
      [25, 5],
    ],
    { from: 'below' },
  )

  a.step(t('Push a short peg into the middle of each square block.', 'Her kare bloğun ortasına birer kısa pim tak.'))
  a.pegs('short', sq1, 'top', [[-10, 0]])
  a.pegs('short', sq2, 'top', [[10, 0]])

  a.step(t('Press a round block onto the first peg, curved side up: a seat.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde ilk pime bastır: bir oturak.'))
  const seat1 = a.block('round', [-15, 22, 0])

  a.step(t('Push two short pegs into its end.', 'Ucuna iki kısa pim tak.'))
  a.pegs('short', seat1, 'right', [
    [-5, 22],
    [5, 22],
  ])

  a.step(t('Press the second round block onto the middle peg and the end pegs.', 'İkinci yuvarlak bloğu ortadaki ve uçtaki pimlere bastır.'))
  const seat2 = a.block('round', [15, 22, 0], { approach: 7 })

  a.step(t('Finish with two long pegs on each seat as handles.', 'Her oturağa tutamak olarak ikişer uzun pim tak.'))
  a.pegs('long', seat1, 'top', [
    [-25, -5],
    [-25, 5],
  ])
  a.pegs('long', seat2, 'top', [
    [5, -5],
    [5, 5],
  ])

  return a.finish(meta('long-ride'), { safety: true })
}
