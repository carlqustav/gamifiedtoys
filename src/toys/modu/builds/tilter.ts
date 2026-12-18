// Booklet p. 15. A round block stands on the back edge of the base as a post to hold.
import { author, meta, ROUND_STANDING, t } from './common'

export function tilter() {
  const a = author()

  a.step(t('Put the base on the floor, flat side up.', 'Tabanı düz yüzü üstte kalacak şekilde yere koy.'))
  const base = a.block('base', [0, 5, 0])

  a.step(t('Push two long pegs into the holes along its back edge.', 'Arka kenardaki iki deliğe uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-5, -10],
    [5, -10],
  ])

  a.step(
    t(
      'Stand a round block on its end and press it onto the pegs, flat side facing you.',
      'Yuvarlak bloğu ucunun üzerinde dik tut ve düz yüzü sana bakacak şekilde pimlere bastır.',
    ),
  )
  const post = a.block('round', [0, 25, -10], { rot: ROUND_STANDING })

  a.step(t('Two long pegs on top are the handles to hold on to.', 'Üstteki iki uzun pim tutunmak için tutamak olur.'))
  a.pegs('long', post, 'top', [
    [-5, -10],
    [5, -10],
  ])

  return a.finish(meta('tilter'))
}
