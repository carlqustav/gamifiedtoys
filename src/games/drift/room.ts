// three.js meshes for a generated living room: parquet floor, low cut-away
// walls, furniture, the cushions and toys lining the track, the start line,
// and the skid marks the car leaves. Everything is procedural (boxes,
// cylinders, canvas textures), so the room costs nothing to download.
//
// Track space is 2D (x, y) with y up the screen; the world is x right, +y up,
// so a track point (x, y) sits at world (x, h, -y) and a 2D angle a is a
// rotation of a about world +y.
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { pointAt, rng, type EdgeItem, type FloorArrow, type Prop, type Track } from './track'

const WALL_H = 46
const WALL_T = 12

const FABRIC = ['#6f8f7c', '#8b7aa6', '#c47a55', '#5d7c9c', '#b79a5b']
const CUSHION = ['#eaa4a0', '#f2c6a2', '#a9c9e2', '#c9b9e2', '#efd98f', '#b8d8b0']
const BOOK = ['#9b3d3d', '#2f4f7a', '#3d6b4a', '#c89a3a', '#6b4a7a', '#d0d0c8']
const BLOCK = ['#e2553f', '#f2c14e', '#4a78b5', '#5aa36a', '#f08a3c']
const RUG = [
  ['#e9d7c1', '#c9774f'],
  ['#dfe6e2', '#6f8f7c'],
  ['#efe0d0', '#5d7c9c'],
  ['#f1e4c8', '#b0653f'],
]

const pick = <T,>(list: readonly T[], tint: number): T => list[Math.min(list.length - 1, Math.floor(tint * list.length))]

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function texture(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Oak parquet: planks of random lengths with slightly varied tones. */
function parquet(seed: number): CanvasTexture {
  const r = rng(seed ^ 0x5a5a)
  const [c, g] = canvas(512, 512)
  const plankW = 512 / 8
  // The texture repeats, so each row of planks must wrap round: a plank that
  // runs off the right edge carries on, same colour and grain, at the left.
  const plank = (x: number, top: number, len: number, colour: string, grain: readonly number[]) => {
    g.fillStyle = colour
    g.fillRect(x, top, len, plankW)
    g.globalAlpha = 0.08
    g.strokeStyle = '#6b4526'
    for (let k = 0; k < grain.length; k += 4) {
      const y = top + 6 + grain[k] * (plankW - 12)
      g.beginPath()
      g.moveTo(x, y)
      g.bezierCurveTo(x + len * 0.3, y + (grain[k + 1] - 0.5) * 8, x + len * 0.7, y + (grain[k + 2] - 0.5) * 8, x + len, y)
      g.lineWidth = 1 + grain[k + 3] * 2
      g.stroke()
    }
    g.globalAlpha = 1
    g.fillStyle = 'rgba(80, 50, 25, 0.35)'
    g.fillRect(x, top, 2, plankW)
  }
  for (let row = 0; row < 8; row++) {
    const top = row * plankW
    const start = r() * 512
    let x = start
    while (x < start + 512) {
      // The last plank of the row ends exactly where the first one began.
      let len = 220 + r() * 260
      if (start + 512 - (x + len) < 120) len = start + 512 - x
      const colour = `hsl(${30 + r() * 6}, ${42 + r() * 10}%, ${62 + r() * 8}%)`
      const grain = Array.from({ length: 20 }, () => r())
      plank(x, top, len, colour, grain)
      plank(x - 512, top, len, colour, grain)
      x += len
    }
    g.fillStyle = 'rgba(80, 50, 25, 0.3)'
    g.fillRect(0, row * plankW, 512, 2)
  }
  const t = texture(c)
  t.wrapS = RepeatWrapping
  t.wrapT = RepeatWrapping
  return t
}

function rugTexture(tint: number, seed: number): CanvasTexture {
  const [base, accent] = pick(RUG, tint)
  const r = rng(seed)
  const [c, g] = canvas(256, 160)
  g.fillStyle = base
  g.fillRect(0, 0, 256, 160)
  g.strokeStyle = accent
  g.lineWidth = 8
  g.strokeRect(12, 12, 232, 136)
  g.lineWidth = 3
  g.strokeRect(26, 26, 204, 108)
  g.fillStyle = accent
  g.globalAlpha = 0.55
  const style = Math.floor(r() * 2)
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const x = 52 + i * 30
      const y = 52 + j * 28
      g.beginPath()
      if (style === 0) g.arc(x, y, 6, 0, Math.PI * 2)
      else {
        g.moveTo(x, y - 8)
        g.lineTo(x + 8, y)
        g.lineTo(x, y + 8)
        g.lineTo(x - 8, y)
      }
      g.fill()
    }
  return texture(c)
}

