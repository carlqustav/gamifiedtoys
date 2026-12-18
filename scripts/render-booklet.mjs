// Renders a booklet PDF to PNGs so build diagrams can be studied at full size.
//   npm run booklet -- <booklet.pdf> [outDir=reference/booklet] [scale=2.5]
// Writes page-NN.png (whole spread) and page-NN-right.png (right half, where
// the booklet puts each build's exploded diagram). Output is gitignored: the
// booklet is MODU's material, linked from the README instead of committed.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const [pdfPath, outDir = 'reference/booklet', scaleArg = '2.5'] = process.argv.slice(2)
if (!pdfPath) {
  console.error('usage: npm run booklet -- <booklet.pdf> [outDir] [scale]')
  process.exit(1)
}
const scale = Number(scaleArg)

await mkdir(outDir, { recursive: true })
const data = new Uint8Array(await readFile(pdfPath))
const doc = await getDocument({ data, isEvalSupported: false }).promise

for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n)
  const viewport = page.getViewport({ scale })
  const width = Math.ceil(viewport.width)
  const height = Math.ceil(viewport.height)
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  await page.render({ canvas, canvasContext: ctx, viewport }).promise

  const name = `page-${String(n).padStart(2, '0')}`
  await writeFile(join(outDir, `${name}.png`), await canvas.encode('png'))

  const half = Math.floor(width / 2)
  const right = createCanvas(width - half, height)
  right.getContext('2d').drawImage(canvas, half, 0, width - half, height, 0, 0, width - half, height)
  await writeFile(join(outDir, `${name}-right.png`), await right.encode('png'))

  console.log(`${name}  ${width}×${height}`)
}
