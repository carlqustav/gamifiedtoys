// The MODU Dreamer set as a product: parts, contents, colourways and all builds.
import type { Build, Product } from '../../engine/kit'
import { balanceBoard } from './builds/balanceBoard'
import { DREAMER_BUILDS } from './builds/catalog'
import { chairTable } from './builds/chairTable'
import { crawlingArch } from './builds/crawlingArch'
import { longRide } from './builds/longRide'
import { rocker } from './builds/rocker'
import { roller } from './builds/roller'
import { scooterBoard } from './builds/scooterBoard'
import { standUpTower } from './builds/standUpTower'
import { straightRide } from './builds/straightRide'
import { tilter } from './builds/tilter'
import { DREAMER_COLORWAYS } from './colorways'
import { DREAMER_INVENTORY, MODU_PARTS } from './parts'

/** Builds with 3D steps, by catalog id. The rest of the booklet is listed as "3D soon". */
export const AUTHORED: Readonly<Record<string, () => Build>> = {
  'scooter-board': scooterBoard,
  'balance-board': balanceBoard,
  rocker,
  tilter,
  roller,
  'chair-table': chairTable,
  'stand-up-tower': standUpTower,
  'straight-ride': straightRide,
  'crawling-arch': crawlingArch,
  'long-ride': longRide,
}

export function makeDreamer(): Product {
  return {
    id: 'modu-dreamer',
    name: { tr: 'MODU Dreamer Set', en: 'MODU Dreamer Set' },
    brand: 'MODU',
    partTypes: MODU_PARTS,
    inventory: DREAMER_INVENTORY,
    colorways: DREAMER_COLORWAYS,
    builds: DREAMER_BUILDS.map((meta) => AUTHORED[meta.id]?.() ?? meta),
  }
}
