// three.js stage: renderer, studio floor, lights, orbit camera. Renders on
// demand: nothing runs while the scene is still, so an open guide costs no
// battery when idle. Toy-agnostic.
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  CircleGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Box3, Vec3 } from './math'

export interface ViewerOptions {
  background?: string
  /** Use ACES instead of Neutral tone mapping. */
  aces?: boolean
}

/** Called every animation frame with the elapsed seconds. Return true to keep animating. */
export type FrameHook = (dt: number) => boolean

interface CameraTween {
  fromPos: Vector3
  fromTarget: Vector3
  toPos: Vector3
  toTarget: Vector3
  t: number
  duration: number
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** Default view direction: from the front-right, above. */
export const VIEW_DIR = new Vector3(0.55, 0.72, 1).normalize()

export class Viewer {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 1, 3000)
  readonly controls: OrbitControls
  readonly floor: Mesh
  readonly sun: DirectionalLight
  private readonly container: HTMLElement
  private readonly resizeObserver: ResizeObserver
  private readonly hooks = new Set<FrameHook>()
  private envTexture: Texture | null = null
  private raf = 0
  /** Inside tick(): invalidate() then only asks for one more frame. */
  private ticking = false
  private wanted = false
  private last = 0
  private tween: CameraTween | null = null
  private disposed = false
  private width = 1
  private height = 1
  /** The studio colour, shared by the background, the fog and the floor. */
  private readonly bg: Color
  private readonly fog: Fog

