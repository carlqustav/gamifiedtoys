# CLAUDE.md

3D building guides and minigames for toys sold on hupalupa.store. See README.md for the overview.

## Ground rules from the owner

- **Not a standalone site.** This is a feature of hupalupa.store, which runs on T-Soft's v5 theme: vanilla JS, no jQuery. The store is **not** migrating to React: a move is only a possibility "in some future", with no plan or date. Don't describe one as planned or build for one.
- **One self-contained HTML file per product.** It holds the instructions and the minigames. It is a page of its own: the store links to it in the same tab, with no fullscreen, iframe or overlay (owner's decision). `src/launcher/launcher.ts` completes the link with `lang`, colourway or SKU, and `return`. The catalog's back button returns to the product page through the history, or else to `return` (`src/ui/navigation.ts`, which accepts only hupalupa.store and the guide's own site). Nothing may load from outside the file: fonts, data and scripts are all inlined by `vite-plugin-singlefile` in `scripts/build.mjs`.
- **Slide order in the builder:**
  - 0 = **Build** (the owner renamed it from "Result"; a cube icon, `deployed_code`): the finished build on a turntable. Start building takes autoplay's place and is not in the step card.
  - The bottom row of the view, on every slide (owner's layout): autoplay (or Start building) with reset view right beside it on the left, the game button in the middle, **Buy** on the right. Buy does nothing yet, by the owner's choice. It has no outline: the store's green offset, 2px on the right and bottom and a hairline on the top and left.
  - 1 = **Parts**.
  - 2…N+1 = steps 1…N.
  - Helpers live in `src/ui/slides.ts`.
  - URL `step`: absent means Build, `0` means Parts, `n` means step n.
  - Previous and next are both yellow; previous on the Build slide goes to the last step.
  - The step card sits under the 3D view, so the build is centred (the owner found a card beside it pushed the build off-centre on desktop). The exception is a phone held sideways, where a card underneath left almost no view: there the card is a column on the right, full height, and the step pills sit centred under the view.
- **Minigames** run inside the same three.js world: the live `Viewer` plus the assembled build. The contract is `src/engine/minigame.ts`; a game must put back everything it changes when it stops.
  - **Living Room Drift** (`src/games/drift`), on the four swirly-wheel builds: Scooter Board, Wheely Cart, Swirly Ride and Long Ride (the owner asked for it on the builds with swirly wheels; Walker and Racecar have foam wheels). It was specified by the owner: automatic speed, ◀ ▶ buttons or arrow keys, a randomised living-room track shaped as an upright figure 8 (one loop above the other on screen, not an ∞, for phones) with kids' arrow drawings on the floor, a gingerbread-cookie toddler riding the build, a reset button for a stuck car (an arcade button between ◀ and ▶; on phones held upright and on desktops the three sit together at the bottom centre, never spread to the edges; on phones held sideways and on tablets ◀ and ▶ go to the sides, under the thumbs, with ↻ in the middle: the owner found the centred cluster ruined those), drift points with a time-based multiplier, a crash loses unsaved points without ending the round, each finished lap adds 0.5 to a lap bonus (points = base × (1 + 0.5 × laps) × drift multiplier, to reward finishing laps); a lap banks nothing by itself (the owner dropped lap banking when the bonus came in), a drift over the line banks when it ends, one-minute rounds, a "Bed time / Food time" end screen. Keep those rules when changing it. The ◀ ▶ arcade buttons have shallow concave caps like 90s arcade buttons (the owner's correction: not domes; and keep the inner shading faint, the owner found a heavy one obnoxious). The rider is a flat cut-out gingerbread cookie with icing, not a rounded doll. The car is drawn interpolated between the fixed 120 Hz physics steps; without that it stutters. The car collides with the edge items' own boxes, as drawn (the owner found corridor hitboxes unintuitive, worst on bends); a hit's strength is the speed out of the lane. A lap needs the middle of the line's loop passed the right way and the middle of the other loop passed either way, then the line the right way: turning at the crossing and driving the far loop backwards counts too (owner's rule, with no hint shown), but looping one loop never makes a lap. The end card has a Buy button that does nothing yet, like the builder's. The shadow box covers the whole room (one following the car showed its edge). The camera's near plane follows the chase distance; at the guide's 1 cm, the book stacks z-fought. On wide screens the HUD sits in a centred band (`min(70%, 125vh)`), not on the screen's edges.
  - **Balance Tower** (`src/games/balance`), on the Balance Board only for now (the owner asked for it on the balance toys and expects to rework it): the set's spare blocks fall and the player catches them on the board. Owner's rules (reworked from a Tetris-like first version; no rows, no gap-filling): played by grabbing and dragging the board (mouse or touch, anywhere on the view), with no on-screen arrow buttons. The pieces are **the set's blocks the build leaves over, no pegs or wheels** (owner's choice), from a shuffled bag that refills (`leftovers()`, `BALANCE_BOARD_BAG`: 2 squares, a round, 2 angles), each **in a random one of the four colourways** (never the same twice in a row; the board keeps the guide's colourway, owner's request; `create(type, colorway)` on the mesh factory) and a random one of the 24 quarter-turns with its real front silhouette (`shapes.ts`). A falling piece goes straight down at a steady speed and never moves sideways; a faint still column under it shows where it lands (the owner rejected a landing ghost that moved with the board). From its first touch a piece is a real planck.js body; `SETTLE` (1 s) later, always shorter than the spawn interval, a piece touching the build **becomes part of it exactly as it lies, balanced or not** (that is the main mechanic), scores, and is never lost after that. A piece reaching the floor is lost, no points. Points = 20 × (1 + 0.5 per 10 cm of build height). Weight off-centre tips the board (a spring model, not the physics), dragging towards the low side steadies it, and nothing on the build is ever tipped through the floor. One phone-sized room on every screen, refitted when the view changes shape, never overflowing. One-minute rounds, the same end screen as the drift game. Its logic is pure (`game.ts`, `shapes.ts`, `tests/balance.test.ts`); planck.js (MIT, about 300 KB minified, 55 KB gzipped) is its only extra dependency.
  - Both games' ✕ asks "Leave the game?" mid-round and pauses the round while it asks (owner's request); on the start and end cards it leaves at once and, with the timer and score, stays above the card's shade, undimmed (owner's request). Esc leaves at once.
  - Don't invent games for other builds unasked; they keep the "Soon" button.
