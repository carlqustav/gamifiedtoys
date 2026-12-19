// Booklet p. 37. The base on its rocker side, a square and a round seat on it,
// a standing square at the front with an angle head and handles.
import { author, meta, SQUARE_STANDING, t } from './common'

export function bigRocker() {
  const a = author()

  a.step(t('Put the base on the floor, flat side up: it rocks on its curved underside.', 'Tabanı düz yüzü üstte kalacak şekilde yere koy: kavisli alt yüzünde sallanır.'))
  const base = a.block('base', [0, 5, 0])

  a.step(t('Push a long and a short peg into the top, towards the back.', 'Üst yüze, arkaya doğru bir uzun ve bir kısa pim tak.'))
  a.pegs('long', base, 'top', [[-10, -5]])
  a.pegs('short', base, 'top', [[-10, 5]])

  a.step(t('Press a square block onto them.', 'Kare bloğu pimlere bastır.'))
  const low = a.block('square', [-5, 15, 0])

  a.step(t('Again a long and a short peg, into its top.', 'Üstüne yine bir uzun ve bir kısa pim tak.'), meta('big-rocker').tip)
  a.pegs('long', low, 'top', [[0, -5]])
  a.pegs('short', low, 'top', [[-5, 0]])

  a.step(t('Press a round block onto them, curved side up: the seat.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde bastır: oturak.'))
  a.block('round', [-10, 25, 0])

  a.step(t('Push two long pegs into the front of the base.', 'Tabanın önüne iki uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [10, -5],
    [10, 5],
  ])

  a.step(t('Stand the second square block up on them, against the seat.', 'İkinci kare bloğu oturağa dayanacak şekilde pimlerin üzerine dik olarak bastır.'))
  const post = a.block('square', [10, 20, 0], { rot: SQUARE_STANDING })

  a.step(t('Push two short pegs into its top.', 'Üstüne iki kısa pim tak.'))
  a.pegs('short', post, 'top', [
    [10, -5],
    [10, 5],
  ])

  a.step(t('Press an angle block onto them, slope facing forward: the head.', 'Açılı bloğu eğimli yüzü öne bakacak şekilde bastır: baş kısmı.'))
  const head = a.block('angle', [5, 35, 0])

  a.step(t('Two long pegs in its back are the handles. Hold on and rock!', 'Arkasındaki iki uzun pim tutamak olur. Sıkı tutun ve sallan!'))
  a.pegs('long', head, 'left', [
    [-5, 35],
    [5, 35],
  ])

  return a.finish(meta('big-rocker'))
}
