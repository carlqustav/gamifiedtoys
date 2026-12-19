import { useEffect, useRef } from 'react'
import type { Lang } from '../engine/kit'
import { tr } from './i18n'
import { FINISHED, PARTS, stepOfSlide } from './slides'

interface Props {
  lang: Lang
  /** Number of action steps (N). */
  count: number
  /** Current slide: 0 = finished build, 1 = parts, 2..N + 1 = steps 1..N. */
  slide: number
  onGo: (slide: number) => void
}

export const Star = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path
      d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
)

export function StepBar({ lang, count, slide, onGo }: Props) {
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-pill="${slide}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [slide])

  const slides = Array.from({ length: count + 2 }, (_, i) => i)
  return (
    <nav className="gt-stepbar" aria-label={tr(lang, 'steps', { n: count })}>
      <ol className="gt-pills" ref={listRef}>
        {slides.map((i) => {
          const step = stepOfSlide(i)
          const label = i === FINISHED ? tr(lang, 'finished') : i === PARTS ? tr(lang, 'parts') : String(step)
          // The finished build is not part of the progress: never "done".
          const state = i === slide ? 'current' : i !== FINISHED && i < slide ? 'done' : 'todo'
          return (
            <li key={i}>
              <button
                type="button"
                data-pill={i}
                className={`gt-pill gt-pill-${state}${i <= PARTS ? ' gt-pill-wide' : ''}${i === FINISHED ? ' gt-pill-finished' : ''}`}
                aria-current={i === slide ? 'step' : undefined}
                aria-label={i === FINISHED ? tr(lang, 'finishedKicker') : i === PARTS ? label : tr(lang, 'stepOf', { n: step! })}
                onClick={() => onGo(i)}
              >
                {i === FINISHED && <Star />}
                {label}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

interface AutoProps {
  lang: Lang
  auto: boolean
  onToggle: () => void
}

/** Play the build step by step (autoplay), or pause it: in the 3D view's corner opposite reset-view. */
export function AutoButton({ lang, auto, onToggle }: AutoProps) {
  return (
    <button
      type="button"
      className={`gt-icon-btn gt-auto${auto ? ' is-on' : ''}`}
      onClick={onToggle}
      aria-pressed={auto}
      aria-label={auto ? tr(lang, 'pause') : tr(lang, 'autoplay')}
      title={auto ? tr(lang, 'pause') : tr(lang, 'autoplay')}
    >
      {auto ? (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      )}
    </button>
  )
}

interface SideProps {
  lang: Lang
  count: number
  slide: number
  onGo: (slide: number) => void
}

/** Previous and next step, on the left and right of the build (see .gt-controls). */
export function SideNav({ lang, count, slide, onGo }: SideProps) {
  const last = count + 1
  return (
    <>
      <button type="button" className="gt-side gt-side-prev" onClick={() => onGo(slide - 1)} disabled={slide === FINISHED} aria-label={tr(lang, 'prev')} title={tr(lang, 'prev')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {slide === last ? (
        // After the last step, "next" leads back to the finished build.
        <button type="button" className="gt-side gt-side-next is-finish" onClick={() => onGo(FINISHED)} aria-label={tr(lang, 'finish')} title={tr(lang, 'finish')}>
          <Star />
        </button>
      ) : (
        <button type="button" className="gt-side gt-side-next" onClick={() => onGo(slide + 1)} aria-label={tr(lang, 'next')} title={tr(lang, 'next')}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </>
  )
}
