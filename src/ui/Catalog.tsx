import { useMemo, useState } from 'react'
import { isAuthored, type Build, type BuildMeta, type Category, type Lang, type Product } from '../engine/kit'
import { ageLabel, CATEGORY_NAMES, timeLabel, tr } from './i18n'
import { Icon } from './Icon'

interface Props {
  lang: Lang
  product: Product
  thumbs: Readonly<Record<string, string>>
  /** Open a build; with `play`, straight into its mini game. */
  onOpen: (id: string, play?: boolean) => void
}

const CATEGORIES: readonly Category[] = ['ride', 'balance', 'furniture', 'climb', 'pretend']

export function Catalog({ lang, product, thumbs, onOpen }: Props) {
  const [filter, setFilter] = useState<Category | null>(null)

  const games = useMemo(() => new Map((product.minigames ?? []).map((g) => [g.build, g.title[lang]])), [product, lang])
  const builds = useMemo(() => {
    const list = product.builds.filter((b) => !filter || b.categories.includes(filter))
    // Animated builds first, then the rest in booklet order.
    return [...list].sort((a, b) => Number(isAuthored(b)) - Number(isAuthored(a)) || a.page - b.page)
  }, [product, filter])

  return (
    <div className="gt-catalog">
      <div className="gt-catalog-intro">
        <h1>{tr(lang, 'guideTitle')}</h1>
        <p>{tr(lang, 'possibilities', { n: product.builds.length })}</p>
      </div>
      <div className="gt-filters" role="group" aria-label={tr(lang, 'builds')}>
        <button type="button" className={`gt-filter${filter === null ? ' is-on' : ''}`} aria-pressed={filter === null} onClick={() => setFilter(null)}>
          {tr(lang, 'filterAll')}
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`gt-filter${filter === c ? ' is-on' : ''}`}
            aria-pressed={filter === c}
            onClick={() => setFilter(filter === c ? null : c)}
          >
            {CATEGORY_NAMES[c][lang]}
          </button>
        ))}
      </div>
      <ul className="gt-grid">
        {builds.map((b) => (
          <li key={b.id}>
            <BuildCard lang={lang} build={b} picture={product.pictures?.[b.id]} thumb={thumbs[b.id]} game={games.get(b.id)} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </div>
  )
}

interface CardProps {
  lang: Lang
  build: Build | BuildMeta
  /** Its photo; without one, thumb (a 3D render) stands in. */
  picture?: string
  /** Our 3D render of the finished build: a small square in the photo's corner. */
  thumb?: string
  /** The name of the build's mini game, if it has one. */
  game?: string
  onOpen: (id: string, play?: boolean) => void
}

/**
 * A build: its photo with our render in the corner, its name and facts, and
 * along the bottom "Inspect" and, for a build with one, its game. The whole
 * card opens the build too.
 */
function BuildCard({ lang, build, picture, thumb, game, onOpen }: CardProps) {
  const ready = isAuthored(build)
  return (
    <div
      className={`gt-build-card${ready ? '' : ' is-soon'}`}
      onClick={() => ready && onOpen(build.id)}
      aria-disabled={!ready}
      data-build={build.id}
    >
      <span className={`gt-thumb${picture ? ' has-photo' : ''}`}>
        {picture || thumb ? <img src={picture ?? thumb} alt="" loading="lazy" decoding="async" /> : <span className="gt-thumb-empty" aria-hidden="true" />}
        {picture && thumb && <img className="gt-thumb-mini" src={thumb} alt="" decoding="async" />}
        {!ready && <span className="gt-badge">{tr(lang, 'soon')}</span>}
      </span>
      <span className="gt-build-name">{build.name[lang]}</span>
      <span className="gt-build-meta">
        <span>{ageLabel(lang, build.ages)}</span>
        <span aria-hidden="true">·</span>
        <span>{timeLabel(lang, build.minutes)}</span>
        {ready ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{tr(lang, 'steps', { n: (build as Build).steps.length })}</span>
          </>
        ) : (
          <>
            <span aria-hidden="true">·</span>
            <span>{tr(lang, 'page', { n: build.page })}</span>
          </>
        )}
      </span>
      {ready && (
        <span className="gt-card-actions">
          <button
            type="button"
            className="gt-card-btn gt-card-see"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(build.id)
            }}
          >
            <span>{tr(lang, 'seeBuild')}</span>
          </button>
          {game && (
            <button
              type="button"
              className="gt-card-btn gt-card-game"
              title={tr(lang, 'minigame')}
              onClick={(e) => {
                e.stopPropagation()
                onOpen(build.id, true)
              }}
            >
              <Icon name="game" size={18} />
              <span>{game}</span>
            </button>
          )}
        </span>
      )}
    </div>
  )
}