function checkers(): CanvasTexture {
  const [c, g] = canvas(64, 512)
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 16; j++) {
      g.fillStyle = (i + j) % 2 ? '#26211d' : '#f7f2ea'
      g.fillRect(i * 32, j * 32, 32, 32)
    }
  return texture(c)
}

const PAPER = ['#fbf8f0', '#fff6c9', '#fde0e4', '#dcecf7', '#fbf8f0']
const CRAYON = ['#e2453a', '#2f6fd0', '#2f9a4a', '#f08a1c', '#8a4fc2']

/**
 * A sheet of paper with an arrow on it, drawn the way a child draws with a
 * crayon: a wobbly shaft gone over a few times, and a head of two strokes.
 * The arrow runs along the canvas's +x; canvas top is the left of the race.
 */
function arrowPaper(a: FloorArrow, seed: number): CanvasTexture {
  const r = rng(seed)
  const W = 256
  const H = Math.round((W * a.d) / a.w)
  const [c, g] = canvas(W, H)
  g.fillStyle = pick(PAPER, a.tint)
  g.fillRect(0, 0, W, H)
  // A soft fold line and a darker edge, so it reads as paper.
  g.fillStyle = 'rgba(120, 100, 70, 0.06)'
  g.fillRect(W / 2 - 1, 0, 2, H)
  g.strokeStyle = 'rgba(120, 100, 70, 0.25)'
  g.lineWidth = 2
  g.strokeRect(1, 1, W - 2, H - 2)

  const ink = pick(CRAYON, (a.tint * 7.31) % 1)
  // The shaft as a list of points.
  const pts: [number, number][] = []
  const cy = H / 2
  const bend = a.kind === 'left' ? -1 : a.kind === 'right' ? 1 : 0
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    const x = 34 + u * (W - 80)
    // A turning arrow curves up (left) or down (right) towards its tip.
    const y = cy + bend * Math.pow(u, 2.2) * H * 0.34 + Math.sin(u * 9 + r() * 2) * 2.5
    pts.push([x, y])
  }
  const tip = pts[pts.length - 1]
  const prev = pts[pts.length - 4]
  const dir = Math.atan2(tip[1] - prev[1], tip[0] - prev[0])
  const head = (side: number): [number, number] => {
    const ang = dir + Math.PI + side * (0.62 + r() * 0.15)
    const len = 34 + r() * 8
    return [tip[0] + Math.cos(ang) * len, tip[1] + Math.sin(ang) * len]
  }
  const h1 = head(1)
  const h2 = head(-1)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.strokeStyle = ink
  // Several light passes, each a little off: crayon, not marker.
  for (let pass = 0; pass < 4; pass++) {
    g.globalAlpha = 0.45
    g.lineWidth = 9 + r() * 4
    const j = () => (r() - 0.5) * 4
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + j(), y + j()) : g.moveTo(x + j(), y + j())))
    g.stroke()
    g.beginPath()
    g.moveTo(h1[0] + j(), h1[1] + j())
    g.lineTo(tip[0] + j(), tip[1] + j())
    g.lineTo(h2[0] + j(), h2[1] + j())
    g.stroke()
  }
  // Waxy grain: specks of paper showing through the strokes.
  g.globalAlpha = 1
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 260; i++) {
    g.fillStyle = 'rgba(0, 0, 0, 0.5)'
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1)
  }
  g.globalCompositeOperation = 'destination-over'
  g.fillStyle = pick(PAPER, a.tint)
  g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'source-over'
  // Sometimes a little sun or a heart in a corner.
  const doodle = r()
  if (doodle < 0.45) {
    const x = r() < 0.5 ? 26 : W - 26
    const y = r() < 0.5 ? 22 : H - 22
    g.strokeStyle = pick(CRAYON, (a.tint * 3.7 + 0.5) % 1)
    g.globalAlpha = 0.6
    g.lineWidth = 3
    if (doodle < 0.25) {
      g.beginPath()
      g.arc(x, y, 8, 0, Math.PI * 2)
      g.stroke()
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2
        g.beginPath()
        g.moveTo(x + Math.cos(ang) * 11, y + Math.sin(ang) * 11)
        g.lineTo(x + Math.cos(ang) * 16, y + Math.sin(ang) * 16)
        g.stroke()
      }
    } else {
      g.beginPath()
      g.moveTo(x, y + 8)
      g.bezierCurveTo(x - 14, y - 2, x - 7, y - 12, x, y - 4)
      g.bezierCurveTo(x + 7, y - 12, x + 14, y - 2, x, y + 8)
      g.stroke()
    }
    g.globalAlpha = 1
  }
  return texture(c)
}

