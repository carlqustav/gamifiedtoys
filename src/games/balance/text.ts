// Balance Tower's words, in Turkish and English. The end screens are the drift
// game's (time for bed, food or a bath).
import type { Lang, Text } from '../../engine/kit'

const t = (tr: string, en: string): Text => ({ tr, en })

export const BALANCE_TEXT = {
  title: t('Denge Kulesi', 'Balance Tower'),
  intro: t(
    'Bloklar yağıyor! Denge tahtasını kaydır, onları yakala ve kuleni devirmeden yükselt.',
    'Blocks are falling! Slide the balance board to catch them, and build a tower without tipping it.',
  ),
  howMove: t('Tahtayı parmağınla ya da fareyle tutup sağa sola sürükle.', 'Grab the board with your finger or the mouse and drag it left and right.'),
  howBalance: t(
    'Ağırlık bir yana binerse tahta yatar. Sonraki bloğu öbür yana koy ya da tahtayı alçalan yana kaydırıp dengele.',
    'Too much weight on one side tips the board. Catch the next block on the other side, or slide towards the low side to steady it.',
  ),
  howRow: t('Bir sırayı uçtan uca doldurursan sıra silinir: +100!', 'Fill a row from end to end and it clears: +100!'),
  howTime: t('Süren 1 dakika. Tahtadan kayan blok puanını da götürür.', 'You have one minute. A block that slides off takes its points with it.'),
  start: t('Başla', 'Start'),
  go: t('Hadi!', 'Go!'),
  score: t('Puan', 'Score'),
  height: t('Kule: {n} sıra', 'Tower: {n} rows'),
  row: t('Sıra tamam!', 'Row!'),
  spill: t('Kaydı!', 'Slid off!'),
  miss: t('Kaçtı', 'Missed'),
  exit: t('Oyundan çık', 'Exit game'),
  exitAsk: t('Oyundan çıkılsın mı?', 'Leave the game?'),
  exitLead: t('Bu turun puanları kaydedilmez.', 'This round’s points won’t be kept.'),
  exitYes: t('Çık', 'Leave'),
  exitNo: t('Oyuna dön', 'Keep playing'),
  dragHint: t('Tahtayı tut ve sürükle', 'Grab the board and drag'),
  timeUp: t('Süre doldu!', 'Time’s up!'),
  caught: t('Yakalanan', 'Caught'),
  rows: t('Silinen sıra', 'Rows cleared'),
  spills: t('Kayan', 'Slid off'),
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
