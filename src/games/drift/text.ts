// The drift game's words, in Turkish and English.
import type { Lang, Text } from '../../engine/kit'
import type { IconName } from '../../icons'

const t = (tr: string, en: string): Text => ({ tr, en })

export const DRIFT_TEXT = {
  title: t('Salon Drifti', 'Living Room Drift'),
  intro: t(
    'Salon bir yarış pistine döndü! Araç kendi kendine gider, sen yönlendir.',
    'The living room is a race track! It drives itself: you steer.',
  ),
  howSteer: t('◀ ▶ düğmeleriyle ya da klavyede ← → tuşlarıyla dön.', 'Steer with the ◀ ▶ buttons, or the ← → keys.'),
  howDrift: t('Virajlarda kay: kayma uzadıkça çarpan büyür.', 'Slide round the bends: the longer the drift, the bigger the multiplier.'),
  howBank: t(
    'Kayma bitince puanlar kaydedilir. Çarparsan o kaymanın puanı gider. Her tamamlanan tur çarpana ×0,5 ekler.',
    'Points are saved when a drift ends. Crash, and that drift’s points are lost. Every lap you finish adds ×0.5 to the multiplier.',
  ),
  howTrack: t(
    'Pist 8 şeklinde: ortadaki kavşaktan düz geç. Yerdeki kâğıtlardaki oklar yolu gösterir.',
    'The track is a figure 8: go straight over the crossing. The arrows drawn on the papers show the way.',
  ),
  howTime: t('Süren 1 dakika. Sıkışırsan ↻ ile (ya da R tuşuyla) yola dön.', 'You have one minute. Stuck? ↻ (or the R key) puts you back on the track.'),
  start: t('Başla', 'Start'),
  go: t('Hadi!', 'Go!'),
  score: t('Puan', 'Score'),
  lap: t('Tur {n}', 'Lap {n}'),
  lapDone: t('{n}. tur tamam!', 'Lap {n} done!'),
  lapBonus: t('Tur bonusu ×{m}', 'Lap bonus ×{m}'),
  drift: t('Drift', 'Drift'),
  crash: t('Çarptın!', 'Crash!'),
  exit: t('Oyundan çık', 'Exit game'),
  exitAsk: t('Oyundan çıkılsın mı?', 'Leave the game?'),
  exitLead: t('Bu turun puanları kaydedilmez.', 'This round’s points won’t be kept.'),
  exitYes: t('Çık', 'Leave'),
  exitNo: t('Oyuna dön', 'Keep playing'),
  reset: t('Yola dön', 'Back on track'),
  resetDone: t('Yola döndün', 'Back on track'),
  left: t('Sola dön', 'Steer left'),
  right: t('Sağa dön', 'Steer right'),
  timeUp: t('Süre doldu!', 'Time’s up!'),
  bestDrift: t('En iyi drift', 'Best drift'),
  laps: t('Tur', 'Laps'),
  crashes: t('Çarpma', 'Crashes'),
  newBest: t('Yeni rekor!', 'New best!'),
  yourBest: t('Rekorun: {n}', 'Your best: {n}'),
  again: t('Tekrar oyna', 'Play again'),
  back: t('Yapıya dön', 'Back to the build'),
  buy: t('Satın al', 'Buy'),
  points: t('puan', 'points'),
} as const

export type DriftKey = keyof typeof DRIFT_TEXT

export function say(lang: Lang, key: DriftKey, vars: Record<string, string | number> = {}): string {
  let s: string = DRIFT_TEXT[key][lang]
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}

export const formatPoints = (lang: Lang, n: number): string => Math.round(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB')

/** End-of-round screens: the minute is up because it's time for something else. */
export const ENDINGS: readonly { icon: IconName; title: Text; line: Text }[] = [
  {
    icon: 'bedtime',
    title: t('Yatma vakti!', 'Bed time!'),
    line: t('Oyuncaklar da uyusun. Yarın yine yarışırız.', 'Toys need sleep too. Race again tomorrow!'),
  },
  {
    icon: 'restaurant',
    title: t('Yemek vakti!', 'Food time!'),
    line: t('Sofra hazır! Pist seni bekler.', 'Dinner’s ready! The track will wait.'),
  },
  {
    icon: 'bathtub',
    title: t('Banyo vakti!', 'Bath time!'),
    line: t('Önce banyo, sonra bir tur daha.', 'Bath first, then one more lap.'),
  },
]