/** Owns the room's meshes, materials and textures. */
export class Room {
  readonly group = new Group()
  private readonly materials = new Map<string, Material>()
  private readonly textures: Texture[] = []
  private readonly skids: InstancedMesh
  private skidNext = 0
  private skidCount = 0
  readonly track: Track

  constructor(track: Track) {
    this.track = track
    this.group.name = 'drift-room'
    this.floor()
    this.walls()
    for (const p of track.props) this.prop(p)
    this.edges(track.edges)
    this.arrows(track.arrows)
    this.startLine()
    this.skids = this.skidMarks()
  }

  private mat(key: string, make: () => Material): Material {
    let m = this.materials.get(key)
    if (!m) {
      m = make()
      this.materials.set(key, m)
    }
    return m
  }

  private solid(color: string, roughness = 0.85): Material {
    return this.mat(`s:${color}:${roughness}`, () => new MeshStandardMaterial({ color, roughness }))
  }

  private mesh(geo: BufferGeometry, mat: Material, parent: Object3D, x = 0, y = 0, z = 0): Mesh {
    const m = new Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  private floor(): void {
    const { w, d } = this.track.room
    const tex = parquet(this.track.seed)
    tex.repeat.set(w / 160, d / 160)
    this.textures.push(tex)
    const floor = new Mesh(
      new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      this.mat('floor', () => new MeshStandardMaterial({ map: tex, roughness: 0.7 })),
    )
    floor.receiveShadow = true
    floor.name = 'drift-floor'
    this.group.add(floor)
  }

  private walls(): void {
    const { w, d } = this.track.room
    const wall = this.solid('#efe4d6', 0.95)
    const cap = this.solid('#c9b49a', 0.8)
    const sides: [number, number, number, number][] = [
      [0, -d / 2 + WALL_T / 2, w, WALL_T],
      [0, d / 2 - WALL_T / 2, w, WALL_T],
      [-w / 2 + WALL_T / 2, 0, WALL_T, d - 2 * WALL_T],
      [w / 2 - WALL_T / 2, 0, WALL_T, d - 2 * WALL_T],
    ]
    for (const [x, y, sx, sz] of sides) {
      this.mesh(new BoxGeometry(sx, WALL_H, sz), wall, this.group, x, WALL_H / 2, -y)
      this.mesh(new BoxGeometry(sx + 0.4, 2, sz + 0.4), cap, this.group, x, WALL_H + 1, -y)
    }
  }

  /** A prop's own group: local x along its width, local -z its front (track +y). */
  private place(p: { x: number; y: number; rot: number }): Group {
    const g = new Group()
    g.position.set(p.x, 0, -p.y)
    g.rotation.y = p.rot
    this.group.add(g)
    return g
  }

  private prop(p: Prop): void {
    const g = this.place(p)
    const { w, d } = p
    const rb = (sx: number, sy: number, sz: number, r: number) => new RoundedBoxGeometry(sx, sy, sz, 2, r)
    switch (p.kind) {
      case 'sofa':
      case 'armchair': {
        const fabric = this.solid(pick(FABRIC, p.tint))
        const arm = 18
        this.mesh(rb(w, 38, d, 5), fabric, g, 0, 19, 0)
        this.mesh(rb(w - 4, 46, 20, 7), fabric, g, 0, 52, d / 2 - 10)
        for (const s of [-1, 1]) this.mesh(rb(arm, 58, d, 7), fabric, g, s * (w / 2 - arm / 2), 29, 0)
        const seats = p.kind === 'sofa' ? (w > 215 ? 3 : 2) : 1
        const sw = (w - 2 * arm) / seats
        const cushion = this.solid(new Color(pick(FABRIC, p.tint)).offsetHSL(0, -0.05, 0.06).getStyle())
        for (let i = 0; i < seats; i++)
          this.mesh(rb(sw - 3, 12, d - 24, 5), cushion, g, -w / 2 + arm + sw * (i + 0.5), 44, -10)
        if (p.kind === 'sofa') {
          const pillow = this.solid(pick(CUSHION, (p.tint * 7) % 1))
          for (const s of [-1, 1]) {
            const m = this.mesh(rb(36, 34, 12, 6), pillow, g, s * (w / 2 - arm - 26), 62, d / 2 - 26)
            m.rotation.x = -0.3
            m.rotation.z = s * 0.12
          }
        }
        break
      }
      case 'tv': {
        const wood = this.solid('#8a6142', 0.7)
        this.mesh(rb(w, 44, d, 2), wood, g, 0, 22, 0)
        const screen = this.solid('#1c1e22', 0.35)
        const sw = Math.min(w * 0.85, 130)
        this.mesh(rb(sw, 70, 5, 1.5), screen, g, 0, 44 + 42, d / 2 - 10)
        this.mesh(new BoxGeometry(30, 8, 18), screen, g, 0, 48, d / 2 - 12)
        break
      }
      case 'shelf': {
        const wood = this.solid('#a8794f', 0.75)
        this.mesh(rb(w, 80, d, 1.5), wood, g, 0, 40, 0)
        const r = rng(Math.floor(p.tint * 1e6))
        let x = -w / 2 + 8
        while (x < w / 2 - 30) {
          const bw = 4 + r() * 4
          const bh = 18 + r() * 10
          this.mesh(new BoxGeometry(bw, bh, d * 0.6), this.solid(pick(BOOK, r())), g, x + bw / 2, 80 + bh / 2, 2)
          x += bw + 0.6
          if (r() < 0.12) x += 10
        }
        this.potPlant(g, w / 2 - 14, 80, 9)
        break
      }
      case 'plant':
        this.potPlant(g, 0, 0, w / 2)
        break
      case 'lamp': {
        const metal = this.solid('#3b3632', 0.5)
        this.mesh(new CylinderGeometry(14, 15, 3, 24), metal, g, 0, 1.5, 0)
        this.mesh(new CylinderGeometry(1.4, 1.4, 150, 10), metal, g, 0, 76, 0)
        const shade = this.mat('lampshade', () => new MeshStandardMaterial({ color: '#f6ecd6', roughness: 0.9, emissive: '#fff2cf', emissiveIntensity: 0.35 }))
        this.mesh(new CylinderGeometry(16, 22, 26, 28, 1, true), shade, g, 0, 160, 0)
        break
      }
      case 'coffeeTable': {
        const top = this.solid('#b98a5e', 0.55)
        const legs = this.solid('#7a5638', 0.6)
        this.mesh(rb(w, 5, d, 2), top, g, 0, 40, 0)
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) this.mesh(new CylinderGeometry(2.2, 1.6, 38, 10), legs, g, sx * (w / 2 - 7), 19, sz * (d / 2 - 7))
        // A cup and a book on the table.
        this.mesh(new CylinderGeometry(4, 3.4, 9, 16), this.solid('#f4efe6', 0.4), g, w * 0.22, 47, -d * 0.1)
        this.mesh(new BoxGeometry(24, 3, 17), this.solid(pick(BOOK, p.tint)), g, -w * 0.18, 44, 2).rotation.y = 0.3
        break
      }
      case 'rug': {
        const tex = rugTexture(p.tint, Math.floor(p.tint * 1e6))
        this.textures.push(tex)
        const rug = new Mesh(
          new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
          new MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        )
        this.materials.set(`rug:${this.materials.size}`, rug.material as Material)
        rug.position.y = 0.4
        rug.receiveShadow = true
        g.add(rug)
        break
      }
      case 'pouf': {
        const m = this.mesh(new CylinderGeometry(w / 2, w / 2, 36, 28), this.solid('#d9a441', 0.95), g, 0, 18, 0)
        m.scale.set(1, 1, d / w)
        break
      }
      case 'toyBox': {
        const box = this.solid('#4a78b5', 0.6)
        this.mesh(rb(w, 34, d, 2), box, g, 0, 17, 0)
        this.mesh(rb(w + 3, 5, d + 3, 2), this.solid('#f2c14e', 0.6), g, 0, 36, 0)
        break
      }
      case 'ball': {
        const ball = this.mat(`ball:${p.tint < 0.5}`, () => new MeshStandardMaterial({ color: p.tint < 0.5 ? '#e2553f' : '#4a9fd8', roughness: 0.35 }))
        this.mesh(new SphereGeometry(w / 2, 24, 16), ball, g, 0, w / 2, 0)
        break
      }
    }
  }

