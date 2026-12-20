// Screenshots of the built guide for visual review, using the installed Chrome
// (playwright-core, no browser download). Run `npm run build` first.
//
//   npm run snapshots [-- <outDir>]        default outDir: snapshots/ (gitignored)
//
// Writes, per authored build, every slide (finished build, parts, each step)
// plus a contact sheet; mid-animation frames (step, long jumps both ways, a
// click during an animation); a phone-sized pass; the demo product page
// going to the guide and back; and the drift game on the swirly-wheel builds
// (desktop and phone: steering, drifting, the end screen, Play again, and the
// guide restored after Esc); and Balance Tower on the Balance Board (desktop
// and phone, and a 21:9 window: dragging, the room in view, catching blocks,
// the end screen, Play again, Esc).
// Console errors, broken navigation and failed game checks fail the run.
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFile } from 'node:fs/promises'
import { chromium, type Page } from 'playwright-core'
import { DREAMER_BUILDS } from '../src/toys/modu/builds/catalog'
import { AUTHORED } from '../src/toys/modu/dreamer'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const out = resolve(process.argv[2] ?? join(root, 'snapshots'))
mkdirSync(out, { recursive: true })
if (!existsSync(join(dist, 'modu-dreamer.html'))) throw new Error('Run `npm run build` first.')

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const path = join(dist, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname))
  if (!path.startsWith(dist) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' })
  createReadStream(path).pipe(res)
})
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
const port = (server.address() as { port: number }).port
const base = `http://127.0.0.1:${port}`

const store = `${base}/index.html`
/** The guide as the demo product page links to it, so the catalog shows its back button. */
const fromStore = `return=${encodeURIComponent(store)}`

const errors: string[] = []
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

