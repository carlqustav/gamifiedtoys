// Entry of dist/modu-dreamer.html: the whole guide for one product in one file.
// URL parameters: lang=tr|en, colorway=bo-dg|db-sb|sg-hy|om-fg (or sku=M-SET-DRE-BO-DG),
// build=<id>, step=<n> (0 = parts; leave out to open on the finished build),
// return=<product page> (where the back button leads; see ../ui/navigation.ts).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Colorway } from '../engine/kit'
import { colorwayFromSku, findColorway } from '../toys/modu/colorways'
import { makeDreamer } from '../toys/modu/dreamer'
import { DREAMER_GAMES } from '../toys/modu/games'
import { DREAMER_PICTURES } from '../toys/modu/pictures'
import { ModuMeshFactory } from '../toys/modu/meshes'
import { App } from '../ui/App'
import { loadFonts } from '../ui/fonts'
import { detectLang } from '../ui/i18n'
import { parseStep, safeReturnUrl, wayBack } from '../ui/navigation'
import '../ui/styles.css'

loadFonts()

const params = new URLSearchParams(location.search)
const product = { ...makeDreamer(), minigames: DREAMER_GAMES, pictures: DREAMER_PICTURES }
const colorway = findColorway(params.get('colorway') ?? colorwayFromSku(params.get('sku'))).id
// Read before the guide adds history entries of its own.
const back = wayBack({
  here: location.href,
  returnUrl: safeReturnUrl(params.get('return'), location.href),
  referrer: document.referrer,
  historyLength: history.length,
})

const makeFactory = (c: Colorway) => new ModuMeshFactory(c)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      product={product}
      init={{
        lang: detectLang(params.get('lang')),
        colorway,
        build: params.get('build') ?? undefined,
        step: parseStep(params.get('step')),
      }}
      makeFactory={makeFactory}
      wayBack={back}
    />
  </StrictMode>,
)