  private potPlant(g: Group, x: number, y: number, r: number): void {
    this.mesh(new CylinderGeometry(r * 0.75, r * 0.6, r * 1.3, 20), this.solid('#c8734f', 0.8), g, x, y + r * 0.65, 0)
    const leaf = this.mat('leaf', () => new MeshStandardMaterial({ color: '#4f8a4a', roughness: 0.8, flatShading: true }))
    const geo = new IcosahedronGeometry(r * 0.9, 0)
    for (const [dx, dy, dz, s] of [
      [0, 1.9, 0, 1.15],
      [0.55, 1.5, 0.2, 0.85],
      [-0.5, 1.6, -0.25, 0.8],
      [0.1, 2.5, -0.1, 0.7],
    ]) {
      const m = this.mesh(geo, leaf, g, x + dx * r, y + dy * r, dz * r)
      m.scale.setScalar(s)
      m.rotation.set(dx * 2, dy, dz * 3)
    }
  }

  /** The cushions, books and toy blocks along the corridor: one instanced mesh per kind. */
  private edges(items: readonly EdgeItem[]): void {
    const kinds: Record<EdgeItem['kind'], { geo: BufferGeometry; colors: readonly string[] }> = {
      cushion: { geo: new RoundedBoxGeometry(1, 1, 1, 3, 0.3), colors: CUSHION },
      books: { geo: new BoxGeometry(1, 1, 1), colors: BOOK },
      block: { geo: new RoundedBoxGeometry(1, 1, 1, 2, 0.12), colors: BLOCK },
    }
    const m = new Matrix4()
    const q = new Quaternion()
    const up = new Vector3(0, 1, 0)
    for (const kind of Object.keys(kinds) as EdgeItem['kind'][]) {
      const list = items.filter((e) => e.kind === kind)
      if (!list.length) {
        kinds[kind].geo.dispose()
        continue
      }
      const mat = new MeshStandardMaterial({ roughness: kind === 'block' ? 0.45 : 0.9 })
      this.materials.set(`edge:${kind}`, mat)
      // Book stacks are drawn as two or three books each.
      const per = kind === 'books' ? 3 : 1
      const mesh = new InstancedMesh(kinds[kind].geo, mat, list.length * per)
      let n = 0
      const color = new Color()
      for (const e of list) {
        if (kind === 'books') {
          const r = rng(Math.floor(e.tint * 1e6))
          let y = 0
          const layers = 2 + Math.floor(r() * 2)
          for (let i = 0; i < per; i++) {
            if (i >= layers) {
              m.makeScale(0, 0, 0)
              mesh.setMatrixAt(n, m)
              mesh.setColorAt(n++, color)
              continue
            }
            const h = 3 + r() * 2.5
            q.setFromAxisAngle(up, e.rot + (r() - 0.5) * 0.3)
            m.compose(new Vector3(e.x, y + h / 2, -e.y), q, new Vector3(e.w * (0.85 + r() * 0.2), h, e.d * (0.85 + r() * 0.2)))
            mesh.setMatrixAt(n, m)
            mesh.setColorAt(n++, color.set(pick(BOOK, r())))
            y += h
          }
        } else {
          q.setFromAxisAngle(up, e.rot)
          m.compose(new Vector3(e.x, e.h / 2, -e.y), q, new Vector3(e.w, e.h, e.d))
          mesh.setMatrixAt(n, m)
          mesh.setColorAt(n++, color.set(pick(kinds[kind].colors, e.tint)))
        }
      }
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.name = `drift-edge-${kind}`
      this.group.add(mesh)
    }
  }