function watch(page: Page, label: string) {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label}: ${m.text()}`)
  })
}

/** Wait until parts and camera are still. */
async function idle(page: Page) {
  await page.waitForFunction(() => {
    const g = (window as unknown as { __toyGuide?: { player: { animating: boolean }; viewer: { tween: unknown } } }).__toyGuide
    return !!g && !g.player.animating && !g.viewer.tween
  })
  // Two frames so the last pose is on screen.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

const shot = (page: Page, name: string) => page.screenshot({ path: join(out, `${name}.png`) })

async function sheet(name: string, files: string[], cols = 4) {
  const imgs = await Promise.all(files.map((f) => loadImage(join(out, `${f}.png`))))
  const w = 400
  const h = Math.round((imgs[0].height / imgs[0].width) * w)
  const rows = Math.ceil(imgs.length / cols)
  const canvas = createCanvas(cols * w, rows * (h + 22))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = 'bold 15px sans-serif'
  imgs.forEach((img, i) => {
    const x = (i % cols) * w
    const y = Math.floor(i / cols) * (h + 22)
    ctx.fillStyle = '#222'
    ctx.fillText(files[i], x + 6, y + 16)
    ctx.drawImage(img, x, y + 22, w, h)
  })
  await writeFile(join(out, `${name}.png`), canvas.toBuffer('image/png'))
}

const authored = DREAMER_BUILDS.filter((b) => AUTHORED[b.id])

// ── 1. Every slide of every build (reduced motion: slides snap) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  watch(page, 'desktop')
  await page.goto(`${base}/modu-dreamer.html?lang=en&${fromStore}`)
  await page.waitForSelector('[data-build]')
  // Thumbnails render one per frame; give them a moment.
  await page
    .waitForFunction(() => document.querySelectorAll('[data-build]:not(.is-soon) .gt-thumb.has-photo').length === document.querySelectorAll('.gt-thumb-mini').length, null, { timeout: 30000 })
    .catch(() => undefined)
  await shot(page, 'catalog')
  // Each ready card: See build on the left; the game, where there is one, on
  // the right of the same row. Its button opens the build straight into the game.
  const cards = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-build]:not(.is-soon)')).map((c) => {
      const see = c.querySelector('.gt-card-see')?.getBoundingClientRect()
      const game = c.querySelector('.gt-card-game')?.getBoundingClientRect()
      return { id: c.getAttribute('data-build'), see: !!see, row: !game || (!!see && Math.abs(see.top - game.top) < 2 && see.right <= game.left), mini: !!c.querySelector('.gt-thumb-mini') || !c.querySelector('.gt-thumb.has-photo') }
    }),
  )
  const badCards = cards.filter((c) => !c.see || !c.row || !c.mini)
  if (badCards.length) errors.push(`catalog: cards without See build, the game beside it or the small render: ${JSON.stringify(badCards)}`)
  // Straight into the game: the build page never shows first.
  await page.evaluate(
    "window.__seen = []; new MutationObserver(() => { const b = document.querySelector('.gt-builder'); if (b) window.__seen.push(b.classList.contains('gt-playing')) }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })",
  )
  await page.click('[data-build="scooter-board"] .gt-card-game')
  await page.waitForSelector('.dg-intro', { timeout: 15000 }).catch(() => errors.push('catalog: the card\'s game button did not open the game'))
  if (await page.evaluate('window.__seen.includes(false)')) errors.push('catalog: the build page showed before the game')
  // On the start card the cross is above the shade and leaves without asking.
  await page.click('.dg-exit')
  await page.waitForSelector('.gt-card-finished', { timeout: 5000 }).catch(() => errors.push('catalog: the cross on the start card did not leave the game'))
  await page.waitForSelector('.gt-btn-play')

  for (const meta of authored) {
    const steps = AUTHORED[meta.id]().steps.length
    await page.goto(`${base}/modu-dreamer.html?lang=en&build=${meta.id}`)
    await idle(page)
    const names: string[] = []
    for (let slide = 0; slide <= steps + 1; slide++) {
      if (slide > 0) {
        await page.click(`[data-pill="${slide}"]`)
        await idle(page)
      }
      const name = `${meta.id}-${String(slide).padStart(2, '0')}`
      await shot(page, name)
      names.push(name)
    }
    await sheet(`sheet-${meta.id}`, names)
  }
  await ctx.close()
}

// ── 2. Motion: mid-step, long jumps, interrupting ───────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await ctx.newPage()
  watch(page, 'motion')
  const at = async (name: string, ms: number) => {
    await page.waitForTimeout(ms)
    await shot(page, name)
  }
  await page.goto(`${base}/modu-dreamer.html?lang=en&build=straight-ride`)
  await idle(page)
  // Finished → parts: the build comes apart onto the tray.
  await page.click('[data-pill="1"]')
  await at('motion-1-apart-mid', 1200)
  await idle(page)
  // One step forward, mid-flight and mid-insertion.
  await page.click('[data-pill="2"]')
  await at('motion-2-step1-flight', 350)
  await at('motion-3-step1-insert', 450)
  await idle(page)
  // Jump to the last step, then back while it is still running.
  await page.click('[data-pill="11"]')
  await at('motion-4-jump-forward', 1300)
  await page.click('[data-pill="3"]')
  await at('motion-5-interrupt-back', 900)
  await idle(page)
  await shot(page, 'motion-6-settled-step2')
  await sheet('sheet-motion', ['motion-1-apart-mid', 'motion-2-step1-flight', 'motion-3-step1-insert', 'motion-4-jump-forward', 'motion-5-interrupt-back', 'motion-6-settled-step2'], 3)
  await ctx.close()
}

// ── 3. Phone ─────────────────────────────────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce', isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  watch(page, 'phone')
  await page.goto(`${base}/modu-dreamer.html?lang=tr&${fromStore}`)
  await page.waitForSelector('[data-build]')
  await page.waitForTimeout(1500)
  await shot(page, 'phone-1-catalog')
  await page.goto(`${base}/modu-dreamer.html?lang=tr&build=rocker`)
  await idle(page)
  await shot(page, 'phone-2-finished')
  await page.click('[data-pill="1"]')
  await idle(page)
  await shot(page, 'phone-3-parts')
  await page.click('[data-pill="4"]')
  await idle(page)
  await shot(page, 'phone-4-step3')
  await sheet('sheet-phone', ['phone-1-catalog', 'phone-2-finished', 'phone-3-parts', 'phone-4-step3'], 4)
  await ctx.close()
}

// ── 3b. Phone on its side: the card in a column on the right ────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, reducedMotion: 'reduce', isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  watch(page, 'landscape')
  await page.goto(`${base}/modu-dreamer.html?lang=en&build=long-ride&step=3`)
  await idle(page)
  const box = await page.evaluate(() => {
    // No named helpers in here (tsx would wrap them in __name).
    const [stage, card, bar] = ['.gt-stage', '.gt-card', '.gt-stepbar'].map((q) => document.querySelector(q)!.getBoundingClientRect())
    return { stageH: stage.height, cardLeft: card.left, stageRight: stage.right, barRight: bar.right }
  })
  if (!(box.stageH > 200 && box.cardLeft >= box.stageRight - 1 && box.barRight <= box.cardLeft + 1)) errors.push(`landscape: the card is not in a column beside the view: ${JSON.stringify(box)}`)
  await shot(page, 'landscape-step3')
  await ctx.close()
}

// ── 4. Store page → guide page → back ───────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  watch(page, 'store')
  const check = (ok: boolean, what: string) => ok || errors.push(`store: ${what} (at ${page.url()})`)
  const query = () => new URL(page.url()).searchParams

  await page.goto(store)
  // The link has to carry the colourway, and the product page has to show it
  // again when the shopper comes back. With a colour picker on the page, pick
  // another one first; without (the owner took it off for now), the page's own.
  const picker = (await page.locator('#colorways input').count()) > 0
  let colorway = new URL(page.url()).searchParams.get('colorway')
  if (picker) {
    colorway = await page.locator('#colorways input').nth(1).getAttribute('value')
    await page.locator('#colorways label').nth(1).click()
  }
  const productPage = page.url()
  check(query().get('colorway') === colorway, 'the demo page did not put the colourway in its URL')
  await shot(page, 'store-1-page')

  // The link opens the guide as a page of its own, in the same tab.
  const entries = await page.evaluate(() => history.length)
  await page.click('#open-guide')
  await page.waitForSelector('[data-build]')
  check(new URL(page.url()).pathname === '/modu-dreamer.html', 'the link did not lead to the guide')
  check(query().get('return') === productPage && query().get('lang') === 'tr' && query().get('colorway') === colorway, 'the guide did not get return, lang and colourway')
  await page.waitForTimeout(800)
  await shot(page, 'store-2-guide')

  // Its back button returns to the product page, through the history.
  await page.click('.gt-leave')
  await page.waitForURL(productPage)
  await page.waitForSelector('#open-guide')
  check((await page.evaluate(() => history.length)) === entries + 1, 'the back button added a history entry instead of going back')
  if (picker) check((await page.locator('#colorways input:checked').getAttribute('value')) === colorway, 'the product page lost the colourway picked')
  else check(query().get('colorway') === colorway, 'the product page lost its colourway')
  await shot(page, 'store-3-back')

  // Into a build: the browser's Back walks build → catalog → product page.
  await page.click('#open-guide')
  await page.waitForSelector('[data-build]')
  check(query().get('colorway') === colorway, 'the guide opened in another colourway the second time')
  await page.click('[data-build="rocker"]')
  await idle(page)
  check(query().get('build') === 'rocker', 'opening a build did not show it in the URL')
  await shot(page, 'store-4-build')
  await page.goBack()
  await page.waitForSelector('.gt-catalog')
  check(!query().has('build'), 'Back from a build did not return to the catalog')
  await page.goForward()
  await page.waitForSelector('.gt-stepbar')
  check(query().get('build') === 'rocker', 'Forward did not return to the build')
  // The in-app back button goes back through the same entry.
  await page.click('.gt-back')
  await page.waitForSelector('.gt-catalog')
  await page.goBack()
  await page.waitForURL(productPage)
  await sheet('sheet-store', ['store-1-page', 'store-2-guide', 'store-3-back', 'store-4-build'], 4)

  // In a new tab (no history to go back through) the back button is a plain
  // link to the return URL, and a return URL on another site is ignored.
  const tab = await ctx.newPage()
  watch(tab, 'store-tab')
  await tab.goto(`${base}/modu-dreamer.html?lang=tr&${fromStore}`)
  await tab.click('.gt-leave')
  await tab.waitForURL((u) => u.pathname === '/index.html')
  await tab.goto(`${base}/modu-dreamer.html?lang=tr&return=${encodeURIComponent('https://example.com/')}`)
  await tab.waitForSelector('[data-build]')
  check((await tab.locator('.gt-leave').count()) === 0, 'a return URL on another site got a back button')
  await ctx.close()
}

// ── 5. The drift game on the swirly-wheel builds ────────────────────────────
// Seeded Math.random, so the rooms are the same every run. The pilot steers
// with on/off keys towards a point ahead on the track, like a player would.
const SEEDED_RANDOM = `(() => {
  let a = 20261219;
  Math.random = function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})()`
const PILOT = `(() => {
  const w = window;
  function tick() {
    const mg = w.__toyGuide && w.__toyGuide.game;
    if (!mg) return;
    // Aim a little way ahead along the car's own lane (g.s follows it through the crossing).
    const g = mg.game, P = g.track.points, C = g.track.cum, n = P.length, L = g.track.length;
    const ahead = (g.s + 150) % L;
    let bi = 0;
    while (bi + 1 < n && C[bi + 1] <= ahead) bi++;
    const T = P[bi];
    const want = Math.atan2(T[1] - g.car.y, T[0] - g.car.x);
    const dir = Math.hypot(g.car.vx, g.car.vy) > 30 ? Math.atan2(g.car.vy, g.car.vx) : g.car.heading;
    const e = Math.atan2(Math.sin(want - dir), Math.cos(want - dir));
    mg.keys.left = e > 0.12;
    mg.keys.right = e < -0.12;
    requestAnimationFrame(tick);
  }
  tick();
})()`
for (const [id, lang, viewport] of [
  ['scooter-board', 'en', { width: 1280, height: 800 }],
  ['long-ride', 'tr', { width: 390, height: 844 }],
  ['wheely-cart', 'en', { width: 1280, height: 800 }],
  ['swirly-ride', 'tr', { width: 390, height: 844 }],
] as const) {
  const phone = viewport.width < 600
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })
  const page = await ctx.newPage()
  watch(page, `game ${id}`)
  const check = (ok: boolean, what: string) => ok || errors.push(`game ${id}: ${what}`)
  const state = () =>
    page.evaluate(() => {
      const t = (window as unknown as { __toyGuide: any }).__toyGuide
      const g = t.game?.game
      return {
        playing: !!t.game,
        heading: g?.car.heading as number,
        timeLeft: g?.timeLeft as number,
        multiplier: g?.score.multiplier as number,
        score: g?.score.banked as number,
        pending: g?.score.pending as number,
        seed: g?.track.seed as number,
        fov: t.viewer.camera.fov as number,
        root: t.assembly.root.position.toArray() as number[],
        floor: t.viewer.scene.getObjectByName('floor').visible as boolean,
        fog: !!t.viewer.scene.fog,
        hud: document.querySelector('.gt-game-hud')!.childElementCount,
        speed: g ? Math.hypot(g.car.vx, g.car.vy) : 0,
        rider: !!t.assembly.root.getObjectByName('drift-rider'),
        arrows: t.viewer.scene.children.reduce((n: number, o: any) => n + (o.name === 'drift-room' ? o.children.filter((c: any) => c.name === 'drift-arrow').length : 0), 0),
        mat: t.assembly.root.getObjectByName('tray-mat')?.visible ?? false,
        built: Array.from({ length: t.build.steps.length }, (_, i) => t.player.stepProgress(i + 1)).every((p: number) => p === 1),
      }
    })
  await page.addInitScript(SEEDED_RANDOM)
  await page.goto(`${base}/modu-dreamer.html?lang=${lang}&build=${id}`)
  await idle(page)
  const name = (n: string) => `game-${id}-${n}`
  await shot(page, name('1-result'))
  // The Play button's label stands out from its button.
  const play = await page.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.gt-btn-play')!)
    return [c.backgroundColor, c.color]
  })
  check(play[0] !== play[1], `the Play button's text is the colour of the button: ${play.join(' on ')}`)

  // Play pressed while the parts are still flying back in from the tray:
  // the game gets the whole build, and no tray.
  await page.click('[data-pill="1"]')
  await page.waitForTimeout(400)
  await page.click('[data-pill="0"]')
  await page.waitForTimeout(150)
  await page.click('.gt-btn-play')
  const early = await state()
  check(early.built && !early.mat, `Play during the build animation left it unfinished: ${JSON.stringify(early)}`)
  check(early.rider && early.arrows > 0, 'no rider on the build or no arrow papers on the floor')
  await page.waitForSelector('.dg-intro')
  await page.waitForTimeout(300)
  await shot(page, name('2-intro'))
  // The language switch reaches the game's words, the open card included.
  const said = () => page.evaluate(() => [document.querySelector('.dg-intro .dg-cta')?.textContent, document.querySelector('.dg-score .dg-label')?.textContent].join('|'))
  const words = await said()
  await page.click('.gt-lang')
  await page.waitForTimeout(150)
  check((await said()) !== words, `the game's words did not change with the language: ${words}`)
  await page.click('.gt-lang')
  await page.waitForTimeout(150)
  check((await said()) === words, 'switching the language back did not bring the game\'s words back')
  await page.click('.dg-intro .dg-cta')
  await page.waitForTimeout(3300)
  // ◀ reset ▶ together at the bottom centre.
  const row = await page.evaluate(() => {
    // No named helpers in here (tsx would wrap them in __name).
    const [l, r, m] = ['.dg-left', '.dg-right', '.dg-reset'].map((q) => document.querySelector(q)!.getBoundingClientRect())
    return { l: l.left, lr: l.right, m: m.left, mr: m.right, r: r.left, rr: r.right, mid: (l.left + r.right) / 2, w: innerWidth }
  })
  check(row.lr <= row.m && row.mr <= row.r && Math.abs(row.mid - row.w / 2) < 4, `the arcade buttons are not ◀ reset ▶ at the bottom centre: ${JSON.stringify(row)}`)
  // Holding the on-screen left button turns the car left.
  const before = await state()
  const left = page.locator('.dg-left')
  await left.dispatchEvent('pointerdown', { pointerId: 1 })
  await page.waitForTimeout(400)
  await left.dispatchEvent('pointerup', { pointerId: 1 })
  check((await state()).heading > before.heading + 0.2, 'the left button did not steer left')
  // Arrow keys steer the car and leave the guide's slides alone.
  const url = page.url()
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(250)
  await page.keyboard.up('ArrowRight')
  check(page.url() === url && (await page.locator('.gt-stepbar').isHidden()), 'an arrow key reached the guide during the game')

  await page.evaluate(PILOT)
  await page.waitForFunction(() => (window as any).__toyGuide.game.game.score.multiplier >= 2, null, { timeout: 15000 }).catch(() => check(false, 'no drift with a multiplier in 15 s'))
  await shot(page, name('3-drift'))
  await page.waitForTimeout(5000)
  await shot(page, name('4-later'))
  const mid = await state()
  // Points banked, or a long drift still running with points on it.
  check(mid.score > 0 || mid.pending > 0, 'no points after ~10 s of driving')

  // The reset button puts the car back in its lane, standing still.
  await page.click('.dg-reset')
  const reset = await state()
  check(reset.speed < 80 && (await page.locator('.dg-toast-reset').count()) > 0, 'the reset button did not put the car back')
  await page.waitForTimeout(1500)

  // The close button asks first, and the round waits while it asks.
  await page.click('.dg-exit')
  await page.waitForSelector('.dg-confirm')
  const asked = await state()
  await page.waitForTimeout(600)
  check((await state()).timeLeft === asked.timeLeft, 'the round kept running behind the leave question')
  await shot(page, name('4b-confirm'))
  await page.click('.dg-confirm .dg-cta')
  await page.waitForTimeout(600)
  check((await page.locator('.dg-confirm').count()) === 0 && (await state()).playing && (await state()).timeLeft < asked.timeLeft, 'Keep playing did not resume the round')

  // Skip to the end of the minute.
  await page.evaluate(() => ((window as any).__toyGuide.game.game.timeLeft = 1))
  await page.waitForSelector('.dg-end', { timeout: 10000 })
  await page.waitForTimeout(400)
  await shot(page, name('5-end'))
  const end = await state()
  check(end.timeLeft === 0 && end.score >= mid.score, 'the round did not end with its points')

  // Play again: a new room and a fresh minute.
  await page.click('.dg-end .dg-cta')
  await page.waitForSelector('.dg-count:not([hidden])')
  const again = await state()
  check(again.seed !== end.seed && again.timeLeft === 60 && again.score === 0, 'Play again did not start a new round in a new room')

  // Esc ends the game and puts the guide back as it was.
  await page.keyboard.press('Escape')
  await page.waitForSelector('.gt-card-finished')
  await page.waitForTimeout(300)
  const after = await state()
  check(!after.playing && !after.rider && after.fov === 32 && after.root.every((v) => v === 0) && after.floor && after.fog && after.hud === 0, `the guide was not restored: ${JSON.stringify(after)}`)
  check(new URL(page.url()).searchParams.get('build') === id, 'Esc left the build instead of the game')
  await shot(page, name('6-back'))
  // The best score is kept (engine/scores.ts) and shown on the game button.
  if (end.score > 0) check((await page.locator('.gt-btn-play .gt-best').count()) === 1, 'no best score on the game button after a round')
  // Previous from the build slide goes to the last step.
  const steps = await page.locator('.gt-pill').count()
  await page.click('.gt-side-prev')
  await page.waitForTimeout(200)
  check((await page.getAttribute(`[data-pill="${steps - 1}"]`, 'aria-current')) === 'step', 'previous on the build slide did not go to the last step')
  await sheet(`sheet-game-${id}`, ['1-result', '2-intro', '3-drift', '4-later', '5-end', '6-back'].map(name), 3)
  await ctx.close()
}
// ── 6. Balance Tower on the Balance Board ───────────────────────────────────
// The pilot drags the board under the lowest falling piece, aiming its middle.
const CATCHER = `(() => {
  const w = window;
  function tick() {
    const mg = w.__toyGuide && w.__toyGuide.game;
    if (!mg) return;
    const g = mg.game;
    let f = null;
    for (const p of (g ? g.pieces : [])) if (p.state === 'falling' && (!f || p.pose.y < f.pose.y)) f = p;
    if (g) g.dragTo = f ? f.pose.x : null;
    requestAnimationFrame(tick);
  }
  tick();
})()`
for (const [lang, viewport] of [
  ['en', { width: 1280, height: 800 }],
  ['en', { width: 1890, height: 810 }],
  ['tr', { width: 390, height: 844 }],
] as const) {
  const id = 'balance-board'
  const phone = viewport.width < 600
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })
  const page = await ctx.newPage()
  const shape = phone ? 'phone' : viewport.width / viewport.height > 2 ? 'ultrawide' : 'desktop'
  const label = `${id} ${shape}`
  watch(page, `game ${label}`)
  const check = (ok: boolean, what: string) => ok || errors.push(`game ${label}: ${what}`)
  const state = () =>
    page.evaluate(() => {
      const t = (window as unknown as { __toyGuide: any }).__toyGuide
      const g = t.game?.game
      return {
        playing: !!t.game,
        boardX: g?.boardX as number,
        timeLeft: g?.timeLeft as number,
        score: g?.score as number,
        caught: g?.fusedCount as number,
        falling: !!g?.pieces.some((p: any) => p.state === 'falling'),
        columns: t.viewer.scene.getObjectByName('balance-world')?.children.filter((o: any) => o.name === 'balance-column').length as number,
        fov: t.viewer.camera.fov as number,
        root: [...t.assembly.root.position.toArray(), ...t.assembly.root.quaternion.toArray()] as number[],
        world: !!t.viewer.scene.getObjectByName('balance-world'),
        floor: t.viewer.scene.getObjectByName('floor').visible as boolean,
        hud: document.querySelector('.gt-game-hud')!.childElementCount,
      }
    })
  await page.addInitScript(SEEDED_RANDOM)
  await page.goto(`${base}/modu-dreamer.html?lang=${lang}&build=${id}`)
  await idle(page)
  const name = (n: string) => `game-${id}-${shape}-${n}`
  await shot(page, name('1-result'))
  await page.click('.gt-btn-play')
  await page.waitForSelector('.dg-intro')
  await page.waitForTimeout(300)
  await shot(page, name('2-intro'))
  await page.click('.dg-intro .dg-cta')
  await page.waitForTimeout(3300)
  // No steering buttons: grabbing the view and dragging left slides the board left.
  check((await page.locator('.dg-steer-btn').count()) === 0, 'the balance game shows steering buttons')
  const before = await state()
  const box = (await page.locator('.gt-stage canvas').boundingBox())!
  const [gx, gy] = [box.x + box.width / 2, box.y + box.height * 0.7]
  await page.mouse.move(gx, gy)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(gx - (box.width * 0.25 * i) / 8, gy)
  await page.waitForTimeout(500)
  await page.mouse.up()
  check((await state()).boardX < before.boardX - 15, 'dragging the view did not slide the board')
  // The same room on every screen: the whole of it stays in view.
  const fits = await page.evaluate(() => {
    const t = (window as any).__toyGuide
    const cam = t.viewer.camera
    const mat = t.viewer.scene.getObjectByName('balance-mat')
    const v = mat.position.clone()
    const half = mat.geometry.parameters.width / 2
    return [-half, half].every((x: number) => {
      const p = v.clone().set(x, 0, 0).project(cam)
      return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
    }) && (() => { const p = v.clone().set(0, 190, 0).project(cam); return Math.abs(p.y) <= 1 })()
  })
  check(fits, 'the room or the falling blocks are out of view')
  await page.evaluate(CATCHER)
  await page.waitForFunction(() => (window as any).__toyGuide.game.game.fusedCount >= 3, null, { timeout: 30000 }).catch(() => check(false, 'fewer than 3 pieces joined the build in 30 s'))
  await page
    .waitForFunction(() => (window as any).__toyGuide.game.game.pieces.some((p: any) => p.state === 'falling' && p.pose.y < 120), null, { timeout: 8000 })
    .catch(() => {})
  await shot(page, name('3-stack'))
  const mid = await state()
  check(mid.score > 0, 'no points for the pieces that joined the build')
  check(!mid.falling || mid.columns > 0, 'a falling piece has no drop column')
  // The close button asks first, and the round waits while it asks.
  await page.click('.dg-exit')
  await page.waitForSelector('.dg-confirm')
  const asked = await state()
  await page.waitForTimeout(600)
  check((await state()).timeLeft === asked.timeLeft, 'the round kept running behind the leave question')
  await page.click('.dg-confirm .dg-cta')
  await page.waitForTimeout(600)
  check((await page.locator('.dg-confirm').count()) === 0 && (await state()).timeLeft < asked.timeLeft, 'Keep playing did not resume the round')

  await page.evaluate(() => ((window as any).__toyGuide.game.game.timeLeft = 1))
  await page.waitForSelector('.dg-end', { timeout: 10000 })
  await page.waitForTimeout(400)
  await shot(page, name('4-end'))
  await page.click('.dg-end .dg-cta')
  await page.waitForSelector('.dg-count:not([hidden])')
  const again = await state()
  check(again.timeLeft === 60 && again.score === 0 && again.caught === 0, 'Play again did not start a fresh round')

  await page.keyboard.press('Escape')
  await page.waitForSelector('.gt-card-finished')
  await page.waitForTimeout(300)
  const after = await state()
  const home = [0, 0, 0, 0, 0, 0, 1]
  check(!after.playing && !after.world && after.fov === 32 && after.root.every((v, i) => Math.abs(v - home[i]) < 1e-9) && after.floor && after.hud === 0, `the guide was not restored: ${JSON.stringify(after)}`)
  await shot(page, name('5-back'))
  await sheet(`sheet-game-${id}-${shape}`, ['1-result', '2-intro', '3-stack', '4-end', '5-back'].map(name), 3)
  await ctx.close()
}
{
  // A build without a game keeps the disabled "Soon" button.
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  watch(page, 'no game')
  await page.goto(`${base}/modu-dreamer.html?lang=en&build=rocker`)
  await idle(page)
  if ((await page.locator('.gt-btn-play').count()) !== 0 || !(await page.locator('.gt-btn-game[disabled]').isVisible())) errors.push('rocker: expected the disabled "Soon" game button')
  const soon = await page.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.gt-btn-game')!)
    return [c.backgroundColor, c.color]
  })
  if (soon[0] === soon[1]) errors.push(`rocker: the "Soon" button's text is the colour of the button: ${soon.join(' on ')}`)
  await page.close()
}

await browser.close()
server.close()
console.log(`Snapshots in ${out}`)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
}
