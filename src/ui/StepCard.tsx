import type { Build, Lang, Product } from '../engine/kit'
import { ageLabel, timeLabel, tr } from './i18n'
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
  onStart: () => void
}

const KIND_ORDER = { block: 0, wheel: 1, caster: 2, peg: 3 } as const

export function StepCard({ lang, build, product, slide, parts, icons, onReplay, onStart }: Props) {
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
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M5 12a7 7 0 1 0 2-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M5 4v4h4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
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
          <div className="gt-actions">
            <button type="button" className="gt-btn gt-btn-primary" onClick={onStart}>
              {tr(lang, 'startBuilding')}
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {/* Placeholder: games will run in this same 3D scene (see engine/minigame.ts). */}
            <button type="button" className="gt-btn gt-btn-game" disabled aria-describedby="gt-game-soon">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path
                  d="M7.5 8h9a4.5 4.5 0 0 1 4.4 5.4l-.7 3.4a2.3 2.3 0 0 1-3.9 1.1L14.6 16H9.4l-1.7 1.9a2.3 2.3 0 0 1-3.9-1.1l-.7-3.4A4.5 4.5 0 0 1 7.5 8z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M8 11v3M6.5 12.5h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="15.5" cy="11.5" r="1.1" fill="currentColor" />
                <circle cx="17.5" cy="13.5" r="1.1" fill="currentColor" />
              </svg>
              <span className="gt-btn-label">{tr(lang, 'minigame')}</span>
              <span className="gt-soon" id="gt-game-soon">
                {tr(lang, 'minigameSoon')}
              </span>
            </button>
          </div>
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