  constructor(container: HTMLElement, opts: ViewerOptions = {}) {
    this.container = container
    const bg = new Color(opts.background ?? '#f4efe8')
    this.bg = bg

    const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = opts.aces ? ACESFilmicToneMapping : NeutralToneMapping
    renderer.toneMappingExposure = LIGHTING.exposure
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = 'none'
    container.appendChild(renderer.domElement)
    this.renderer = renderer

    const scene = this.scene
    scene.background = bg
    this.fog = new Fog(bg, 420, 1100)
    scene.fog = this.fog

    const pmrem = new PMREMGenerator(renderer)
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    scene.environment = this.envTexture
    scene.environmentIntensity = LIGHTING.environment

    const hemi = new HemisphereLight('#ffffff', '#d9cfc2', LIGHTING.hemisphere)
    scene.add(hemi)

    const sun = new DirectionalLight('#fff6ea', LIGHTING.sun)
    sun.position.set(45, 110, 70)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 6
    sun.shadow.blurSamples = 16
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.6
    const sc = sun.shadow.camera
    sc.left = -110
    sc.right = 110
    sc.top = 110
    sc.bottom = -110
    sc.near = 10
    sc.far = 400
    scene.add(sun, sun.target)
    this.sun = sun

    // Seamless studio floor: unlit and exactly the background colour, with the
    // shadows drawn by a shadow-only layer on top. (A lit near-white floor
    // saturates under tone mapping and swallows its shadows.) Opaque, so parts
    // that come up from below (swirly wheels) stay hidden under it.
    const floorGeo = new CircleGeometry(900, 96).rotateX(-Math.PI / 2)
    const floor = new Mesh(floorGeo, new MeshBasicMaterial({ color: bg, toneMapped: false }))
    floor.name = 'floor'
    const floorShadows = new Mesh(floorGeo, shadowCatcher())
    floorShadows.receiveShadow = true
    floorShadows.name = 'floor-shadows'
    scene.add(floor, floorShadows)
    this.floor = floor

    const controls = new OrbitControls(this.camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.09
    controls.enablePan = false
    controls.minDistance = 40
    controls.maxDistance = 600
    controls.maxPolarAngle = Math.PI * 0.47
    controls.rotateSpeed = 0.8
    controls.addEventListener('change', () => this.invalidate())
    controls.addEventListener('start', () => {
      this.tween = null
      this.invalidate()
    })
    this.controls = controls

    this.camera.position.set(80, 90, 140)
    controls.target.set(0, 10, 0)
    controls.update()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
  }

  /**
   * Change the studio colour (background, fog and floor together), to match
   * the page around the view. Done in place, so a game that takes the fog
   * away and puts it back later gets the new colour too.
   */
  setBackground(color: string): void {
    this.bg.set(color)
    this.fog.color.set(color)
    ;(this.floor.material as MeshBasicMaterial).color.set(color)
    this.invalidate()
  }

  get aspect(): number {
    return this.width / this.height
  }

  /** Register a per-frame hook (animation). Returns an unsubscribe function. */
  addHook(hook: FrameHook): () => void {
    this.hooks.add(hook)
    this.invalidate()
    return () => this.hooks.delete(hook)
  }

  /** Request a frame. Cheap to call many times. */
  invalidate(): void {
    if (this.disposed) return
    // During a frame (e.g. OrbitControls' change event from controls.update),
    // scheduling here as well would start a second loop, and every frame
    // after that would double them. Ask tick() for another frame instead.
    if (this.ticking) {
      this.wanted = true
      return
    }
    if (this.raf) return
    this.raf = requestAnimationFrame((t) => this.tick(t))
  }

  add(...objects: Object3D[]): void {
    this.scene.add(...objects)
    this.invalidate()
  }

  remove(...objects: Object3D[]): void {
    this.scene.remove(...objects)
    this.invalidate()
  }

  /**
   * Camera position and target that fit `box` exactly in view from `dir`
   * (every corner inside the frustum). `margin` > 1 leaves room around it.
   * `turntable` fits the box's whole spin around the vertical axis instead,
   * so an auto-rotating build never leaves the frame.
   */
  fit(box: Box3, dir: Vector3 = VIEW_DIR, margin = 1.1, turntable = false): { pos: Vector3; target: Vector3 } {
    const c = new Vector3(
      (box.min[0] + box.max[0]) / 2,
      (box.min[1] + box.max[1]) / 2,
      (box.min[2] + box.max[2]) / 2,
    )
    const hx = (box.max[0] - box.min[0]) / 2
    const hy = (box.max[1] - box.min[1]) / 2
    const hz = (box.max[2] - box.min[2]) / 2
    const points: Vector3[] = []
    if (turntable) {
      const r = Math.hypot(hx, hz)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        for (const sy of [-1, 1]) points.push(new Vector3(Math.cos(a) * r, sy * hy, Math.sin(a) * r))
      }
    } else {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) points.push(new Vector3(sx * hx, sy * hy, sz * hz))
    }
    const toCam = dir.clone().normalize()
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), toCam).normalize()
    const up = new Vector3().crossVectors(toCam, right).normalize()
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360) / margin
    const tanH = tanV * this.aspect
    // A point p (relative to the target) is in view when its lateral offset
    // fits the frustum at its depth: dist - p·toCam.
    let dist = this.controls.minDistance
    for (const p of points) {
      const depth = p.dot(toCam)
      dist = Math.max(dist, depth + Math.abs(p.dot(right)) / tanH, depth + Math.abs(p.dot(up)) / tanV)
    }
    return { pos: c.clone().addScaledVector(toCam, dist), target: c }
  }

  /** Move the camera to frame `box`, animated unless `instant`. */
  frame(
    box: Box3,
    opts: { dir?: Vector3; margin?: number; turntable?: boolean; instant?: boolean; duration?: number } = {},
  ): void {
    const goal = this.fit(box, opts.dir ?? VIEW_DIR, opts.margin, opts.turntable)
    if (opts.instant) {
      this.tween = null
      this.camera.position.copy(goal.pos)
      this.controls.target.copy(goal.target)
      this.controls.update()
      this.invalidate()
      return
    }
    this.tween = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: goal.pos,
      toTarget: goal.target,
      t: 0,
      duration: opts.duration ?? 0.9,
    }
    this.invalidate()
  }

  /** Look at `target` from the current direction, keeping the distance. */
  setAutoRotate(on: boolean, speed = 1.2): void {
    this.controls.autoRotate = on
    this.controls.autoRotateSpeed = speed
    this.invalidate()
  }

  /** Keep the shadow camera around the content so shadows stay sharp. */
  fitShadow(box: Box3): void {
    const cx = (box.min[0] + box.max[0]) / 2
    const cz = (box.min[2] + box.max[2]) / 2
    const r = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2], box.max[1] - box.min[1]) * 0.75 + 20
    const sun = this.sun
    sun.target.position.set(cx, 0, cz)
    sun.position.set(cx + 45, 110, cz + 70)
    const sc = sun.shadow.camera
    sc.left = -r
    sc.right = r
    sc.top = r
    sc.bottom = -r
    sc.updateProjectionMatrix()
    this.invalidate()
  }

  resize(): void {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    if (w === this.width && h === this.height) return
    this.width = w
    this.height = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.invalidate()
  }

  /** Render one frame now (thumbnails, screenshots). */
  renderNow(): void {
    this.renderer.render(this.scene, this.camera)
  }

  private tick(now: number): void {
    this.raf = 0
    if (this.disposed) return
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60
    let again = false
    this.ticking = true
    this.wanted = false
    try {
      for (const hook of this.hooks) if (hook(dt)) again = true

      if (this.tween) {
        const tw = this.tween
        tw.t = Math.min(1, tw.t + dt / tw.duration)
        const e = easeInOut(tw.t)
        this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e)
        this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
        if (tw.t >= 1) this.tween = null
        again = true
      }
      if (this.controls.update(dt)) again = true

      this.renderer.render(this.scene, this.camera)
    } finally {
      this.ticking = false
    }
    if (again || this.wanted) {
      this.last = now
      this.raf = requestAnimationFrame((t) => this.tick(t))
    } else {
      this.last = 0
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObserver.disconnect()
    this.controls.dispose()
    this.hooks.clear()
    this.scene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) m.geometry.dispose()
      const mat = m.material
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else if (mat) mat.dispose()
    })
    this.envTexture?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

/**
 * Studio lighting, shared with the thumbnails. Calibrated by sampling rendered
 * pixels: a lit Burnt Orange top face comes out near the store photos' colour.
 */
export const LIGHTING = { exposure: 0.8, hemisphere: 1.0, sun: 1.5, environment: 0.45 } as const

export const toVector3 = (v: Vec3): Vector3 => new Vector3(v[0], v[1], v[2])

/** Transparent material that only shows received shadows; lies on top of a coplanar surface. */
export function shadowCatcher(opacity = 0.2): ShadowMaterial {
  return new ShadowMaterial({
    color: '#4a2f17',
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}
