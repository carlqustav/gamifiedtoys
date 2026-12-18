// Booklet p. 17. Two round blocks pegged flat to flat make a roller.
import { author, meta, ROUND_DOWN, t } from './common'

export function roller() {
  const a = author()

  a.step(t('Lay one round block on the floor, curved side down.', 'Bir yuvarlak bloğu kavisli yüzü altta kalacak şekilde yere koy.'))
  const low = a.block('round', [0, 5, 0], { rot: ROUND_DOWN })

  a.step(t('Push two long pegs into the middle row of its flat side.', 'Düz yüzündeki orta sıradaki iki deliğe uzun pim tak.'))
  a.pegs('long', low, 'top', [
    [-5, 0],
    [5, 0],
  ])

  a.step(
    t('Press the second round block on top, flat to flat. Now it rolls!', 'İkinci yuvarlak bloğu düz yüzler birbirine gelecek şekilde üstüne bastır. Artık yuvarlanıyor!'),
  )
  a.block('round', [0, 15, 0])

  return a.finish(meta('roller'))
}
