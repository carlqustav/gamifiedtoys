import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { isAuthored, type Build, type Colorway, type Lang, type Product } from '../engine/kit'
import { renderLater, ThumbnailRenderer } from '../engine/thumbnails'
import type { VisualFactory } from '../engine/visuals'
import { BuilderView } from './BuilderView'
import { Catalog, type CatalogTab } from './Catalog'
import { tr } from './i18n'
import { parseStep, type WayBack } from './navigation'

export interface AppInit {
  lang: Lang
  colorway: string
  build?: string
  /** Action step to open on (0 = parts); null or absent opens the finished build. */
  step?: number | null
}

interface Props {
  product: Product
  init: AppInit
  makeFactory: (c: Colorway) => VisualFactory
  /** How the back button returns to the store's product page; null leaves the button out. */
  wayBack: WayBack | null
}

function writeUrl(state: { lang: Lang; colorway: string; build?: string; step: number | null }) {
  const url = new URL(location.href)
  const p = url.searchParams
  p.set('lang', state.lang)
  p.set('colorway', state.colorway)
  if (state.build) p.set('build', state.build)
  else p.delete('build')
  if (state.build && state.step !== null) p.set('step', String(state.step))
  else p.delete('step')
  history.replaceState(history.state, '', url)
}

/** Opening a build from the catalog adds this history entry, so the browser's Back returns to the catalog. */
const BUILD_ENTRY = { toyGuide: 'build' }
const onBuildEntry = () => (history.state as { toyGuide?: string } | null)?.toyGuide === BUILD_ENTRY.toyGuide

const authoredId = (product: Product, id: string | null | undefined): string | null => {
  const b = product.builds.find((x) => x.id === id)
  return b && isAuthored(b) ? b.id : null
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Back to the product page: a link to it, which plain clicks follow back through the history when that leads there. */
function LeaveButton({ lang, way }: { lang: Lang; way: WayBack }) {
  const content = (
    <>
      <BackIcon />
      <span>{tr(lang, 'leave')}</span>
    </>
  )
  if (!way.href) {
    return (
      <button type="button" className="gt-back gt-leave" onClick={() => history.back()}>
        {content}
      </button>
    )
  }
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!way.viaHistory || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    history.back()
  }
  return (
    <a className="gt-back gt-leave" href={way.href} onClick={onClick}>
      {content}
    </a>
  )
}

