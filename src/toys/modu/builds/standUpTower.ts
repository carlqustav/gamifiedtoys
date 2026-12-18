// Booklet p. 29. Squares and an angle block stacked on the upside-down base, with short pegs as grips.
import { author, FLIPPED, meta, t } from './common'

export function standUpTower() {
  const a = author()

  a.step(t('Turn the base upside down so the raised middle is on top.', 'Tabanı ters çevir; yükseltili orta kısım üstte kalsın.'))
  const base = a.block('base', [0, 5, 0], { rot: FLIPPED })

  a.step(t('Push two long pegs into the raised middle.', 'Yükseltili ortadaki iki deliğe uzun pim tak.'))
  a.pegs('long', base, 'top', [
    [-5, -5],
    [-5, 5],
  ])

  a.step(t('Press a square block onto them.', 'Kare bloğu pimlerin üzerine bastır.'))
  const low = a.block('square', [0, 15, 0])

  a.step(t('Push two long pegs into the top, on the other side.', 'Üst yüzün öbür tarafına iki uzun pim tak.'))
  a.pegs('long', low, 'top', [
    [5, -5],
    [5, 5],
  ])

  a.step(t('Press the second square block on top.', 'İkinci kare bloğu üstüne bastır.'))
  const high = a.block('square', [0, 25, 0])

  a.step(t('Two more long pegs into the top.', 'Üstüne iki uzun pim daha tak.'))
  a.pegs('long', high, 'top', [
    [-5, -5],
    [-5, 5],
  ])

  a.step(t('Finish the tower with an angle block.', 'Kuleyi açılı blokla tamamla.'))
  const cap = a.block('angle', [0, 35, 0])

  a.step(
    t(
      'Push a short peg into the front of each block: grips for little hands pulling up to stand.',
      'Her bloğun önüne bir kısa pim tak: ayağa kalkmaya çalışan minik eller için tutamaklar.',
    ),
  )
  a.pegs('short', low, 'front', [[-5, 15]])
  a.pegs('short', high, 'front', [[5, 25]])
  a.pegs('short', cap, 'front', [[-5, 35]])

  return a.finish(meta('stand-up-tower'))
}
