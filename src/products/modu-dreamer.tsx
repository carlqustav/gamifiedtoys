// Entry of dist/modu-dreamer.html: the whole guide for one product in one file.
// URL parameters: lang=tr|en, colorway=bo-dg|db-sb|sg-hy|om-fg (or sku=M-SET-DRE-BO-DG),
// build=<id>, step=<n> (0 = parts; leave out to open on the finished build).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Colorway } from '../engine/kit'
import { colorwayFromSku, findColorway } from '../toys/modu/colorways'
import { makeDreamer } from '../toys/modu/dreamer'
import { ModuMeshFactory } from '../toys/modu/meshes'
import { App } from '../ui/App'
import { loadFonts } from '../ui/fonts'
import { detectLang } from '../ui/i18n'
import '../ui/styles.css'

loadFonts()

const params = new URLSearchParams(location.search)
const product = makeDreamer()
const colorway = findColorway(params.get('colorway') ?? colorwayFromSku(params.get('sku'))).id
const stepParam = params.get('step')
const step = stepParam !== null && /^\d+$/.test(stepParam) ? Number(stepParam) : null
const embedded = window.parent !== window

const makeFactory = (c: Colorway) => new ModuMeshFactory(c)
const close = embedded ? () => window.parent.postMessage({ type: 'toy-guide:close' }, '*') : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      product={product}
      init={{
        lang: detectLang(params.get('lang')),
        colorway,
        build: params.get('build') ?? undefined,
        step,
      }}
      makeFactory={makeFactory}
      onClose={close}
    />
  </StrictMode>,
)
