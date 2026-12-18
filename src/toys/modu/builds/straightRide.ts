// Booklet p. 31. Two squares on four foam wheels, a round seat, an angle head with handlebars.
import { author, meta, t } from './common'

export function straightRide() {
  const a = author()
  // Wheel axles sit at the squares' mid height; foam wheels are 18 cm across, so centre y = 9.

  a.step(t('Lay a square block down: the back of the ride.', 'Bir kare bloğu yatır: bineğin arka kısmı.'))
  const back = a.block('square', [-10, 9, 0])

  a.step(t('Push two long pegs into its front side.', 'Ön yanına iki uzun pim tak.'))
  a.pegs('long', back, 'right', [
    [-5, 9],
    [5, 9],
  ])

  a.step(t('Slide a second square block onto the pegs.', 'İkinci kare bloğu pimlere geçir.'))
  const front = a.block('square', [10, 9, 0], { from: 'right' })

  a.step(
    t('Push the four connector pegs into the sides as axles, long end first.', 'Dört bağlantı pimini uzun ucu önde olacak şekilde yanlara dingil olarak tak.'),
  )
  const axles = [
    ...a.pegs('connector', back, 'front', [[-15, 9]]),
    ...a.pegs('connector', front, 'front', [[15, 9]]),
    ...a.pegs('connector', back, 'back', [[-15, 9]]),
    ...a.pegs('connector', front, 'back', [[15, 9]]),
  ]

  a.step(
    t('Push a foam wheel onto each axle. Turned one way it rolls quietly, the other way it hums.', 'Her dingile bir köpük teker geçir. Bir yöne takınca sessiz döner, öbür yöne takınca vızıldar.'),
  )
  axles.forEach((peg, i) => a.wheelOn(peg, i))

  a.step(
    t('Push a long peg and a short peg into the top.', 'Üst yüze bir uzun ve bir kısa pim tak.'),
    meta('straight-ride').tip,
  )
  a.pegs('long', back, 'top', [[-10, 0]])
  a.pegs('short', front, 'top', [[5, 5]])

  a.step(t('Press a round block onto both pegs, curved side up: the seat.', 'Yuvarlak bloğu kavisli yüzü üstte olacak şekilde iki pime bastır: oturak.'))
  const seat = a.block('round', [-5, 19, 0])

  a.step(t('Push two short pegs into the front end of the seat.', 'Oturağın ön ucuna iki kısa pim tak.'))
  a.pegs('short', seat, 'right', [
    [-5, 19],
    [5, 19],
  ])

  a.step(t('Slide an angle block onto them, slope facing forward.', 'Açılı bloğu eğimli yüzü öne bakacak şekilde pimlere geçir.'))
  const head = a.block('angle', [20, 19, 0], { from: 'right' })

  a.step(t('Two long pegs in the top are the handlebars.', 'Üstteki iki uzun pim gidon olur.'))
  a.pegs('long', head, 'top', [
    [15, -5],
    [15, 5],
  ])

  return a.finish(meta('straight-ride'))
}
