// The MODU Dreamer set as a product: parts, contents, colourways and all builds.
import type { Build, Product } from '../../engine/kit'
import { balanceBoard } from './builds/balanceBoard'
import { DREAMER_BUILDS } from './builds/catalog'
import { chairTable } from './builds/chairTable'
import { crawlingArch } from './builds/crawlingArch'
import { littleStairway } from './builds/littleStairway'
import { longRide } from './builds/longRide'
import { swirlyRide } from './builds/swirlyRide'
import { bench } from './builds/bench'
import { stairway } from './builds/stairway'
import { walker } from './builds/walker'
import { seesaw } from './builds/seesaw'
import { racecar } from './builds/racecar'
import { playKitchen } from './builds/playKitchen'
import { slide } from './builds/slide'
import { tableStools } from './builds/tableStools'
import { jumpTower } from './builds/jumpTower'
import { obstacleCourse2 } from './builds/obstacleCourse2'
import { catapult } from './builds/catapult'
import { bigRocker } from './builds/bigRocker'
import { obstacleCourse1 } from './builds/obstacleCourse1'
import { wheelyCart } from './builds/wheelyCart'
import { sackTruck } from './builds/sackTruck'
import { rocker } from './builds/rocker'
import { roller } from './builds/roller'
import { scooterBoard } from './builds/scooterBoard'
import { standUpTower } from './builds/standUpTower'
import { straightRide } from './builds/straightRide'
import { tilter } from './builds/tilter'
import { DREAMER_COLORWAYS } from './colorways'
import { DREAMER_INVENTORY, MODU_PARTS } from './parts'

/** Builds with 3D steps, by catalog id. */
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
  'little-stairway': littleStairway,
  'swirly-ride': swirlyRide,
  'big-rocker': bigRocker,
  'obstacle-course-1': obstacleCourse1,
  'wheely-cart': wheelyCart,
  'sack-truck': sackTruck,
  bench,
  stairway,
  walker,
  seesaw,
  racecar,
  'play-kitchen': playKitchen,
  slide,
  'table-stools': tableStools,
  'jump-tower': jumpTower,
  'obstacle-course-2': obstacleCourse2,
  catapult,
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
