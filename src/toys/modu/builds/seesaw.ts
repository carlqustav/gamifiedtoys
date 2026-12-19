// Booklet p. 51. All seven blocks: the base rocks on its curved underside and
// carries a long beam: two squares in the middle, a round seat on each side and
// an angle block at each end. A long peg in each square is a handle.
import { ANGLE_BACK, author, meta, t } from './common'

export function seesaw() {
  const a = author()

  a.step(t('Put the base on the floor, flat side up: it rocks on its curved underside.', 'Tabanı düz yüzü üstte olacak şekilde yere koy: kavisli alt yüzünde sallanır.'))
  const base = a.block('base', [0, 5, 0])

  a.step(t('Push the four connector pegs into the middle of the top, long end first.', 'Dört bağlantı pimini uzun ucu önde olacak şekilde üst yüzün ortasına tak.'))
  a.pegs('connector', base, 'top', [
    [-5, -5],
    [-5, 5],
    [5, -5],
    [5, 5],
  ])

  a.step(t('Press a square block onto the left pair.', 'Bir kare bloğu soldaki iki pime bastır.'))
  const left = a.block('square', [-10, 15, 0])

  a.step(t('Press the second square block onto the right pair.', 'İkinci kare bloğu sağdaki iki pime bastır.'))
  const right = a.block('square', [10, 15, 0])

  a.step(t('Push two long pegs into the outer side of each square block.', 'Her kare bloğun dış yanına iki uzun pim tak.'))
  a.pegs('long', left, 'left', [
    [-5, 15],
    [5, 15],
  ])
  a.pegs('long', right, 'right', [
    [-5, 15],
    [5, 15],
  ])

  a.step(t('Slide a round block onto each pair, curved side up: the seats.', 'Her iki pime bir yuvarlak blok geçir, kavisli yüzü üstte: oturaklar.'))
  const seatL = a.block('round', [-35, 15, 0], { from: 'left' })
  const seatR = a.block('round', [35, 15, 0], { from: 'right' })

  a.step(t('Push two short pegs into the outer end of each seat.', 'Her oturağın dış ucuna iki kısa pim tak.'))
  a.pegs('short', seatL, 'left', [
    [-5, 15],
    [5, 15],
  ])
  a.pegs('short', seatR, 'right', [
    [-5, 15],
    [5, 15],
  ])

  a.step(t('Slide an angle block onto each end, slope facing out: the footrests.', 'Her uca eğimli yüzü dışa bakacak şekilde bir açılı blok geçir: ayaklıklar.'))
  a.block('angle', [-60, 15, 0], { rot: ANGLE_BACK, from: 'left' })
  a.block('angle', [60, 15, 0], { from: 'right' })

  a.step(t('A long peg in the middle of each square block is a handle. Sit facing each other and rock!', 'Her kare bloğun ortasındaki uzun pim tutamak olur. Karşılıklı oturun ve sallanın!'), meta('seesaw').tip)
  a.pegs('long', left, 'top', [[-10, 0]])
  a.pegs('long', right, 'top', [[10, 0]])

  return a.finish(meta('seesaw'))
}
