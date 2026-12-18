// Screenshots of the built guide for visual review, using the installed Chrome
// (playwright-core, no browser download). Run `npm run build` first.
//
//   npm run snapshots [-- <outDir>]        default outDir: snapshots/ (gitignored)
//
// Writes, per authored build, every slide (finished build, parts, each step)
// plus a contact sheet; mid-animation frames (step, long jumps both ways, a
// click during an animation); a phone-sized pass; and the demo product page
// opening and closing the guide. Console errors fail the run.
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
  await page.goto(`${base}/modu-dreamer.html?lang=en`)
  await page.waitForSelector('[data-build]')
  // Thumbnails render one per frame; give them a moment.
  await page.waitForFunction(() => document.querySelectorAll('.gt-thumb img').length >= 10, null, { timeout: 20000 }).catch(() => undefined)
  await shot(page, 'catalog')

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
  await page.goto(`${base}/modu-dreamer.html?lang=tr`)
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

// ── 4. Store page: open, close (Esc), reopen, close (button) ────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await ctx.newPage()
  watch(page, 'store')
  await page.goto(`${base}/index.html`)
  await shot(page, 'store-1-page')
  await page.click('#open-guide')
  const frame = page.frameLocator('iframe')
  await frame.locator('[data-build]').first().waitFor()
  await page.waitForTimeout(800)
  await shot(page, 'store-2-open')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  if ((await page.locator('iframe').count()) !== 0) errors.push('store: Esc did not close the guide')
  await page.click('#open-guide')
  await frame.locator('.gt-close').click()
  await page.waitForTimeout(400)
  if ((await page.locator('iframe').count()) !== 0) errors.push('store: close button did not close the guide')
  await shot(page, 'store-3-closed')
  await ctx.close()
}

await browser.close()
server.close()
console.log(`Snapshots in ${out}`)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
}
