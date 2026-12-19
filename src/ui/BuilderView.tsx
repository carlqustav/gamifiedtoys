import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AssemblyView } from '../engine/assembly/AssemblyView'
import { BuildPlayer } from '../engine/assembly/BuildPlayer'
import type { Build, Colorway, Lang, Product } from '../engine/kit'
import type { Minigame } from '../engine/minigame'
import { bestScore } from '../engine/scores'
import { Viewer } from '../engine/Viewer'
import type { VisualFactory } from '../engine/visuals'
import { tr } from './i18n'
import { Icon } from './Icon'
import { builtSteps, FINISHED, PARTS, slideOfStep, stepOfSlide } from './slides'
import { AutoButton, GameButton, SideNav, StartButton, StepBar } from './StepBar'
import { StepCard } from './StepCard'

interface Engine {
  viewer: Viewer
  assembly: AssemblyView
  player: BuildPlayer
  factory: VisualFactory
}

export interface BuilderViewProps {
  product: Product
  build: Build
  lang: Lang
  colorway: Colorway
  /** Action step to open on (0 = parts); null opens the finished build. */
  initialStep: number | null
  partIcons: Readonly<Record<string, string>>
  makeFactory: (c: Colorway) => VisualFactory
  /** Called with the action step shown (0 = parts), or null on the finished build. */
  onStep: (step: number | null) => void
  /** Start the build's game as soon as the view is up (from a catalog card's game button). */
  startGame?: boolean
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

export function BuilderView(props: BuilderViewProps) {
  const { product, build, lang, colorway, makeFactory, onStep } = props
  const N = build.steps.length
  const hostRef = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const [slide, setSlide] = useState(() => slideOfStep(props.initialStep, N))
  const slideRef = useRef(slide)
  const prevSlide = useRef<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(false)
  const [noWebgl, setNoWebgl] = useState(false)
  const reduced = usePrefersReducedMotion()
  const game = useMemo(() => product.minigames?.find((g) => g.build === build.id), [product, build.id])
  // Opened from a catalog card's game button: in game mode from the first
  // paint, so the build page never shows before the game.
  const [playing, setPlaying] = useState(() => !!props.startGame && !!game)
  const [entering] = useState(() => !!props.startGame && !!game)
  /** The engine is up (set by the engine effect), so a game can start. */
  const [ready, setReady] = useState(false)
  /** While a game runs it owns the scene: the guide neither poses parts nor takes keys. */
  const playingRef = useRef(false)
  const running = useRef<Minigame | null>(null)
  const hudRef = useRef<HTMLDivElement>(null)

  slideRef.current = slide

  // A running game. Declared before the engine so that, on unmount, the game
  // stops while the viewer it changed still exists.
  useEffect(() => {
    const e = engine.current
    const hud = hudRef.current
    if (!playing || !ready || !game || !e || !hud) return
    playingRef.current = true
    // Play can be pressed while parts are still flying in: finish the build
    // at once and put the tray away, so the game gets the whole vehicle.
    e.player.snap(build.steps.length)
    e.assembly.sync(e.player, { hints: false, mat: false })
    const g = game.create()
    g.start({ viewer: e.viewer, assembly: e.assembly, build, lang, hud, exit: () => setPlaying(false) })
    running.current = g
    ;(window as unknown as { __toyGuide?: Record<string, unknown> }).__toyGuide!.game = g
    return () => {
      g.stop()
      running.current = null
      playingRef.current = false
      delete (window as unknown as { __toyGuide?: Record<string, unknown> }).__toyGuide?.game
      // Back to the turntable, from wherever the game left the camera.
      e.viewer.frame(e.assembly.buildBounds, { margin: 1.15, turntable: true, instant: true })
      e.viewer.setAutoRotate(!reduced, 1.1)
    }
    // The language reaches a running game below; motion changes apply to the next one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, ready, game, build])

  useEffect(() => {
    running.current?.setLang(lang)
  }, [lang])

  // Engine lifetime: one viewer per opened build.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let viewer: Viewer
    try {
      viewer = new Viewer(host)
    } catch (err) {
      console.error(err)
      setNoWebgl(true)
      return
    }
    const factory = makeFactory(colorway)
    const assembly = new AssemblyView(factory, product.partTypes)
    assembly.load(build)
    viewer.add(assembly.root)
    viewer.fitShadow(assembly.workBounds)
    // The studio takes the page's own colour (--gt-bg): the store's white.
    viewer.setBackground(getComputedStyle(host).getPropertyValue('--gt-bg').trim() || '#ffffff')
    const player = new BuildPlayer(build.steps.length, { reducedMotion: reduced })
    player.snap(builtSteps(slideRef.current, build.steps.length))
    let wasBusy = false
    const unhook = viewer.addHook((dt) => {
      if (playingRef.current) return false
      const moving = player.update(dt)
      const finished = slideRef.current === FINISHED
      // On the finished build the tray goes away once nothing is left on it.
      assembly.sync(player, { hints: !finished, mat: !finished || moving })
      if (moving !== wasBusy) {
        wasBusy = moving
        setBusy(moving)
      }
      return moving
    })
    engine.current = { viewer, assembly, player, factory }
    prevSlide.current = null
    ;(window as unknown as { __toyGuide?: unknown }).__toyGuide = { viewer, player, assembly, build }
    setReady(true)
    return () => {
      setReady(false)
      unhook()
      engine.current = null
      assembly.dispose()
      factory.dispose()
      viewer.dispose()
    }
    // The engine is rebuilt only when the build changes; colourway and motion are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build.id])

  useEffect(() => {
    const e = engine.current
    if (!e) return
    e.factory.setColorway(colorway)
    e.viewer.invalidate()
  }, [colorway])

  useEffect(() => {
    if (engine.current) engine.current.player.reducedMotion = reduced
  }, [reduced])

  // Slide changes: animate the parts and move the camera.
  useEffect(() => {
    const e = engine.current
    if (!e) return
    const finished = slide === FINISHED
    const first = prevSlide.current === null
    const wasFinished = prevSlide.current === FINISHED
    e.player.setTarget(builtSteps(slide, N))
    if (finished && (first || !wasFinished)) {
      // Turntable close-up of the finished build.
      e.viewer.frame(e.assembly.buildBounds, { margin: 1.15, turntable: true, instant: first || reduced })
      e.viewer.setAutoRotate(!reduced, 1.1)
    } else if (!finished && (first || wasFinished)) {
      e.viewer.setAutoRotate(false)
      e.viewer.frame(e.assembly.workBounds, { instant: first || reduced })
    }
    e.viewer.invalidate()
    prevSlide.current = slide
    onStep(stepOfSlide(slide))
  }, [slide, N, reduced, onStep])

  // Autoplay: wait for the step to finish, pause, go on; after the last step
  // show the finished build and stop.
  useEffect(() => {
    if (!auto || busy) return
    const last = slide === N + 1
    const t = setTimeout(
      () => {
        setSlide(last ? FINISHED : slide + 1)
        if (last) setAuto(false)
      },
      slide <= PARTS ? 900 : 1500,
    )
    return () => clearTimeout(t)
  }, [auto, busy, slide, N])

  const go = useCallback((s: number) => setSlide(Math.max(FINISHED, Math.min(N + 1, s))), [N])
  const replay = useCallback(() => {
    const e = engine.current
    if (!e || slide <= PARTS) return
    e.player.replay()
    e.viewer.invalidate()
  }, [slide])
  const resetView = useCallback(() => {
    const e = engine.current
    if (!e) return
    if (slide === FINISHED) e.viewer.frame(e.assembly.buildBounds, { margin: 1.15, turntable: true })
    else e.viewer.frame(e.assembly.workBounds)
  }, [slide])

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (playingRef.current) return
      if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select')) return
      const cur = slideRef.current
      if (ev.key === 'ArrowRight') go(cur === N + 1 ? FINISHED : cur + 1)
      else if (ev.key === 'ArrowLeft') go(cur === FINISHED ? N + 1 : cur - 1)
      else if (ev.key === 'Home') go(FINISHED)
      else if (ev.key === 'End') go(N + 1)
      else if (ev.key === ' ' && !(ev.target instanceof HTMLButtonElement)) setAuto((a) => !a)
      else if (ev.key === 'r' || ev.key === 'R') replay()
      else return
      ev.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, replay, N])

  const stepParts = useMemo(() => {
    const byStep = new Map<number, Map<string, number>>()
    for (const p of build.parts) {
      const m = byStep.get(p.step) ?? new Map<string, number>()
      m.set(p.type, (m.get(p.type) ?? 0) + 1)
      byStep.set(p.step, m)
    }
    return byStep
  }, [build])

  const allParts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of build.parts) m.set(p.type, (m.get(p.type) ?? 0) + 1)
    return m
  }, [build])

  return (
    <div className={`gt-builder${playing ? ' gt-playing' : ''}${entering ? ' gt-entering' : ''}`}>
      <div className="gt-stage" ref={hostRef} aria-label={tr(lang, 'dragHint')}>
        {noWebgl && <div className="gt-nowebgl">{tr(lang, 'noWebgl')}</div>}
        {/* Everything that steers the build, kept together round it. */}
        <div className="gt-controls">
          {/* Along the bottom, on every slide: autoplay (Start building on the
              build slide) with reset view beside it, the game in the middle, Buy. */}
          <div className="gt-bottom">
            <span className="gt-bottom-start">
              {slide === FINISHED ? (
                <StartButton lang={lang} onStart={() => go(PARTS)} />
              ) : (
                <AutoButton lang={lang} auto={auto} onToggle={() => setAuto((a) => !a)} />
              )}
              <button type="button" className="gt-icon-btn gt-reset" onClick={resetView} title={tr(lang, 'resetView')} aria-label={tr(lang, 'resetView')}>
                <Icon name="centerFocus" size={24} />
              </button>
            </span>
            <GameButton
              lang={lang}
              game={game}
              onPlay={game && !noWebgl ? () => { setAuto(false); setPlaying(true) } : undefined}
              best={game && !playing ? bestScore(game.id) : null}
            />
            {/* Not wired to the store yet: it does nothing for now. */}
            <button type="button" className="gt-btn gt-buy" title={tr(lang, 'buy')}>
              <Icon name="bag" size={20} />
              <span className="gt-btn-label">{tr(lang, 'buy')}</span>
            </button>
          </div>
          <SideNav lang={lang} count={N} slide={slide} onGo={go} />
        </div>
        <div className="gt-game-hud" ref={hudRef} />
      </div>
      <StepCard
        lang={lang}
        build={build}
        product={product}
        slide={slide}
        parts={slide === PARTS ? allParts : slide > PARTS ? stepParts.get(stepOfSlide(slide)!) ?? new Map() : new Map()}
        icons={props.partIcons}
        onReplay={slide > PARTS ? replay : undefined}
      />
      <StepBar lang={lang} count={N} slide={slide} onGo={go} />
    </div>
  )
}
