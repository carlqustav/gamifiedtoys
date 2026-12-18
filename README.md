# gamifiedtoys

Interactive 3D building guides for toys sold on [hupalupa.store](https://hupalupa.store), opened from a product page. Each product ships as **one self-contained HTML file**. It holds the building guide now and the product's minigames later.

The first product is the **MODU Dreamer set**: 7 foam blocks, 18 pegs, 4 swirly wheels and 4 foam wheels. Its booklet has 27 builds. 10 of them have animated 3D steps; the other 17 are listed with a "3D soon" badge.

## What the guide does

- **Catalog**: all 27 builds with rendered thumbnails, filters, ages, build time and step count.
- **Builder**, one build at a time, as slides with a pagination bar at the bottom:
  1. **Result** (★): the finished build on a turntable, with a description, the booklet tip, a safety note for swirly-wheel builds, **Start building**, and a **Mini game** button (marked "soon"; no game exists yet).
  2. **Parts**: everything the build needs, laid out on a mat in front of it.
  3. **Steps 1…N**: parts fly from the mat and slide into their holes. The target holes glow orange and dashed guides show the insertion path.

  Jumping any number of steps forward or back animates every step in between, in order: forward adds parts, back returns them to the mat. A click during an animation just changes the target. Autoplay, replay step, the keyboard (← → Home End, Space, R, Esc) and reduced motion are all supported.
- **Languages**: Turkish and English, picked from the URL or the host page's `lang`.
- **Colourways**: all four Dreamer colourways, picked from the URL or the store SKU.

## Commands

```sh
npm install
npm run dev        # demo product page at http://localhost:5173/, the guide at /modu-dreamer.html
npm test           # unit tests and build validator (Vitest)
npm run build      # typecheck, then dist/modu-dreamer.html, dist/toy-guide-launcher.js, dist/index.html
npm run snapshots  # screenshots of the built guide in the installed Chrome (needs npm run build first)
npm run booklet -- <booklet.pdf>   # render the booklet's pages to reference/ for authoring
```

On this Windows machine, run Vitest from PowerShell. Started from Git Bash, it fails with `Cannot read properties of undefined (reading 'config')`.

## Putting it on the store

`dist/modu-dreamer.html` is the whole guide: about 975 kB, 302 kB gzipped, with no other requests. Host it anywhere, then on the product page add:

```html
<script src="https://…/toy-guide-launcher.js" defer></script>
<button data-toy-guide="https://…/modu-dreamer.html" data-toy-guide-sku="M-SET-DRE-BO-DG">3D Kurulum Rehberi</button>
```

- **How it opens**: the 2 kB launcher opens the guide in a fullscreen iframe overlay. The guide's × button, Esc and the browser's Back button close it again, and the page underneath doesn't scroll while it is open.
- **Options**: `data-toy-guide-colorway` and `data-toy-guide-build` are optional.
- **Opening from script**: `ToyGuide.open({ src, lang, colorway, sku, build })` does the same.
- **Why an iframe**: it keeps the guide and the store's CSS and scripts apart. The guide doesn't depend on what the store page is built with.

Guide URL parameters:

| Parameter | Meaning |
|---|---|
| `lang` | `tr` or `en` |
| `colorway` | `bo-dg`, `db-sb`, `sg-hy` or `om-fg` |
| `sku` | Store supplier code, e.g. `M-SET-DRE-BO-DG`; read when `colorway` is absent |
| `build` | Build id, e.g. `rocker` |
| `step` | `0` opens Parts, `n` opens step n; leave it out to open on the Result slide |

Inside an iframe, the close button sends `{ type: 'toy-guide:close' }` to the parent page.

## How it is built

```
src/engine/        framework-free three.js engine, toy-agnostic
  kit.ts           data model: part types, holes, placements, steps, builds, products
  author.ts        authoring helpers: blocks, pegs into face holes, casters, wheels
  assembly/        BuildPlayer (step progress), path (tray → arc → insert), tray layout,
                   connections (which peg sits in which hole), AssemblyView (meshes, highlights, guides)
  Viewer.ts        renderer, studio floor with shadow layer, lights, orbit camera, render on demand
  thumbnails.ts    catalog thumbnails and part icons
  minigame.ts      contract for future minigames (they run in this same 3D world)
src/toys/modu/     MODU parts (dimensions, hole layouts, procedural meshes), colourways,
                   the 27-build catalog and the 10 authored builds
src/ui/            React UI: catalog, builder, step bar, step card, i18n, styles
src/products/      one entry per product → one HTML file each
src/launcher/      the store-side launcher
tests/             player, path and tray tests; validator for every authored build
scripts/           single-file build, snapshots, booklet renderer
```

`BuildPlayer`, `path`, `tray` and `connections` are plain TypeScript, with no three.js and no DOM, and fully unit-tested.

The UI uses React, bundled inside each HTML file.

### Adding a build

Steps are written bottom-up with the authoring helpers. Positions are in cm, +y is up, and the parts mat sits towards +z.

```ts
a.step(t('Push two short pegs into the middle of the base.', 'Tabanın ortasındaki iki deliğe kısa pim tak.'))
a.pegs('short', base, 'top', [[-5, -5], [5, 5]])
a.step(t('Press a round block onto the pegs, curved side up: the seat.', '…'))
const round = a.block('round', [-5, 15, 0])
```

Register the build in `AUTHORED` (`src/toys/modu/dreamer.ts`) and run `npm test`. The validator checks every authored build:
- it uses only what is in the box;
- every peg and swirly wheel sits in a real hole, and every foam wheel sits on a peg;
- no part is inside another, and no two pegs collide;
- the blocks hold together;
- the build stands on the floor;
- every part arrives onto something already there.

Then run `npm run snapshots` and compare the screenshots with the booklet.

### Adding a product

Add the toy's parts and builds under `src/toys/<brand>/`, an entry `src/products/<id>.tsx` and `<id>.html`, then add the id to `PRODUCTS` in `scripts/build.mjs`.

## Sources and open points

- **Measurements**: part sizes and hole layouts were measured from MODU's Dreamer booklet, a PDF from [modu.dk](https://www.modu.dk). Its page renders under `reference/` are gitignored and not part of the repo.
  - The peg split (8 long, 4 connector, 6 short) was counted on the store's flat-lay photo and matches the booklet drawings.
  - The exact peg and wheel dimensions are estimates.
  - The base's underside step is modelled as symmetric; MODU's drawing shows it slightly asymmetric.
- **Booklet content**: build names, tips and play ideas paraphrase the booklet. Using MODU's material in production needs the distributor's OK.
- **Thumbnails**: all thumbnails and 3D models are our own renders; no MODU photos are used.
- **Hosting**: the repo has no remote yet.