  /** The kids' arrow drawings, flat on the floor; the car drives over them. */
  private arrows(list: readonly FloorArrow[]): void {
    list.forEach((a, i) => {
      const tex = arrowPaper(a, this.track.seed * 31 + i)
      this.textures.push(tex)
      const mat = new MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      this.materials.set(`arrow:${i}`, mat)
      const m = new Mesh(new PlaneGeometry(a.w, a.d).rotateX(-Math.PI / 2), mat)
      // A hair apart in height, in case two sheets ever overlap.
      m.position.set(a.x, 0.3 + (i % 4) * 0.04, -a.y)
      m.rotation.y = a.rot
      m.receiveShadow = true
      m.name = 'drift-arrow'
      this.group.add(m)
    })
  }

  private startLine(): void {
    const { p, t } = pointAt(this.track, 0)
    const tex = checkers()
    this.textures.push(tex)
    const mat = new MeshStandardMaterial({ map: tex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    this.materials.set('start', mat)
    const line = new Mesh(new PlaneGeometry(16, 2 * this.track.halfWidth).rotateX(-Math.PI / 2), mat)
    line.position.set(p[0], 0.5, -p[1])
    line.rotation.y = Math.atan2(t[1], t[0])
    line.receiveShadow = true
    line.name = 'drift-start'
    this.group.add(line)
  }

  private skidMarks(): InstancedMesh {
    const mat = new MeshBasicMaterial({
      color: '#4a2f1c',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
    this.materials.set('skid', mat)
    const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, 900)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.name = 'drift-skids'
    this.group.add(mesh)
    return mesh
  }

  /** Leave a skid mark at world (x, z), `length` cm long, pointing along `angle` (world rotation about +y). */
  skid(x: number, z: number, angle: number, length: number): void {
    const m = new Matrix4().compose(
      new Vector3(x, 0.6, z),
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle),
      new Vector3(length, 1, 2.4),
    )
    this.skids.setMatrixAt(this.skidNext, m)
    this.skidNext = (this.skidNext + 1) % this.skids.instanceMatrix.count
    this.skidCount = Math.min(this.skidCount + 1, this.skids.instanceMatrix.count)
    this.skids.count = this.skidCount
    this.skids.instanceMatrix.needsUpdate = true
  }

  dispose(): void {
    this.group.removeFromParent()
    const geos = new Set<BufferGeometry>()
    this.group.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) geos.add(m.geometry)
      if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose()
    })
    for (const g of geos) g.dispose()
    for (const m of this.materials.values()) m.dispose()
    for (const t of this.textures) t.dispose()
    this.materials.clear()
  }
}
