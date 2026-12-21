# gamifiedtoys

Interactive 3D building guides for toys sold on [hupalupa.store](https://hupalupa.store), opened from a product page. Each product ships as **one self-contained HTML file**. It holds the building guide and the product's minigames, which run in the same 3D scene.

The first product is the **MODU Dreamer set**: 7 foam blocks, 18 pegs, 4 swirly wheels and 4 foam wheels. Its booklet has 27 builds, and all of them have animated 3D steps. (The catalog still knows a "3D soon" badge, for builds of future products that are not authored yet.)

## What the guide does

- **Catalog**, with two tabs under the header: **Builds** and **Games**. Games lists each mini game once, with what it is about and its best score, then the builds it is played on; there a card opens straight into the game. **Builds**: all 27 builds, each pictured by its official photo from MODU's booklet (cropped to one square size, see `npm run booklet-pictures`), with filters, ages, build time and step count. A small square render of our 3D model sits in the photo's bottom-left corner. Under the name and details, **Inspect** sits on the left (the whole row when there is no game), and a build with a mini game has a black button with a game controller and the game's name on the right, which opens the build straight into the game's start card: the build page never shows first, and the view fades in. Clicking anywhere else on the card opens the build too.
- **Builder**, one build at a time, as slides: step pills along the bottom; on the 3D view, the previous and next step (both yellow) on its sides, and a row along its bottom: autoplay with "reset view" beside it on the left, the build's mini game in the middle on every slide, and **Buy** on the right (not wired to the store yet). On a phone the pill bar scrolls sideways, with a faint orange glow on the side that has more pills. The step card sits under the view, so the build stays in the middle; on a phone held sideways it takes a column on the right instead, with the step pills centred under the view. On a wide screen the controls stay in a band close round the build:
  1. **Build** (a cube icon): the finished build on a turntable, with a description, the booklet tip and a safety note for swirly-wheel builds. Along the bottom of the view, **Start building** takes autoplay's place, and the build's mini game sits in the middle: **Living Room Drift** on the four builds that ride on swirly wheels (Scooter Board, Wheely Cart, Swirly Ride and Long Ride) and **Balance Tower** on the Balance Board (see below), with the game's best score on the button. Other builds show the button marked "soon". Previous from here goes to the last step.
  2. **Parts**: everything the build needs, laid out on a mat in front of it.
  3. **Steps 1…N**: parts fly from the mat and slide into their holes. The target holes glow orange and dashed guides show the insertion path.

  Jumping any number of steps forward or back animates every step in between, in order: forward adds parts, back returns them to the mat. A click during an animation just changes the target. Autoplay, replay step, the keyboard (← → Home End, Space, R, Esc) and reduced motion are all supported.
- **Languages**: Turkish and English, picked from the URL. The launcher passes on the store page's language. Switching it during a game changes the game's words at once.
- **Best scores** are kept per game, whichever build it was played on, in a small first-party cookie for a year (`gt_best_<game>`, `src/engine/scores.ts`; localStorage where cookies don't work).
- **Colourways**: all four Dreamer colourways, picked from the URL or the store SKU. The blocks are EPP foam as in life: a satin finish with a soft sheen and a fine bead grain up close (`src/engine/foam.ts`), in colours checked against the booklet's photos.
- **The store's look**: on every screen the guide wears hupalupa.store's theme, read off its live pages: white page, Quicksand in black, hairline #eee borders with 4px corners and no soft shadows, outlined tags like its "YENİ", round icon buttons with a black ring, black-ringed controls with a 2px coloured offset, teal buttons, and its four-colour stripe. From 992px the layout follows its desktop too: the 1170px container, a 38px page title, and four builds a row, as the store shows four products a row. Phones keep their own layout.

## Living Room Drift

The mini game of the four builds on swirly wheels: Scooter Board, Wheely Cart, Swirly Ride and Long Ride. The finished build drifts round a living room seen from above, in the guide's own 3D scene.

- **The room** is new every round: a figure 8 of straights and rounded bends, standing upright with one loop above the other (an 8, not an ∞, so it suits a phone held upright), crossing itself on a straight in the middle, lined with cushions, book stacks and toy blocks (none in the way at the crossing). Sheets of paper on the floor carry arrows drawn in crayon, as if by a child, pointing the way and into the bends ahead. The room is sized to the track, with a sofa, TV, shelf, armchairs, plants, a rug and a coffee table placed wherever they clear it. It is all drawn from boxes, cylinders and canvas textures, so it adds no download.
- **The rider**: a flat cut-out gingerbread cookie sits on the build holding its handles (an icing outline, chocolate-chip eyes, an icing smile, gumdrop buttons, zigzag icing on the wrists and ankles). It leans into the turns, wobbles after a crash and cheers at each lap. Long Ride drives towards its handles' end, so the toddler faces the way it goes.
- **Driving**: the car drives itself. Steer with the ◀ ▶ buttons on screen, or the ← → keys (A and D work too). The buttons are 90s arcade buttons, with a shallow concave cap for the finger, in the product's block colour (`--gt-block`), or the store theme's secondary teal `#51a1a1` (`--gt-secondary`) when there is none; pale colourways get a dark arrow. Holding a turn swings the tail out; the swirly wheels swivel into the slide and leave skid marks. Stuck? The ↻ arcade button between ◀ and ▶, or R, puts the car back in the middle of its lane; a drift in progress is lost, but it is not a crash. On phones held upright and on desktops the three sit together at the bottom centre; on phones held sideways and on tablets ◀ and ▶ move to the sides, under the thumbs.
- **Scoring**:
  - A drift earns points as it goes, and the longer it lasts, the higher its multiplier (×1, plus 1 every 1.2 s, up to ×9).
  - Points are saved when the drift ends.
  - A crash (a real hit; brushing the cushions doesn't count) loses that drift's unsaved points. The round goes on. The car hits what it is seen to hit: every cushion, book stack and toy block is a box exactly as drawn, on the bends too. A hit's strength is the speed out of the lane, so sliding along a row of slightly turned cushions is a scrape.
  - Every finished lap adds 0.5 to a lap bonus: points = base × (1 + 0.5 × laps) × the drift's multiplier. A lap saves nothing by itself: a drift going over the line carries on and is saved when it ends, at the lap bonus of that moment. The HUD shows the lap bonus next to the lap count.
  - A round lasts one minute. When time runs out, the drift in progress is saved.
- **Laps** follow the car along its own lane through the crossing. A lap passes the middle of the line's loop the right way and the middle of the other loop either way (a player may turn at the crossing and drive the far loop backwards; nothing on screen says so), then the line: going round one loop again and again, turning back into it at the crossing, never makes one.
- **Leaving**: mid-round the ✕ button asks "Leave the game?" first, with the round paused while it asks; on the start and end cards it leaves at once, and stays above their shade with the timer and score. Esc leaves at once.
- **End screen**: "Bed time!", "Food time!" or "Bath time!", with the score, the best drift, laps, crashes and the game's best score (also on the start card). **Play again** builds a new room; **Buy** is not wired to the store yet. Pressing Play while the build is still flying in finishes it at once; **Back to the build** (or Esc) returns to the Build slide as it was.
- **Camera**: the room is seen from above, following the car; wide screens see more of the room, with the timer, score and ✕ kept in a band over the middle of it (70% of the width, narrower still on 21:9). The sun's shadows cover the whole room from the start of a round. The car is drawn between the 120 Hz physics steps, so it moves smoothly at any frame rate.

## Balance Tower

The Balance Board's mini game, a first version to build on. The board (the round block under the base) stands on a play mat, seen from the front. The room is made for a phone held upright and is the same on every screen: on a wide window it stands in the middle, and the camera refits it whenever the view changes shape, so nothing goes off screen.

- **The set's blocks fall**: the blocks the Balance Board leaves over (2 squares, a round, 2 angles; no pegs or wheels), drawn from a shuffled bag that refills when it is empty. Each falls in one of the set's four colourways, picked at random, while the board keeps the colourway chosen in the guide. Each comes turned a random quarter-turn, so a square may fall flat, standing or face-on. A new piece comes every 2.4 s, every 1.7 s by the end of the minute, and they fall faster too.
- **Where it lands**: a piece falls straight down at a steady speed and never drifts sideways. A faint column under it, down to the floor, shows where it will come down; the column never moves either.
- **Drag the board**: grab the view anywhere with a finger or the mouse and drag left and right; the board follows. (On a keyboard, ← → and A D work too.) There are no buttons on screen.
- **Real physics** ([planck.js](https://piqnt.com/planck.js/), a Box2D port): once a piece touches something it tips, rolls and slides like the real part, seen from the front. **One second** after that first touch (always less than the time between pieces), a piece that is touching the build becomes part of it exactly as it lies, balanced or not, and scores. From then on it can never be lost. A piece that reaches the floor first is lost, with no points and no penalty.
- **Height multiplier**: points are 20 a block times the multiplier, which adds ×0.5 for every 10 cm the build stands above the board.
- **Keep it level**: weight off-centre tips the board, more so as the build grows. Dragging towards the low side swings the load back. Moving the board while a piece is still settling can shake it off.
- **Rounds** last one minute and end on the same "Bed time / Food time / Bath time" screen, with the pieces that joined the build, the pieces dropped, the build's height and the game's best score.

## Commands

```sh
npm install
npm run dev        # demo product page at http://localhost:5173/, the guide at /modu-dreamer.html
npm test           # unit tests and build validator (Vitest)
npm run build      # typecheck, then dist/modu-dreamer.html, dist/toy-guide-launcher.js, dist/index.html
npm run snapshots  # screenshots of the built guide in the installed Chrome (needs npm run build first)
npm run booklet -- <booklet.pdf>   # render the booklet's pages to reference/ for authoring
npm run booklet-pictures -- <booklet.pdf>   # crop each build's photo to src/toys/modu/pictures/, and the set's to src/demo/
```

On this Windows machine, run Vitest from PowerShell. Started from Git Bash, it fails with `Cannot read properties of undefined (reading 'config')`.

## Putting it on the store

`dist/modu-dreamer.html` is the whole guide, games included: about 1,100 kB, 341 kB gzipped, with no other requests. Host it anywhere and link to it from the product page:

```html
<script src="https://…/toy-guide-launcher.js" defer></script>
<a href="https://…/modu-dreamer.html" data-toy-guide data-toy-guide-sku="M-SET-DRE-BO-DG">3D Kurulum Rehberi</a>
```

- **How it opens**: the guide is a page of its own. The link opens it in the same tab, like any other link. Nothing goes fullscreen and nothing is laid over the store page.
- **What the launcher does**: the 1 kB launcher completes the link's address with the store page's language, the colourway or SKU, and `return`, the address of the product page itself. Without the launcher the link still works, in the default colourway.
- **Back to the product**: the catalog has a **‹ Ürüne dön** button.
  - When the shopper came from the product page, it goes back through the browser history, so the page comes back as they left it.
  - Otherwise, for example in a new tab, it opens the `return` page.
  - A `return` that isn't on hupalupa.store or the guide's own site is ignored. With nowhere to go back to, the button is left out.
- **The browser's Back button**: in a build it returns to the catalog, and from there to the product page.
- **Options**: `data-toy-guide-colorway` and `data-toy-guide-build` are optional. `data-toy-guide` may also hold the guide's address, for example on a `<button>`, which then goes to the guide when clicked.
- **From script**: `ToyGuide.open({ src, lang, colorway, sku, build })` goes to the guide. `ToyGuide.guideUrl(…)` only returns its address.

Guide URL parameters:

| Parameter | Meaning |
|---|---|
| `lang` | `tr` or `en` |
| `colorway` | `bo-dg`, `db-sb`, `sg-hy` or `om-fg` |
| `sku` | Store supplier code, e.g. `M-SET-DRE-BO-DG`; read when `colorway` is absent |
| `build` | Build id, e.g. `rocker` |
| `step` | `0` opens Parts, `n` opens step n; leave it out to open on the Build slide |
| `return` | The product page the back button leads to; only hupalupa.store or the guide's own site |

### GitHub Pages

Every push to `main` publishes `dist/` to GitHub Pages through `.github/workflows/deploy.yml`. The workflow runs the tests, builds, then deploys; if anything fails, the site stays as it was. It can also be started by hand from the repo's Actions tab.

- The site is `https://<user>.github.io/<repo>/`. The demo product page is at the root, and the guide is at `modu-dreamer.html`. The demo page shows the set's photo with **Sepete Ekle** and **3D ve Oyun** (the guide and its games) right under it.
- One-time setup: in the repo's Settings > Pages, set the source to **GitHub Actions**.
- A Pages site is public, even when the repo is private. On a free GitHub plan, the repo itself must also be public.

## How it is built

```
src/engine/        framework-free three.js engine, toy-agnostic
  kit.ts           data model: part types, holes, placements, steps, builds, products
  author.ts        authoring helpers: blocks, pegs into face holes, casters, wheels
  assembly/        BuildPlayer (step progress), path (tray → arc → insert), tray layout,
                   connections (which peg sits in which hole), AssemblyView (meshes, highlights, guides)
  Viewer.ts        renderer, studio floor with shadow layer, lights, orbit camera, render on demand
  holes.ts         real holes: openings cut out in the block's material, lined in the block's colour
  foam.ts          the foam material: satin sheen and a bead grain in the shader
  scores.ts        best scores per game, in a cookie
  thumbnails.ts    part icons, and catalog thumbnails for builds without a photo
  minigame.ts      contract for minigames: they run in this same 3D world and put it back when they stop
src/games/drift/   Living Room Drift: figure-8 track and room generator, gingerbread rider, car physics, scoring and the round
                   (plain TypeScript), the room's meshes, the HUD, and the Minigame that ties them
                   to the viewer
src/games/balance/ Balance Tower: the round (plain TypeScript), its HUD (sharing the drift game's styles) and its Minigame
src/icons.ts       UI icons: Material Symbols Rounded, like the store's own (see below)
src/toys/modu/     MODU parts (dimensions, hole layouts, procedural meshes), colourways,
                   the 27-build catalog, the 27 authored builds, which builds have games,
                   and pictures/: each build's booklet photo, cropped (WebP)
src/ui/            React UI: catalog, builder, step bar, step card, i18n, styles,
                   navigation (the way back to the product page)
src/products/      one entry per product → one HTML file each
src/launcher/      the store-side launcher that completes the guide link
tests/             player, path, tray, navigation, drift-game and balance-game tests; validator for every authored build
scripts/           single-file build, snapshots, booklet renderer, booklet photo cropper
```

`BuildPlayer`, `path`, `tray`, `connections`, `navigation` the drift game's track, physics, scoring and round, and the balance game's round are plain TypeScript, with no three.js and no DOM, and fully unit-tested.

**Icons**: hupalupa.store's theme ships T-Soft's own `tsoft-icon` font (`ti-` classes) for cart, heart and arrows, and its header and slider icons are inline Google Material Symbols. The guide inlines Material Symbols too (Rounded, weight 300, Apache-2.0) as SVG paths in `src/icons.ts`, so nothing loads from outside the file.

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

### Adding a minigame

A game implements `Minigame` (`src/engine/minigame.ts`) under `src/games/<name>/`. It gets the live viewer, the assembled build and a HUD element, and when it stops it removes what it added and restores what it changed. List its `MinigameDef` in the toy's games (`src/toys/modu/games.ts`); the product entry passes them on as `minigames`, and the Build slide of that build then offers it. Give it an `id` of its own: best scores are kept under it. The games stay out of `dreamer.ts`, which scripts and tests load in Node.

### Adding a product

Add the toy's parts and builds under `src/toys/<brand>/`, an entry `src/products/<id>.tsx` and `<id>.html`, then add the id to `PRODUCTS` in `scripts/build.mjs`.

## Sources and open points

- **Measurements**: part sizes and hole layouts were measured from MODU's Dreamer booklet, a PDF from [modu.dk](https://www.modu.dk). Its page renders under `reference/` are gitignored and not part of the repo.
  - The peg split (8 long, 4 connector, 6 short) was counted on the store's flat-lay photo and matches the booklet drawings.
  - The exact peg and wheel dimensions are estimates.
  - The base's underside step is modelled as symmetric; MODU's drawing shows it slightly asymmetric.
- **Booklet content**: build names, tips and play ideas paraphrase the booklet. Using MODU's material in production needs the distributor's OK.
- **Pictures**: the catalog's card pictures are the official photos from MODU's booklet, used with the owner's OK and cropped to a square by `scripts/booklet-pictures.mts`. The demo product page shows the booklet's photo of the whole set ("What's in the Box?"), cut by the same script. The 3D models and part icons are our own renders.
- **Hosting**: GitHub Pages, deployed on every push to `main` (see above), once the repo is on GitHub.
