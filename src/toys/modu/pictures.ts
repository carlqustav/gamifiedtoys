// The official photo of each build, cut from MODU's booklet by
// scripts/booklet-pictures.mts: the catalog cards show these instead of a 3D
// render. Inlined into the page by the build. Kept apart from dreamer.ts,
// which scripts and tests load in Node.
const files = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })

export const DREAMER_PICTURES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice('./pictures/'.length, -'.webp'.length), url]),
)
