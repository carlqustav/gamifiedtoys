import type { Category, Lang, Text } from '../engine/kit'

const STRINGS = {
  builds: { tr: 'Yapılar', en: 'Builds' },
  allBuilds: { tr: 'Tüm yapılar', en: 'All builds' },
  guideTitle: { tr: '3D Kurulum Rehberi', en: '3D Building Guide' },
  possibilities: { tr: '{n} farklı yapı', en: '{n} things to build' },
  soon: { tr: '3D yakında', en: '3D soon' },
  steps: { tr: '{n} adım', en: '{n} steps' },
  ages: { tr: '{a}–{b} yaş', en: 'Ages {a}–{b}' },
  agesMonths: { tr: '{a}–{b} ay', en: '{a}–{b} months' },
  seconds: { tr: '{n} sn', en: '{n} s' },
  minutes: { tr: '{n} dk', en: '{n} min' },
  page: { tr: 'Kitapçık s. {n}', en: 'Booklet p. {n}' },
  parts: { tr: 'Parçalar', en: 'Parts' },
  partsTitle: { tr: 'Gereken parçalar', en: 'Parts you need' },
  partsHint: {
    tr: 'Parçaları yere serin. Her adımda hangi parçanın nereye gittiğini göstereceğiz.',
    en: 'Lay the parts out on the floor. Each step shows where the next parts go.',
  },
  finished: { tr: 'Yapı', en: 'Build' },
  finishedKicker: { tr: 'Bitmiş hali', en: 'The finished build' },
  startBuilding: { tr: 'Kurmaya başla', en: 'Start building' },
  startShort: { tr: 'Başla', en: 'Start' },
  seeBuild: { tr: 'İncele', en: 'Inspect' },
  buy: { tr: 'Satın al', en: 'Buy' },
  minigame: { tr: 'Mini oyun', en: 'Mini game' },
  minigameSoon: { tr: 'Yakında', en: 'Soon' },
  play: { tr: 'Oyna', en: 'Play' },
  best: { tr: 'Rekor', en: 'Best' },
  step: { tr: 'Adım {n}/{total}', en: 'Step {n} of {total}' },
  prev: { tr: 'Önceki adım', en: 'Previous step' },
  next: { tr: 'Sonraki adım', en: 'Next step' },
  finish: { tr: 'Bitti! Yapıya dön', en: 'Done! Show the build' },
  autoplay: { tr: 'Otomatik oynat', en: 'Autoplay' },
  pause: { tr: 'Duraklat', en: 'Pause' },
  replay: { tr: 'Adımı tekrar oynat', en: 'Replay step' },
  resetView: { tr: 'Görünümü sıfırla', en: 'Reset view' },
  back: { tr: 'Yapılar', en: 'Builds' },
  leave: { tr: 'Ürüne dön', en: 'Back to product' },
  tip: { tr: 'İpucu', en: 'Tip' },
  safetyTitle: { tr: 'Güvenlik', en: 'Safety' },
  safety: {
    tr: 'Döner tekerli yapıları bir yetişkin gözetiminde kurun ve kullanın; bunları denge oyuncağı gibi düşünün. Yalnızca içeride, ahşap veya halı zeminde oynayın; dışarıda ya da eğimli zeminde kullanmayın. Frenleri yoktur. En fazla 50 kg.',
    en: 'Build and play with swirly-wheel builds under adult supervision and treat them as balancing toys. Play indoors on wooden or carpeted floors only, never outdoors or on slopes. There is no brake. Max 50 kg.',
  },
  pegWarning: {
    tr: '10 aylıktan küçük ya da desteksiz oturamayan çocuklar pimlerle gözetimsiz oynamamalıdır.',
    en: 'Children under 10 months, or who cannot sit up unaided, should not play with the pegs unsupervised.',
  },
  colorway: { tr: 'Renk', en: 'Colour' },
  language: { tr: 'Dil', en: 'Language' },
  noWebgl: {
    tr: 'Bu cihaz 3D görüntülemeyi desteklemiyor. Kurulum kitapçığı yine de ürün sayfasında.',
    en: 'This device cannot show 3D. The building booklet is still on the product page.',
  },
  loading: { tr: 'Yükleniyor…', en: 'Loading…' },
  filterAll: { tr: 'Hepsi', en: 'All' },
  tabBuilds: { tr: 'Yapılar', en: 'Builds' },
  tabGames: { tr: 'Oyunlar', en: 'Games' },
  sections: { tr: 'Bölümler', en: 'Sections' },
  gamesTitle: { tr: 'Mini oyunlar', en: 'Mini games' },
  gamesCount: { tr: '{n} oyun, yapınla birlikte', en: '{n} games to play with your builds' },
  playsOn: { tr: '{n} yapıyla oynanır', en: 'Played on {n} builds' },
  playsOnOne: { tr: 'Bu yapıyla oynanır', en: 'Played on this build' },
  dragHint: { tr: 'Döndürmek için sürükle', en: 'Drag to turn' },
  booklet: { tr: 'Kitapçık', en: 'Booklet' },
  stepOf: { tr: '{n}. adım', en: 'Step {n}' },
} as const satisfies Record<string, Text>

export type StringKey = keyof typeof STRINGS

export const CATEGORY_NAMES: Record<Category, Text> = {
  ride: { tr: 'Binekler', en: 'Ride-ons' },
  balance: { tr: 'Denge', en: 'Balance' },
  furniture: { tr: 'Mobilya', en: 'Furniture' },
  climb: { tr: 'Tırmanma ve emekleme', en: 'Climb & crawl' },
  pretend: { tr: 'Hayal oyunu', en: 'Pretend play' },
}

export function tr(lang: Lang, key: StringKey, vars: Record<string, string | number> = {}): string {
  let s: string = STRINGS[key][lang]
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}

export const text = (lang: Lang, t: Text): string => t[lang]

const fmt = (lang: Lang, n: number) => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB', { maximumFractionDigits: 1 })

export function ageLabel(lang: Lang, [a, b]: readonly [number, number]): string {
  if (b <= 2 && (a % 1 !== 0 || b % 1 !== 0)) return tr(lang, 'agesMonths', { a: Math.round(a * 12), b: Math.round(b * 12) })
  return tr(lang, 'ages', { a: fmt(lang, a), b: fmt(lang, b) })
}

export function timeLabel(lang: Lang, minutes: number): string {
  return minutes < 1 ? tr(lang, 'seconds', { n: Math.round(minutes * 60) }) : tr(lang, 'minutes', { n: fmt(lang, minutes) })
}

export function detectLang(param: string | null): Lang {
  const v = (param ?? document.documentElement.lang ?? navigator.language ?? 'tr').toLowerCase()
  return v.startsWith('en') ? 'en' : 'tr'
}
