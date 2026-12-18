// Booklet p. 33. Two legs (angle foot, standing square) bridged by two round blocks: 40 × 30 cm to crawl through.
import { ANGLE_BACK, author, meta, SQUARE_STANDING, t } from './common'

export function crawlingArch() {
  const a = author()

  a.step(
    t('Put two angle blocks on the floor, 40 cm apart, slopes facing out: the feet.', 'İki açılı bloğu 40 cm arayla, eğimleri dışa bakacak şekilde yere koy: ayaklar.'),
  )
  const leftFoot = a.block('angle', [-30, 5, 0], { rot: ANGLE_BACK })
  const rightFoot = a.block('angle', [30, 5, 0])

  a.step(t('Push two long pegs into the top of each foot.', 'Her ayağın üstüne iki uzun pim tak.'))
  a.pegs('long', leftFoot, 'top', [
    [-25, -5],
    [-25, 5],
  ])
  a.pegs('long', rightFoot, 'top', [
    [25, -5],
    [25, 5],
  ])

  a.step(t('Stand a square block up on each pair of pegs.', 'Her pim çiftinin üzerine bir kare bloğu dik olarak tak.'))
  const leftLeg = a.block('square', [-25, 20, 0], { rot: SQUARE_STANDING })
  const rightLeg = a.block('square', [25, 20, 0], { rot: SQUARE_STANDING })

  a.step(
    t('Push two connector pegs into the top of each square, long end first.', 'Her kare bloğun üstüne uzun ucu önde olacak şekilde iki bağlantı pimi tak.'),
  )
  a.pegs('connector', leftLeg, 'top', [
    [-25, -5],
    [-25, 5],
  ])
  a.pegs('connector', rightLeg, 'top', [
    [25, -5],
    [25, 5],
  ])

  a.step(t('Press a round block onto one leg, curved side up.', 'Bir ayağın üstüne yuvarlak bloğu kavisli yüzü üstte olacak şekilde bastır.'))
  const left = a.block('round', [-15, 35, 0])

  a.step(t('Push two long pegs into its inner end.', 'İç ucuna iki uzun pim tak.'))
  a.pegs('long', left, 'right', [
    [-5, 35],
    [5, 35],
  ])

  a.step(
    t('Press the second round block onto the other leg and the pegs to close the arch.', 'Kemeri kapatmak için ikinci yuvarlak bloğu diğer ayağa ve pimlere bastır.'),
  )
  a.block('round', [15, 35, 0], { approach: 9 })

  return a.finish(meta('crawling-arch'))
}
