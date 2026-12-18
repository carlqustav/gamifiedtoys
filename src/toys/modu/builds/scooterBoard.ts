// Booklet p. 9. Base on four swirly wheels; two short pegs at the front as handles.
import { author, meta, t } from './common'

export function scooterBoard() {
  const a = author()
  // Wing bottoms sit on the swirly wheels (7 cm tall): base centre 7 + 2 = 9.
  const base = a.define('base', [0, 9, 0])

  a.step(
    t('Set out four swirly wheels where the corners of the base will be.', 'Dört döner tekeri, tabanın köşelerinin geleceği yerlere koy.'),
  )
  a.casters(base, [
    [-20, -10],
    [20, -10],
    [-20, 10],
    [20, 10],
  ])

  a.step(
    t(
      'Press the base down onto them, flat side up, so each wheel stem goes into a corner hole.',
      'Tabanı düz yüzü üstte kalacak şekilde üzerlerine bastır; her tekerin pimi bir köşe deliğine girsin.',
    ),
  )
  a.place(base)

  a.step(
    t('Push two short pegs into the corner holes at one end: your handles.', 'Bir uçtaki köşe deliklerine iki kısa pim tak: tutamakların hazır.'),
    meta('scooter-board').tip,
  )
  a.pegs('short', base, 'top', [
    [20, -10],
    [20, 10],
  ])

  return a.finish(meta('scooter-board'), { safety: true })
}