export function App({ product, init, makeFactory, wayBack }: Props) {
  const [lang, setLang] = useState<Lang>(init.lang)
  const [colorwayId, setColorwayId] = useState(init.colorway)
  const colorway = product.colorways.find((c) => c.id === colorwayId) ?? product.colorways[0]
  const [buildId, setBuildId] = useState<string | null>(() => authoredId(product, init.build))
  const [initialStep, setInitialStep] = useState<number | null>(init.step ?? null)
  const [step, setStep] = useState<number | null>(init.step ?? null)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [icons, setIcons] = useState<Record<string, string>>({})

  // The catalog's thumbnails wait while a build (or its game) is open: their
  // renders would compete with it, and the catalog isn't on screen anyway.
  const buildOpen = useRef(buildId !== null)
  buildOpen.current = buildId !== null
  const build = useMemo(
    () => (buildId ? (product.builds.find((b) => b.id === buildId && isAuthored(b)) as Build | undefined) : undefined),
    [product, buildId],
  )

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `${build ? build.name[lang] + ' · ' : ''}${product.name[lang]} · ${tr(lang, 'guideTitle')}`
  }, [lang, build, product])

  useEffect(() => {
    writeUrl({ lang, colorway: colorway.id, build: build?.id, step: build ? step : null })
  }, [lang, colorway.id, build, step])

  // Browser Back and Forward between the catalog and a build. The language
  // and colourway stay as they are; the effect above puts them back in the URL.
  useEffect(() => {
    const onPop = () => {
      const p = new URLSearchParams(location.search)
      const s = parseStep(p.get('step'))
      setInitialStep(s)
      setStep(s)
      setBuildId(authoredId(product, p.get('build')))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [product])

  // Catalog thumbnails and part icons, re-rendered per colourway.
  useEffect(() => {
    let cancelled = false
    let shots: ThumbnailRenderer | null = null
    let iconShots: ThumbnailRenderer | null = null
    const factory = makeFactory(colorway)
    const run = async () => {
      try {
        iconShots = new ThumbnailRenderer(96, 96)
        const nextIcons: Record<string, string> = {}
        await renderLater(Object.values(product.partTypes), (t) => {
          if (!cancelled) nextIcons[t.id] = iconShots!.part(t, factory)
        })
        if (cancelled) return
        setIcons(nextIcons)
        shots = new ThumbnailRenderer(360, 270)
        // Every build, photo or not: the render sits small in the photo's corner.
        const authored = product.builds.filter(isAuthored)
        await renderLater(
          authored,
          (b) => {
            if (cancelled) return
            const url = shots!.build(b, product.partTypes, factory)
            setThumbs((prev) => ({ ...prev, [b.id]: url }))
          },
          () => buildOpen.current,
          () => cancelled,
        )
      } catch (err) {
        console.warn('thumbnails unavailable', err)
      } finally {
        iconShots?.dispose()
        shots?.dispose()
        factory.dispose()
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [product, colorway, makeFactory])

  const [playOnOpen, setPlayOnOpen] = useState(false)
  // Kept here, not in the catalog, so coming back from a build or a game returns to the same tab.
  const [tab, setTab] = useState<CatalogTab>('builds')
  const open = useCallback((id: string, play = false) => {
    history.pushState(BUILD_ENTRY, '')
    // Every build opens on its finished build; the steps follow. From a
    // card's game button, its game starts at once.
    setPlayOnOpen(play)
    setInitialStep(null)
    setStep(null)
    setBuildId(id)
  }, [])

  // To the catalog: back through the history when the build was opened from
  // it, so Back and Forward stay in step; in place when the page opened on the build.
  const back = useCallback(() => {
    if (onBuildEntry()) history.back()
    else setBuildId(null)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && build) back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [build, back])

  return (
    <div className="gt-app" style={{ '--gt-block': colorway.block, '--gt-accent': colorway.accent } as CSSProperties}>
      <header className="gt-topbar">
        {build ? (
          <button type="button" className="gt-back" onClick={back}>
            <BackIcon />
            <span>{tr(lang, 'back')}</span>
          </button>
        ) : (
          <>
            {wayBack && <LeaveButton lang={lang} way={wayBack} />}
            <span className="gt-brand">
              <strong>{product.brand}</strong> {product.name[lang].replace(product.brand, '').trim()}
            </span>
          </>
        )}
        {build && <h1 className="gt-title">{build.name[lang]}</h1>}
        <div className="gt-top-actions">
          <div className="gt-swatches" role="radiogroup" aria-label={tr(lang, 'colorway')}>
            {product.colorways.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === colorway.id}
                aria-label={c.name[lang]}
                title={c.name[lang]}
                className={`gt-swatch${c.id === colorway.id ? ' is-on' : ''}`}
                style={{ '--a': c.block, '--b': c.accent } as CSSProperties}
                onClick={() => setColorwayId(c.id)}
              />
            ))}
          </div>
          <button
            type="button"
            className="gt-lang"
            onClick={() => setLang(lang === 'tr' ? 'en' : 'tr')}
            aria-label={tr(lang, 'language')}
            title={tr(lang, 'language')}
          >
            {lang === 'tr' ? 'EN' : 'TR'}
          </button>
        </div>
      </header>
      <main className="gt-main">
        {build ? (
          <BuilderView
            key={build.id}
            product={product}
            build={build}
            lang={lang}
            colorway={colorway}
            initialStep={initialStep}
            partIcons={icons}
            makeFactory={makeFactory}
            onStep={setStep}
            startGame={playOnOpen}
          />
        ) : (
          <Catalog lang={lang} product={product} thumbs={thumbs} tab={tab} onTab={setTab} onOpen={open} />
        )}
      </main>
    </div>
  )
}
