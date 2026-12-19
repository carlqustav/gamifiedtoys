import type { Build, Lang, Product } from '../engine/kit'
import { ageLabel, timeLabel, tr } from './i18n'
import { Icon } from './Icon'
import { FINISHED, PARTS, stepOfSlide } from './slides'

interface Props {
  lang: Lang
  build: Build
  product: Product
  slide: number
  /** Part type → count for this card. */
  parts: ReadonlyMap<string, number>
  icons: Readonly<Record<string, string>>
  onReplay?: () => void
}

const KIND_ORDER = { block: 0, wheel: 1, caster: 2, peg: 3 } as const

export function StepCard({ lang, build, product, slide, parts, icons, onReplay }: Props) {
  const N = build.steps.length
  const isFinished = slide === FINISHED
  const isParts = slide === PARTS
  const stepNo = stepOfSlide(slide)
  const step = !isFinished && !isParts ? build.steps[stepNo! - 1] : null
  const usesCasters = build.parts.some((p) => product.partTypes[p.type].kind === 'caster')

  const chips = [...parts.entries()].sort(([a], [b]) => {
    const ka = KIND_ORDER[product.partTypes[a].kind]
    const kb = KIND_ORDER[product.partTypes[b].kind]
    return ka - kb || a.localeCompare(b)
  })

  return (
    <section className={`gt-card${isFinished ? ' gt-card-finished' : ''}`} aria-live="polite">
      <div className="gt-card-head">
        <span className="gt-card-kicker">
          {isFinished ? tr(lang, 'finishedKicker') : isParts ? tr(lang, 'parts') : tr(lang, 'step', { n: stepNo!, total: N })}
        </span>
        {onReplay && (
          <button type="button" className="gt-link-btn" onClick={onReplay}>
            <Icon name="replay" size={18} />
            {tr(lang, 'replay')}
          </button>
        )}
        {isFinished && (
          <span className="gt-card-meta">
            {ageLabel(lang, build.ages)} · {timeLabel(lang, build.minutes)} · {tr(lang, 'steps', { n: N })}
          </span>
        )}
      </div>

      {isFinished ? (
        <>
          <p className="gt-card-text gt-card-lead">{build.description[lang]}</p>
        </>
      ) : (
        <h2 className="gt-card-title">{isParts ? tr(lang, 'partsTitle') : step!.text[lang]}</h2>
      )}
      {isParts && <p className="gt-card-text">{tr(lang, 'partsHint')}</p>}

      {chips.length > 0 && (
        <ul className="gt-chips">
          {chips.map(([type, n]) => (
            <li key={type} className="gt-chip">
              {icons[type] ? <img src={icons[type]} alt="" width={40} height={40} /> : <span className="gt-chip-dot" />}
              <span className="gt-chip-n">{n}×</span>
              <span className="gt-chip-name">{product.partTypes[type].name[lang]}</span>
            </li>
          ))}
        </ul>
      )}

      {step?.tip && (
        <p className="gt-tip">
          <strong>{tr(lang, 'tip')}:</strong> {step.tip[lang]}
        </p>
      )}
      {isFinished && build.tip && (
        <p className="gt-tip">
          <strong>{tr(lang, 'tip')}:</strong> {build.tip[lang]}
        </p>
      )}
      {isFinished && (build.safety || usesCasters) && (
        <p className="gt-safety">
          <strong>{tr(lang, 'safetyTitle')}:</strong> {tr(lang, 'safety')}
        </p>
      )}
      {isParts && <p className="gt-note">{tr(lang, 'pegWarning')}</p>}
    </section>
  )
}
