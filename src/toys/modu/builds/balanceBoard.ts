// Booklet p. 11. Base upside down on a round block lying curved side down.
import { author, FLIPPED, meta, ROUND_DOWN_Z, t } from './common'

export function balanceBoard() {
  const a = author()

  a.step(
    t('Lay a round block on the floor, curved side down.', 'Yuvarlak bloğu kavisli yüzü altta kalacak şekilde yere koy.'),
  )
  const round = a.block('round', [0, 5, 0], { rot: ROUND_DOWN_Z })

  a.step(t('Push two short pegs into opposite corners of its flat top.', 'Düz yüzündeki karşılıklı iki köşe deliğine birer kısa pim tak.'))
  a.pegs('short', round, 'top', [
    [-5, -10],
    [5, 10],
  ])

  a.step(
    t(
      'Turn the base upside down and press it onto the pegs. Step on and find your balance!',
      'Tabanı ters çevir ve pimlerin üzerine bastır. Üstüne çık ve dengeni bul!',
    ),
  )
  a.block('base', [0, 15, 0], { rot: FLIPPED })

  return a.finish(meta('balance-board'))
}
