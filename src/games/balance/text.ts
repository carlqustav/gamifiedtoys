// Balance Tower's words, in Turkish and English. The end screens are the drift
// game's (time for bed, food or a bath).
import type { Lang, Text } from '../../engine/kit'

const t = (tr: string, en: string): Text => ({ tr, en })

export const BALANCE_TEXT = {
  title: t('Denge Kulesi', 'Balance Tower'),
  intro: t(
    'Setin parçaları yağıyor! Denge tahtasını kaydır, onları yakala ve yapını olabildiğince yükselt.',
    'The set’s parts are falling! Slide the balance board to catch them, and build as high as you can.',
  ),
  howMove: t('Tahtayı parmağınla ya da fareyle tutup sağa sola sürükle.', 'Grab the board with your finger or the mouse and drag it left and right.'),
  howSettle: t(
    'Bir parça değdikten 1 saniye sonra, nasıl duruyorsa öyle yapıya katılır ve puan kazandırır. Ondan sonra hiç düşmez.',
    'A second after it lands, a piece joins the build just as it lies, and scores. After that it can never fall.',
  ),
  howBalance: t(
    'O saniye içinde parça devrilebilir, yuvarlanabilir, kayabilir; yere düşen kaybolur. Ağırlık bir yana binerse tahta yatar: alçalan yana kaydırıp dengele.',
    'Until then it can tip, roll or slide off, and one that reaches the floor is lost. Weight on one side tips the board: slide towards the low side to steady it.',
  ),
  howHeight: t('Yapın yükseldikçe çarpan büyür: her 10 cm ×0,5 ekler. Süren 1 dakika.', 'The higher your build, the bigger the multiplier: every 10 cm adds ×0.5. You have one minute.'),
  start: t('Başla', 'Start'),
  go: t('Hadi!', 'Go!'),
  score: t('Puan', 'Score'),
  height: t('{n} cm · ×{m}', '{n} cm · ×{m}'),
  heightLabel: t('Yükseklik ve çarpan', 'Height and multiplier'),
  lost: t('Düştü', 'Dropped'),
  exit: t('Oyundan çık', 'Exit game'),
  exitAsk: t('Oyundan çıkılsın mı?', 'Leave the game?'),
  exitLead: t('Bu turun puanları kaydedilmez.', 'This round’s points won’t be kept.'),
  exitYes: t('Çık', 'Leave'),
  exitNo: t('Oyuna dön', 'Keep playing'),
  dragHint: t('Tahtayı tut ve sürükle', 'Grab the board and drag'),
  timeUp: t('Süre doldu!', 'Time’s up!'),
  joined: t('Yapıya katılan', 'Joined the build'),
  dropped: t('Düşen', 'Dropped'),
  tallest: t('Yükseklik', 'Height'),
  cm: t('{n} cm', '{n} cm'),
  newBest: t('Yeni rekor!', 'New best!'),
  yourBest: t('Rekorun: {n}', 'Your best: {n}'),
  again: t('Tekrar oyna', 'Play again'),
  back: t('Yapıya dön', 'Back to the build'),
  buy: t('Satın al', 'Buy'),
  points: t('puan', 'points'),
} as const

export type BalanceKey = keyof typeof BALANCE_TEXT

export function say(lang: Lang, key: BalanceKey, vars: Record<string, string | number> = {}): string {
  let s: string = BALANCE_TEXT[key][lang]
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}