- **Catalog tabs** (owner's request): **Builds** and **Games** under the header, sticky, the open one underlined in teal (`src/ui/Catalog.tsx`). Games lists each game once (`MinigameDef.id`) with its `blurb` and best score, then the cards of the builds it is played on; there the whole card opens the game, and its game button reads "Play". The tab lives in `App`, so coming back from a build keeps it.
- **Catalog cards** (owner's layout): the photo with a small square render of the build in its bottom-left corner; the name and details as two borderless rows; then **Inspect** ("İncele") on the left, the whole row when the build has no game, and, for a build with a game, a black game button with the game's name on the right, which opens the build straight into the game: `BuilderView` starts in game mode (`startGame`), so the build page never paints first. The catalog's thumbnail queue pauses while a build is open. The whole card opens the build. No tags: the game tag and the "3D" tag were removed.
  - Best scores are per game (`MinigameDef.id`), not per build, kept lightly in a cookie (`src/engine/scores.ts`), and shown on the game button and the games' start and end cards (owner's request).
  - A game must follow a language switch mid-game (`Minigame.setLang`).
  - Games are listed in `src/toys/modu/games.ts`, not `dreamer.ts`: scripts and tests load `dreamer.ts` in Node, and games import CSS.
  - The car tuning (`SWIRLY`, `HALF_WIDTH`, `CRASH_SPEED`, the edge items' sizes) was chosen so a careful driver with on/off keys never crashes (`tests/drift.test.ts`). Re-run that test after changing any of them.
- **The store's look** on every screen (owner's request): white page, Quicksand in black, #eee hairlines, 4px corners, no soft shadows, teal buttons, outlined tags, black-ringed controls (values read off hupalupa.store's live pages; see the end of `src/ui/styles.css`). From 992px the layout follows the store's desktop too: 1170px container and **four builds a row** (the store's rule). Phones keep their own layout. The 3D studio takes `--gt-bg`.
- **Catalog pictures** are the booklet's official photos (the owner's OK), cropped square to `src/toys/modu/pictures/` by `npm run booklet-pictures -- <pdf>` and committed. Builds without one fall back to a render. The same script cuts the set's photo (booklet page 71) for the demo product page (`src/demo/dreamer-set.webp`), which shows Buy and the "3D ve Oyun" guide button right under it (owner's layout).
- **Icons** are Material Symbols Rounded, weight 300, inlined in `src/icons.ts`, matching the store's inline Material Symbols. Add new ones from Google's repo, copying the path data exactly.
- **All 27 booklet builds** are authored (the owner asked for all of them). Where a booklet drawing could not be modelled as drawn (crossing pegs, a block that would have to slide onto pegs from two directions), the build file says what changed and why in its header comment.

## Commands

- `npm run dev`: demo product page at `/`, guide at `/modu-dreamer.html`.
- `npm run build`: runs `tsc`, then the single-file product pages, the demo page and the launcher.
- `npm test`: Vitest. **Run it from PowerShell.** Started from Git Bash on this machine, every suite fails with `Cannot read properties of undefined (reading 'config')`.
- `npm run snapshots -- <outDir>`: needs a build first. Drives the installed Chrome (`channel: 'chrome'`, no browser download) and writes:
  - every slide of every build, with a contact sheet per build;
  - mid-animation frames;
  - a phone-sized pass;
  - the demo product page going to the guide and back, in the same tab and in a new one;
  - the drift game on the four swirly-wheel builds, desktop and phone, in a seeded room: steering, drifting, the end screen, Play again, and the guide restored after Esc;
  - Balance Tower on the Balance Board, on desktop, a 21:9 window and a phone: dragging, the whole room in view, pieces joining the build, the drop column, the end screen, Play again, and the restore.

  Console errors, broken navigation and failed game checks fail the run. Look at the images after any visual change.
