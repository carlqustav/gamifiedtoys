// Demo product page: the guide link, wired exactly as a store page would,
// plus a colour picker when the page has one (#colorways; the owner took it
// off the page for now, so the colourway comes from the URL alone).
import { attach } from '../launcher/launcher'
import { DREAMER_COLORWAYS } from '../toys/modu/colorways'

const box = document.getElementById('colorways')
const link = document.getElementById('open-guide')!

const find = (id: string | null) => DREAMER_COLORWAYS.find((x) => x.id === id) ?? DREAMER_COLORWAYS[0]
const initial = find(new URLSearchParams(location.search).get('colorway'))

function choose(id: string) {
  const c = find(id)
  link.dataset.toyGuideColorway = c.id
  // The colourway lives in the page's URL, as each colourway has its own page
  // on the store, so coming back from the guide shows the one picked.
  const url = new URL(location.href)
  url.searchParams.set('colorway', c.id)
  history.replaceState(history.state, '', url)
}

for (const c of box ? DREAMER_COLORWAYS : []) {
  const label = document.createElement('label')
  label.title = c.name.tr
  const input = document.createElement('input')
  input.type = 'radio'
  input.name = 'colorway'
  input.value = c.id
  // The URL says which colourway is on; the browser must not restore an older choice.
  input.autocomplete = 'off'
  input.setAttribute('aria-label', c.name.tr)
  input.checked = c.id === initial.id
  input.addEventListener('change', () => choose(c.id))
  const swatch = document.createElement('span')
  swatch.style.setProperty('--a', c.block)
  swatch.style.setProperty('--b', c.accent)
  label.append(input, swatch)
  box?.append(label)
}

choose(initial.id)
attach()
