// Booklet p. 47. The base on four foam wheels, a tower of two squares at one
// end and an angle block on top with a handle sticking out of each side.
import { ANGLE_BACK, author, meta, t } from './common'

export function walker() {
  const a = author()
  // Axles go into the wing side holes (1.5 above the base's centre); foam
  // wheels are 18 cm across, so the axles sit at y = 9 and the base at 7.5.

  a.step(t('Hold the base flat side up: the bottom of the walker.', 'Tabanı düz yüzü üstte olacak şekilde tut: yürüteçin alt kısmı.'))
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

  a.step(t('Push two long pegs into the top, near one end.', 'Üst yüze, bir uca yakın iki uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-10, -5],
    [-10, 5],
  ])

  a.step(t('Press a square block onto them.', 'Kare bloğu pimlere bastır.'))
  const low = a.block('square', [-15, 17.5, 0])

  a.step(t('Push a long and a short peg into its top.', 'Üstüne bir uzun ve bir kısa pim tak.'))
  a.pegs('long', low, 'top', [[-15, 0]])
  a.pegs('short', low, 'top', [[-20, -5]])

  a.step(t('Press the second square block onto them.', 'İkinci kare bloğu pimlere bastır.'))
  const high = a.block('square', [-15, 27.5, 0])

  a.step(t('Push two short pegs into its top, on the outer side.', 'Üstüne, dış tarafa iki kısa pim tak.'))
  a.pegs('short', high, 'top', [
    [-20, -5],
    [-20, 5],
  ])

  a.step(t('Press an angle block onto them, slope facing out.', 'Açılı bloğu eğimli yüzü dışa bakacak şekilde bastır.'))
  const head = a.block('angle', [-15, 37.5, 0], { rot: ANGLE_BACK })

  a.step(t('A long peg in each side is a handle. Hold on and walk!', 'İki yanındaki uzun pimler tutamak olur. Tutun ve yürü!'), meta('walker').tip)
  a.pegs('long', head, 'front', [[-10, 37.5]])
  a.pegs('long', head, 'back', [[-10, 37.5]])

  return a.finish(meta('walker'))
}
