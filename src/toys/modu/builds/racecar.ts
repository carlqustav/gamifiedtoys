// Booklet p. 53. The base on four foam wheels, two squares on top, a round seat
// on the back one and a nose of two angle blocks on the front one.
import { ANGLE_BACK, author, meta, ROUND_DOWN, t } from './common'

export function racecar() {
  const a = author()
  // As on the Walker: axles at y = 9 in the wing side holes, base centre at 7.5, top at 12.5.

  a.step(t('Hold the base flat side up: the body of the car.', 'Tabanı düz yüzü üstte olacak şekilde tut: arabanın gövdesi.'))
  const base = a.block('base', [0, 7.5, 0])

  a.step(t('Push the four connector pegs into the side holes at the ends, long end first.', 'Dört bağlantı pimini uzun ucu önde olacak şekilde uçlardaki yan deliklere tak.'))
  const axles = [
    ...a.pegs('connector', base, 'front', [
      [-20, 9],
      [20, 9],
    ]),
    ...a.pegs('connector', base, 'back', [
      [-20, 9],
      [20, 9],
    ]),
  ]

  a.step(t('Push a foam wheel onto each one.', 'Her birine bir köpük teker geçir.'))
  axles.forEach((peg, i) => a.wheelOn(peg, i))

  a.step(t('Push four long pegs into the top, two at each end.', 'Üst yüze, her uca ikişer olmak üzere dört uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-10, -5],
    [-10, 5],
    [10, -5],
    [10, 5],
  ])

  a.step(t('Press a square block onto the front pair…', 'Bir kare bloğu öndeki iki pime bastır…'))
  const front = a.block('square', [-15, 17.5, 0])

  a.step(t('…and the second square block onto the back pair.', '…ikinci kare bloğu da arkadaki iki pime.'))
  const back = a.block('square', [15, 17.5, 0])

  a.step(t('Push two long pegs into the top of the back square block.', 'Arkadaki kare bloğun üstüne iki uzun pim tak.'))
  a.pegs('long', back, 'top', [
    [20, -5],
    [20, 5],
  ])

  a.step(t('Press a round block onto them, curved side down: the seat.', 'Yuvarlak bloğu kavisli yüzü altta olacak şekilde bastır: koltuk.'))
  a.block('round', [20, 27.5, 0], { rot: ROUND_DOWN })

  a.step(t('Push two long pegs into the front side of the front square block.', 'Öndeki kare bloğun ön yanına iki uzun pim tak.'))
  a.pegs('long', front, 'left', [
    [-5, 17.5],
    [5, 17.5],
  ])

  a.step(t('Slide an angle block onto them, slope facing forward: the bonnet.', 'Açılı bloğu eğimli yüzü öne bakacak şekilde pimlere geçir: kaput.'))
  const bonnet = a.block('angle', [-35, 17.5, 0], { rot: ANGLE_BACK, from: 'left' })

  a.step(t('Push two short pegs up into the holes under its slope.', 'Eğiminin altındaki deliklere iki kısa pim tak.'))
  a.pegs('short', bonnet, 'bottom', [
    [-40, -5],
    [-40, 5],
  ])

  a.step(t('Press the second angle block up onto them, slope forward: the nose.', 'İkinci açılı bloğu eğimi önde olacak şekilde alttan pimlere bastır: burun.'))
  // It sits only 2.5 cm off the floor, so it comes up from just below.
  a.block('angle', [-45, 7.5, 0], { rot: ANGLE_BACK, from: 'bottom', approach: 2.4 })

  return a.finish(meta('racecar'))
}
