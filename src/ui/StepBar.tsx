import { useEffect, useRef, useState } from 'react'
import type { Lang } from '../engine/kit'
import type { MinigameDef } from '../engine/minigame'
import { tr } from './i18n'
import { Icon } from './Icon'
import { FINISHED, PARTS, stepOfSlide } from './slides'

interface Props {
  lang: Lang
  /** Number of action steps (N). */
  count: number
  /** Current slide: 0 = finished build, 1 = parts, 2..N + 1 = steps 1..N. */
  slide: number
  onGo: (slide: number) => void
}

export function StepBar({ lang, count, slide, onGo }: Props) {
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-pill="${slide}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [slide])

  // More pills off either end? A faint glow on that side says so.
  const [more, setMore] = useState({ left: false, right: false })
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const check = () => {
      const left = list.scrollLeft > 2
      const right = list.scrollLeft + list.clientWidth < list.scrollWidth - 2
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
    }
    check()
    list.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(list)
    return () => {
      list.removeEventListener('scroll', check)
      ro.disconnect()
    }
  }, [count])

  const slides = Array.from({ length: count + 2 }, (_, i) => i)
  return (
    <nav className="gt-stepbar" aria-label={tr(lang, 'steps', { n: count })}>
      <div className={`gt-pills-wrap${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''}`}>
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
                {i === FINISHED && <Icon name="build" size={18} />}
                {label}
              </button>
            </li>
          )
        })}
      </ol>
      </div>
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

/** Previous and next step, on the left and right of the build (see .gt-controls). They wrap round:
 *  next after the last step and previous before the first both lead to the build's other end. */
export function SideNav({ lang, count, slide, onGo }: SideProps) {
  const last = count + 1
  return (
    <>
      <button type="button" className="gt-side gt-side-prev" onClick={() => onGo(slide === FINISHED ? last : slide - 1)} aria-label={tr(lang, 'prev')} title={tr(lang, 'prev')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {slide === last ? (
        // After the last step, "next" leads back to the finished build.
        <button type="button" className="gt-side gt-side-next is-finish" onClick={() => onGo(FINISHED)} aria-label={tr(lang, 'finish')} title={tr(lang, 'finish')}>
          <Icon name="build" size={26} />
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

interface StartProps {
  lang: Lang
  onStart: () => void
}

/** On the build slide, in autoplay's corner: go to the parts and start building. */
export function StartButton({ lang, onStart }: StartProps) {
  return (
    <button type="button" className="gt-btn gt-btn-primary gt-start" onClick={onStart} title={tr(lang, 'startBuilding')}>
      <span className="gt-btn-label">{tr(lang, 'startBuilding')}</span>
      <span className="gt-btn-short" aria-hidden="true">
        {tr(lang, 'startShort')}
      </span>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

interface GameProps {
  lang: Lang
  /** The build's game, if it has one; without one the button says "Soon". */
  game?: MinigameDef
  onPlay?: () => void
  /** Best score kept for this game, shown on the button. */
  best?: number | null
}

/** On the build slide, between Start building and reset view. Games run in this
 *  same 3D scene (see engine/minigame.ts). */
export function GameButton({ lang, game, onPlay, best }: GameProps) {
  if (game && onPlay)
    return (
      <button type="button" className="gt-btn gt-btn-game gt-btn-play" onClick={onPlay} title={game.title[lang]}>
        <Icon name="game" size={24} />
        <span className="gt-btn-label">{game.title[lang]}</span>
        <span className="gt-btn-short" aria-hidden="true">
          {tr(lang, 'play')}
        </span>
        {best ? (
          <span className="gt-best" title={tr(lang, 'best')}>
            <span className="gt-best-k">{tr(lang, 'best')}</span> {best.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}
          </span>
        ) : null}
      </button>
    )
  return (
    <button type="button" className="gt-btn gt-btn-game" disabled aria-describedby="gt-game-soon">
      <Icon name="game" size={24} />
      <span className="gt-btn-label">{tr(lang, 'minigame')}</span>
      <span className="gt-soon" id="gt-game-soon">
        {tr(lang, 'minigameSoon')}
      </span>
    </button>
  )
}
