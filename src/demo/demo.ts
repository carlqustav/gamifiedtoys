// Demo product page: colour picker plus the guide button, wired exactly as a store page would.
import { attach } from '../launcher/launcher'
import { DREAMER_COLORWAYS } from '../toys/modu/colorways'

const box = document.getElementById('colorways')!
const button = document.getElementById('open-guide')!

function choose(id: string) {
  const c = DREAMER_COLORWAYS.find((x) => x.id === id) ?? DREAMER_COLORWAYS[0]
  button.dataset.toyGuideColorway = c.id
  document.documentElement.style.setProperty('--block', c.block)
  document.documentElement.style.setProperty('--accent', c.accent)
}

for (const c of DREAMER_COLORWAYS) {
  const label = document.createElement('label')
  label.title = c.name.tr
  const input = document.createElement('input')
  input.type = 'radio'
  input.name = 'colorway'
  input.value = c.id
  input.setAttribute('aria-label', c.name.tr)
  input.checked = c.id === 'bo-dg'
  input.addEventListener('change', () => choose(c.id))
  const swatch = document.createElement('span')
  swatch.style.setProperty('--a', c.block)
  swatch.style.setProperty('--b', c.accent)
  label.append(input, swatch)
  box.append(label)
}

choose('bo-dg')
attach()
