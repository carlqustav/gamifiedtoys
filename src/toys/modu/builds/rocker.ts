// Booklet p. 13. Base rocks on its curved underside; round seat; square head with handles.
import { author, meta, SQUARE_STANDING, t } from './common'

export function rocker() {
  const a = author()

  a.step(t('Put the base on the floor, flat side up.', 'Tabanı düz yüzü üstte kalacak şekilde yere koy.'))
  const base = a.block('base', [0, 5, 0])

  a.step(t('Push two short pegs into the middle of the base.', 'Tabanın ortasındaki iki deliğe kısa pim tak.'))
  a.pegs('short', base, 'top', [
    [-5, -5],
    [5, 5],
  ])

  a.step(t('Press a round block onto the pegs, curved side up: the seat.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde pimlere bastır: oturak.'))
  const round = a.block('round', [-5, 15, 0])

  a.step(t('Push two long pegs into the front end of the seat.', 'Oturağın ön ucuna iki uzun pim tak.'))
  a.pegs('long', round, 'right', [
    [-5, 15],
    [5, 15],
  ])

  a.step(t('Stand a square block up and slide it onto the pegs.', 'Kare bloğu dik tut ve pimlerin üzerine geçir.'))
  const head = a.block('square', [15, 20, 0], { rot: SQUARE_STANDING, from: 'right' })

  a.step(t('Two long pegs in the top make the handles.', 'Üste takılan iki uzun pim tutamak olur.'), meta('rocker').tip)
  a.pegs('long', head, 'top', [
    [15, -5],
    [15, 5],
  ])

  return a.finish(meta('rocker'))
}