- In-page scripts passed to `page.evaluate` must not contain named inner functions: tsx adds `__name()` calls the page doesn't have. Pass a string instead (see `PILOT` in `scripts/snapshots.ts`).
- **Deploys:** every push to `main` runs `npm ci`, `npm test` and `npm run build` on Linux, then publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). A red test keeps the old site up.
- `npm run booklet -- <pdf>`: renders MODU's booklet to `reference/booklet/`. The `reference/` folder is gitignored, because the booklet is MODU's material. Diagrams for build N are on PDF page (N+1)/2.

## Engine conventions (`src/engine`, no React imports)

- **Units and axes:** units are cm and +y is up. The build stands around x = 0, and the parts mat lies in front of it, towards +z.
- **Block positions** are bounding-box centres.
- **Holes:** `HoleDef.axis` is the drilling direction into the part. Pegs are seated by their collar, within 0.6 cm of the opening and 5° of the axis (`assembly/connections.ts`). A free end also counts as seated when it bridges a gap of at most 3 cm into an aligned hole with at least 3 cm inside (`BRIDGE_GAP`, `BRIDGE_GRIP`): a curved block resting on its apex (Little Stairway, Racecar seat).
- **Pegs:** local +y, collar at the origin. `span: [inner, outer]` gives the end inside the hole (negative) and the free end.
  - MODU has long pegs [-7.5, 7.5], short pegs [-3.5, 3.5], and 4 connector pegs [-7.5, 3.5] used as wheel axles and in the Crawling Arch.
  - The set holds 8 long, 4 connector and 6 short pegs.
- **Animation:** `poseAt(p)` depends on p only, so lowering p plays the same motion backwards. `BuildPlayer` runs removals first, then additions, and lands exactly on 0 and 1.
- **Render loop:** `Viewer` renders on demand. Anything that calls `invalidate()` while a frame is running only asks for one more frame. Before this guard, OrbitControls' change event doubled the rAF loops every turntable frame and froze the page.
- **Studio look:**
  - The floor and the tray mat are unlit (`MeshBasicMaterial`, not tone-mapped), with `shadowCatcher()` layers on top. A lit near-white floor loses its shadows to tone mapping.
  - `LIGHTING` and the colourway swatches were calibrated by sampling rendered pixels against the store photos and then the booklet photos (the owner found the old colours too saturated, Ocean Mint and Deep Blue most). Re-check colours after changing either.
  - **Bevelled profiles** (`src/toys/modu/meshes.ts`): ExtrudeGeometry's bevel shrinks the cap outline, so every convex corner needs a radius above its bevel (`CONVEX`), or it folds into spikes. The base's 1.5 cm step from wing to middle is a ramp for that reason, and the Angle's toe stops at 1.45 to clear the holes at x = 5.
  - The foam is `foamMaterial()` (`src/engine/foam.ts`): satin roughness, a sheen and a bead grain bumped in the shader (the owner found plain matte too flat). `cutHoles()` carries a material's own `onBeforeCompile` over, since `clone()` drops it.
  - **Holes are real openings** (`holes.ts`), not painted decals; the owner rejected the old black dots.
    - `cutHoles()` discards each opening in the block material's shader. `holeLining()` lines it with a tube in the block's colour that darkens with depth, plus a cap.
    - The lining also has a collar just under the surface. The cut is decided once per pixel, so without the collar, antialiasing samples on the far rim show the background through the hollow block.
    - A lining stops short of any other bore it would cross (the side holes cross the vertical ones); lined through, it showed bands and crescents inside the holes.
    - Shadows still treat blocks as solid. Orange marks appear only on the holes the current step uses.

## Authoring builds (`src/toys/modu/builds`)

- Use the `Author` helpers (`src/engine/author.ts`). Faces and their uv are world-aligned: top/bottom take (x, z), left/right take (z, y), front/back take (x, y). `hole()` throws and lists the available holes when a point misses.
- Write steps bottom-up, one action per step, in both TR and EN.
- `tests/builds.test.ts` must pass. It checks:
  - set inventory;
  - every peg, caster and wheel is seated;
  - no part is inside another;
  - pegs don't collide;
  - the blocks are connected;
  - the build stands on the floor;
  - every part arrives onto something already placed.
- A build made of separate pieces (Chair + Table, Table + Stools, Obstacle Course 2, the Catapult's loose arm) is declared in `SEPARATE_PIECES`. The first block of each piece may start in the air.
- A block tilted off the grid (the Slide's base, hinged on pegs in its long sides) is checked against the floor by sampling its shape, not its box.
- Compare the snapshots with the booklet's exploded diagram, especially peg types: long and short pegs have a centred collar, connector pegs an off-centre one.
