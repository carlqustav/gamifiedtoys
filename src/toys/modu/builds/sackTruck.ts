// Booklet p. 25. An angle block on two foam wheels, a round block standing on
// end on top of it, handles on top and a hook peg out of its flat face.
import { author, meta, t } from './common'

/** Round standing on its end with the flat face towards +x and its end holes across z. */
const ROUND_UP_FLAT_RIGHT: [number, number, number] = [0, 0, 90]

export function sackTruck() {
  const a = author()
  // Axles in the angle's side holes at its mid height; foam wheels are 18 cm
  // across, so the angle's centre is 9 cm up and it rides on its wheels.

  a.step(t('Take an angle block, slope facing forward: the bottom of the truck.', 'Bir açılı blok al, eğimli yüzü öne baksın: yük arabasının alt kısmı.'))
  const foot = a.block('angle', [0, 9, 0])

  a.step(t('Push a connector peg into each side of it, long end first.', 'İki yanına uzun ucu önde olacak şekilde birer bağlantı pimi tak.'))
  const axles = [...a.pegs('connector', foot, 'front', [[-5, 9]]), ...a.pegs('connector', foot, 'back', [[-5, 9]])]

  a.step(t('Push a foam wheel onto each axle.', 'Her dingile bir köpük teker geçir.'))
  axles.forEach((peg, i) => a.wheelOn(peg, i))

  // Short pegs: their ends stop just above the axles running across inside.
  a.step(t('Push two short pegs into the flat top.', 'Düz üst yüzüne iki kısa pim tak.'))
  a.pegs('short', foot, 'top', [
    [-5, -5],
    [-5, 5],
  ])

  a.step(t('Stand a round block on its end and press it onto the pegs, flat side forward.', 'Yuvarlak bloğu ucunun üzerinde dik tut ve düz yüzü önde olacak şekilde pimlere bastır.'))
  const back = a.block('round', [-5, 29, 0], { rot: ROUND_UP_FLAT_RIGHT })

  a.step(t('Two long pegs on top are the handles.', 'Üstteki iki uzun pim tutamak olur.'))
  a.pegs('long', back, 'top', [
    [-5, -5],
    [-5, 5],
  ])

  a.step(t('Push one more long peg into the middle of the front: a hook for a bag.', 'Önünün ortasına bir uzun pim daha tak: çanta asmak için bir kanca.'))
  a.pegs('long', back, 'right', [[0, 34]])

  return a.finish(meta('sack-truck'))
}
