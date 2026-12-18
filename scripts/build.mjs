// Production build.
//  1. Every product page becomes ONE self-contained HTML file in dist/
//     (all JS, CSS, fonts and 3D data inlined), e.g. dist/modu-dreamer.html.
//  2. The demo product page (index.html) that opens a guide in a fullscreen iframe.
//  3. The tiny launcher script the store will load: dist/toy-guide-launcher.js.
import { rm } from 'node:fs/promises'
import { build } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const PRODUCTS = ['modu-dreamer']

await rm('dist', { recursive: true, force: true })

for (const product of PRODUCTS) {
  console.log(`\n▶ ${product}.html (single file)`)
  await build({
    plugins: [viteSingleFile({ removeViteModuleLoader: true })],
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rolldownOptions: { input: `${product}.html` },
    },
  })
}

console.log('\n▶ demo product page')
await build({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    rolldownOptions: { input: 'index.html' },
  },
})

console.log('\n▶ launcher')
await build({
  configFile: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/launcher/launcher.ts',
      name: 'ToyGuide',
      formats: ['iife'],
      fileName: () => 'toy-guide-launcher.js',
    },
  },
})
