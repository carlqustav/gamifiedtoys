// Booklet p. 39. Two squares side by side, each on two swirly wheels; a round
// seat on the back one, an angle head with sideways handlebars on the front.
import { author, meta, t } from './common'

export function swirlyRide() {
  const a = author()
  // Squares ride 7 cm up on the swirly wheels: centres at 12, tops at 17.
  const back = a.define('square', [-10, 12, 0])

  a.step(t('Set out two swirly wheels for the back square block.', 'Arka kare blok için iki döner tekeri yere koy.'))
  a.casters(back, [
    [-15, -5],
    [-15, 5],
  ])

  a.step(t('Press a square block down onto them.', 'Kare bloğu üzerlerine bastır.'))
  a.place(back)

  a.step(t('Push two long pegs into its front side.', 'Ön yanına iki uzun pim tak.'))
  a.pegs('long', back, 'right', [
    [-5, 12],
    [5, 12],
  ])

  a.step(t('Slide the second square block onto them.', 'İkinci kare bloğu pimlere geçir.'))
  const front = a.block('square', [10, 12, 0], { from: 'right' })

  a.step(t('Push two swirly wheels up into its underside.', 'Alt yüzüne iki döner teker tak.'))
  a.casters(
    front,
    [
      [15, -5],
      [15, 5],
    ],
    { from: 'below' },
  )

  a.step(t('Push two long pegs into the top of the back square.', 'Arka karenin üstüne iki uzun pim tak.'), meta('swirly-ride').tip)
  a.pegs('long', back, 'top', [
    [-10, 0],
    [-15, -5],
  ])

  a.step(t('Press a round block onto them, curved side up: the seat.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde bastır: oturak.'))
  a.block('round', [-15, 22, 0])

  a.step(t('Push two short pegs into the top of the front square.', 'Ön karenin üstüne iki kısa pim tak.'))
  a.pegs('short', front, 'top', [
    [15, -5],
    [15, 5],
  ])

  a.step(t('Press an angle block onto them, its back against the seat: the head.', 'Açılı bloğu arkası oturağa dayanacak şekilde bastır: baş kısmı.'))
  const head = a.block('angle', [10, 22, 0])

  a.step(t('A long peg in each side of the head: the handlebars.', 'Başın iki yanına birer uzun pim: gidon.'))
  a.pegs('long', head, 'front', [[5, 22]])
  a.pegs('long', head, 'back', [[5, 22]])

  return a.finish(meta('swirly-ride'), { safety: true })
}
