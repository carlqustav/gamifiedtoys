// Cuts each build's official photo out of MODU's booklet for the catalog cards.
//   npm run booklet-pictures -- <booklet.pdf>
// Every build has a spread in the booklet with one photo of it in use on the
// left page. This renders that spread, finds the photo (the one big block on
// the left page that is not the page's flat grey), cuts a square out of its
// bottom (where the build stands), and writes
// src/toys/modu/pictures/<build id>.webp, all the same size.
// It also cuts the photo of the whole set from "What's in the Box?" (booklet
// page 71) for the demo product page: src/demo/dreamer-set.webp.
// The pictures are committed (the store may use MODU's official pictures); the
// booklet itself stays out of the repo.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { makeDreamer } from '../src/toys/modu/dreamer'

const SIZE = 440
const QUALITY = 66
const SCALE = 5
const OUT = 'src/toys/modu/pictures'

const [pdfPath] = process.argv.slice(2)
if (!pdfPath) {
  console.error('usage: npx tsx scripts/booklet-pictures.mts <booklet.pdf>')
  process.exit(1)
}

/** The photo's box on the left page: rows, then columns, where most pixels differ from the page's grey. */
function findPhoto(ctx: SKRSContext2D, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const half = Math.floor(width / 2)
  const { data } = ctx.getImageData(0, 0, half, height)
  const at = (x: number, y: number) => (y * half + x) * 4
  // The page's grey, from its top-left corner.
  const bg = [data[at(4, 4)], data[at(4, 4) + 1], data[at(4, 4) + 2]]
  const off = (x: number, y: number) => {
    const i = at(x, y)
    return Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24
  }
  const longestRun = (n: number, dense: (i: number) => boolean): [number, number] => {
    let best: [number, number] = [0, 0]
    let start = -1
    for (let i = 0; i <= n; i++) {
      if (i < n && dense(i)) {
        if (start < 0) start = i
      } else if (start >= 0) {
        if (i - start > best[1] - best[0]) best = [start, i]
        start = -1
      }
    }
    return best
  }
  // Text lines are sparse; the photo's rows are mostly not grey.
  const [y0, y1] = longestRun(height, (y) => {
    let n = 0
    for (let x = 0; x < half; x += 2) if (off(x, y)) n++
    return n > half / 2 / 3
  })
  const [x0, x1] = longestRun(half, (x) => {
    let n = 0
    for (let y = y0; y < y1; y += 2) if (off(x, y)) n++
    return n > (y1 - y0) / 2 / 2
  })
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

await mkdir(OUT, { recursive: true })
const doc = await getDocument({ data: new Uint8Array(await readFile(pdfPath)), isEvalSupported: false }).promise
for (const build of makeDreamer().builds) {
  const page = await doc.getPage((build.page + 1) / 2)
  const viewport = page.getViewport({ scale: SCALE })
  const width = Math.ceil(viewport.width)
  const height = Math.ceil(viewport.height)
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  await page.render({ canvas, canvasContext: ctx, viewport } as never).promise

  const p = findPhoto(ctx, width, height)
  if (p.w < width / 6 || p.h < height / 6) throw new Error(`${build.id}: no photo found on booklet page ${build.page} (${JSON.stringify(p)})`)
  // A square at the bottom of the photo, where the build stands on the floor
  // (tall photos have the room above it), clear of the rounded corners.
  const inset = Math.round(Math.min(p.w, p.h) * 0.03)
  const side = Math.min(p.w, p.h) - 2 * inset
  const sx = p.x + Math.round((p.w - side) / 2)
  const sy = p.y + p.h - inset - side
  const out = createCanvas(SIZE, SIZE)
  const octx = out.getContext('2d')
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(canvas, sx, sy, side, side, 0, 0, SIZE, SIZE)
  const file = join(OUT, `${build.id}.webp`)
  const bytes = await out.encode('webp', QUALITY)
  await writeFile(file, bytes)
  console.log(`${build.id}: page ${build.page}, photo ${p.w}×${p.h} at ${p.x},${p.y} → ${file} (${Math.round(bytes.length / 1024)} kB)`)
}

// The whole set, from "What's in the Box?" (page 71, the right page of PDF
// page 36): the big photo at the top of the left page, kept whole, clear of
// its rounded corners.
{
  const BOX_PAGE = 71
  const WIDTH = 960
  const page = await doc.getPage((BOX_PAGE + 1) / 2)
  const viewport = page.getViewport({ scale: SCALE })
  const width = Math.ceil(viewport.width)
  const height = Math.ceil(viewport.height)
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  await page.render({ canvas, canvasContext: ctx, viewport } as never).promise
  const p = findPhoto(ctx, width, height)
  if (p.w < width / 4 || p.h < height / 4) throw new Error(`set: no photo found on booklet page ${BOX_PAGE} (${JSON.stringify(p)})`)
  const inset = Math.round(Math.min(p.w, p.h) * 0.025)
  const sw = p.w - 2 * inset
  const sh = p.h - 2 * inset
  const out = createCanvas(WIDTH, Math.round((WIDTH * sh) / sw))
  const octx = out.getContext('2d')
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(canvas, p.x + inset, p.y + inset, sw, sh, 0, 0, out.width, out.height)
  const file = 'src/demo/dreamer-set.webp'
  const bytes = await out.encode('webp', 72)
  await writeFile(file, bytes)
  console.log(`set: page ${BOX_PAGE}, photo ${p.w}×${p.h} → ${file} ${out.width}×${out.height} (${Math.round(bytes.length / 1024)} kB)`)
}
