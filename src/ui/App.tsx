import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { isAuthored, type Build, type Colorway, type Lang, type Product } from '../engine/kit'
import { renderLater, ThumbnailRenderer } from '../engine/thumbnails'
import type { VisualFactory } from '../engine/visuals'
import { BuilderView } from './BuilderView'
import { Catalog } from './Catalog'
import { tr } from './i18n'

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
  /** Close the guide (null when it cannot be closed, e.g. opened directly). */
  onClose: (() => void) | null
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

export function App({ product, init, makeFactory, onClose }: Props) {
  const [lang, setLang] = useState<Lang>(init.lang)
  const [colorwayId, setColorwayId] = useState(init.colorway)
  const colorway = product.colorways.find((c) => c.id === colorwayId) ?? product.colorways[0]
  const startBuild = product.builds.find((b) => b.id === init.build)
  const [buildId, setBuildId] = useState<string | null>(startBuild && isAuthored(startBuild) ? startBuild.id : null)
  const [initialStep, setInitialStep] = useState<number | null>(init.step ?? null)
  const [step, setStep] = useState<number | null>(init.step ?? null)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [icons, setIcons] = useState<Record<string, string>>({})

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
        const authored = product.builds.filter(isAuthored)
        await renderLater(authored, (b) => {
          if (cancelled) return
          const url = shots!.build(b, product.partTypes, factory)
          setThumbs((prev) => ({ ...prev, [b.id]: url }))
        })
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

  const open = useCallback((id: string) => {
    // Every build opens on its finished result; the steps follow.
    setInitialStep(null)
    setStep(null)
    setBuildId(id)
  }, [])

  const back = useCallback(() => setBuildId(null), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (build) back()
      else onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [build, back, onClose])

  return (
    <div className="gt-app" style={{ '--gt-block': colorway.block, '--gt-accent': colorway.accent } as CSSProperties}>
      <header className="gt-topbar">
        {build ? (
          <button type="button" className="gt-back" onClick={back}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{tr(lang, 'back')}</span>
          </button>
        ) : (
          <span className="gt-brand">
            <strong>{product.brand}</strong> {product.name[lang].replace(product.brand, '').trim()}
          </span>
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
          {onClose && (
            <button type="button" className="gt-icon-btn gt-close" onClick={onClose} aria-label={tr(lang, 'close')} title={tr(lang, 'close')}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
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
          />
        ) : (
          <Catalog lang={lang} product={product} thumbs={thumbs} onOpen={open} />
        )}
      </main>
    </div>
  )
}
