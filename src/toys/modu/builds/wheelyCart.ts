// Booklet p. 27. The base on four swirly wheels with a round block standing at
// one end as the push handle, two long pegs on top to hold.
import { author, meta, t } from './common'

/** Round standing on its end with the flat face towards +x and its end holes across z. */
const ROUND_UP_FLAT_RIGHT: [number, number, number] = [0, 0, 90]

export function wheelyCart() {
  const a = author()
  // As the Scooter Board: wing bottoms on the swirly wheels, base centre 9 up, top at 14.
  const base = a.define('base', [0, 9, 0])

  a.step(t('Set out four swirly wheels where the corners of the base will be.', 'Dört döner tekeri, tabanın köşelerinin geleceği yerlere koy.'))
  a.casters(base, [
    [-20, -10],
    [20, -10],
    [-20, 10],
    [20, 10],
  ])

  a.step(t('Press the base down onto them, flat side up.', 'Tabanı düz yüzü üstte olacak şekilde üzerlerine bastır.'))
  a.place(base)

  a.step(t('Push two long pegs into the middle, towards one end.', 'Ortaya, bir uca yakın iki uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-10, -5],
    [-10, 5],
  ])

  a.step(t('Stand a round block on its end on the pegs, flat side facing the cart: the push handle.', 'Yuvarlak bloğu ucunun üzerinde, düz yüzü arabaya bakacak şekilde pimlere bastır: itme kolu.'))
  const handle = a.block('round', [-10, 29, 0], { rot: ROUND_UP_FLAT_RIGHT })

  a.step(t('Two long pegs on top to hold on to. Fill the cart with toys and push!', 'Tutmak için üstüne iki uzun pim tak. Arabayı oyuncaklarla doldur ve it!'))
  a.pegs('long', handle, 'top', [
    [-10, -5],
    [-10, 5],
  ])

  return a.finish(meta('wheely-cart'))
}
