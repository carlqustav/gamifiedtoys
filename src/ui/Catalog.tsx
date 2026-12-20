import { useMemo, useState } from 'react'
import { isAuthored, type Build, type BuildMeta, type Category, type Lang, type Product } from '../engine/kit'
import type { MinigameDef } from '../engine/minigame'
import { bestScore } from '../engine/scores'
import { ageLabel, CATEGORY_NAMES, timeLabel, tr } from './i18n'
import { Icon } from './Icon'

/** The catalog's two tabs, under the header: every build, or the builds grouped by their games. */
export type CatalogTab = 'builds' | 'games'

interface Props {
  lang: Lang
  product: Product
  thumbs: Readonly<Record<string, string>>
  tab: CatalogTab
  onTab: (tab: CatalogTab) => void
  /** Open a build; with `play`, straight into its mini game. */
  onOpen: (id: string, play?: boolean) => void
}

const CATEGORIES: readonly Category[] = ['ride', 'balance', 'furniture', 'climb', 'pretend']

const TABS: readonly CatalogTab[] = ['builds', 'games']

export function Catalog({ lang, product, thumbs, tab: asked, onTab, onOpen }: Props) {
  const [filter, setFilter] = useState<Category | null>(null)
  const hasGames = (product.minigames?.length ?? 0) > 0
  const tab = hasGames ? asked : 'builds'

  const games = useMemo(() => new Map((product.minigames ?? []).map((g) => [g.build, g.title[lang]])), [product, lang])
  const builds = useMemo(() => {
    const list = product.builds.filter((b) => !filter || b.categories.includes(filter))
    // Animated builds first, then the rest in booklet order.
    return [...list].sort((a, b) => Number(isAuthored(b)) - Number(isAuthored(a)) || a.page - b.page)
  }, [product, filter])

  return (
    <div className="gt-catalog">
      {hasGames && (
        <div className="gt-tabs" role="tablist" aria-label={tr(lang, 'sections')}>
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`gt-tab-${t}`}
              aria-selected={tab === t}
              aria-controls="gt-tab-panel"
              className={`gt-tab${tab === t ? ' is-on' : ''}`}
              onClick={() => onTab(t)}
            >
              <Icon name={t === 'games' ? 'game' : 'build'} size={20} />
              <span>{tr(lang, t === 'games' ? 'tabGames' : 'tabBuilds')}</span>
            </button>
          ))}
        </div>
      )}
      <div id="gt-tab-panel" role={hasGames ? 'tabpanel' : undefined} aria-labelledby={hasGames ? `gt-tab-${tab}` : undefined}>
        {tab === 'games' ? (
          <GameList lang={lang} product={product} thumbs={thumbs} onOpen={onOpen} />
        ) : (
          <>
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
          </>
        )}
      </div>
    </div>
  )
}

/**
 * The Games tab: each game once, with what it is about and its best score,
 * then the builds it is played on. There a card opens straight into the game.
 */
function GameList({ lang, product, thumbs, onOpen }: Omit<Props, 'tab' | 'onTab'>) {
  const groups = useMemo(() => {
    const byGame = new Map<string, { def: MinigameDef; builds: (Build | BuildMeta)[] }>()
    for (const def of product.minigames ?? []) {
      const build = product.builds.find((b) => b.id === def.build)
      if (!build || !isAuthored(build)) continue
      const group = byGame.get(def.id) ?? { def, builds: [] }
      group.builds.push(build)
      byGame.set(def.id, group)
    }
    return [...byGame.values()]
  }, [product])
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US'

  return (
    <>
      <div className="gt-catalog-intro">
        <h1>{tr(lang, 'gamesTitle')}</h1>
        <p>{tr(lang, 'gamesCount', { n: groups.length })}</p>
      </div>
      <div className="gt-games-rule" aria-hidden="true" />
      {groups.map(({ def, builds }) => {
        const best = bestScore(def.id)
        return (
          <section key={def.id} className="gt-game-group" data-game={def.id} aria-labelledby={`gt-game-${def.id}`}>
            <div className="gt-game-head">
              <h2 id={`gt-game-${def.id}`}>
                <Icon name="game" size={24} />
                <span>{def.title[lang]}</span>
              </h2>
              {def.blurb && <p>{def.blurb[lang]}</p>}
              <p className="gt-game-facts">
                <span>{builds.length === 1 ? tr(lang, 'playsOnOne') : tr(lang, 'playsOn', { n: builds.length })}</span>
                {best > 0 && (
                  <span className="gt-best">
                    <span className="gt-best-k">{tr(lang, 'best')}</span> {best.toLocaleString(locale)}
                  </span>
                )}
              </p>
            </div>
            <ul className="gt-grid">
              {builds.map((b) => (
                <li key={b.id}>
                  <BuildCard lang={lang} build={b} picture={product.pictures?.[b.id]} thumb={thumbs[b.id]} game={tr(lang, 'play')} playFirst onOpen={onOpen} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

interface CardProps {
  lang: Lang
  build: Build | BuildMeta
  /** Its photo; without one, thumb (a 3D render) stands in. */
  picture?: string
  /** Our 3D render of the finished build: a small square in the photo's corner. */
  thumb?: string
  /** The game button's label (the game's name), for a build with one. */
  game?: string
  /** In the Games tab: the whole card opens the game, not the build. */
  playFirst?: boolean
  onOpen: (id: string, play?: boolean) => void
}

/**
 * A build: its photo with our render in the corner, its name and facts, and
 * along the bottom "Inspect" and, for a build with one, its game. The whole
 * card opens the build too.
 */
function BuildCard({ lang, build, picture, thumb, game, playFirst = false, onOpen }: CardProps) {
  const ready = isAuthored(build)
  return (
    <div
      className={`gt-build-card${ready ? '' : ' is-soon'}`}
      onClick={() => ready && onOpen(build.id, playFirst && !!game)}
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
