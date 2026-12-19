// Offscreen renders of finished builds (catalog cards) and single parts
// (step chips). One short-lived WebGL context, released when done.
import {
  Box3 as ThreeBox3,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
  type Texture,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Build, PartType } from './kit'
import type { PartVisual, VisualFactory } from './visuals'
import { LIGHTING } from './Viewer'

const VIEW = new Vector3(0.62, 0.62, 1).normalize()

export class ThumbnailRenderer {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(28, 1, 1, 3000)
  private readonly ground: Mesh
  private readonly sun: DirectionalLight
  private readonly env: Texture
  private readonly width: number
  private readonly height: number

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    r.setPixelRatio(1)
    r.setSize(width, height, false)
    r.setClearColor(0x000000, 0)
    r.toneMapping = NeutralToneMapping
    r.toneMappingExposure = LIGHTING.exposure
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    this.renderer = r

    const pmrem = new PMREMGenerator(r)
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.env
    this.scene.environmentIntensity = LIGHTING.environment
    this.scene.add(new HemisphereLight('#ffffff', '#d9cfc2', LIGHTING.hemisphere))
    const sun = new DirectionalLight('#fff6ea', LIGHTING.sun)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.radius = 4
    sun.shadow.normalBias = 0.6
    this.scene.add(sun, sun.target)
    this.sun = sun

    this.ground = new Mesh(new PlaneGeometry(600, 600), new ShadowMaterial({ opacity: 0.16 }))
    this.ground.rotation.x = -Math.PI / 2
    this.ground.receiveShadow = true
    this.scene.add(this.ground)
  }

  private frame(obj: Group, margin: number): void {
    const box = new ThreeBox3().setFromObject(obj)
    const c = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    const r = size.length() / 2
    const fov = (this.camera.fov * Math.PI) / 180
    const aspect = this.width / this.height
    const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * aspect))
    const dist = (r / Math.sin(fit / 2)) * margin
    this.camera.aspect = aspect
    this.camera.position.copy(c).addScaledVector(VIEW, dist)
    this.camera.near = Math.max(1, dist - r * 2)
    this.camera.far = dist + r * 4
    this.camera.lookAt(c)
    this.camera.updateProjectionMatrix()
    const sc = this.sun.shadow.camera
    const s = Math.max(size.x, size.z, size.y) + 20
    sc.left = -s
    sc.right = s
    sc.top = s
    sc.bottom = -s
    sc.near = 1
    sc.far = 600
    sc.updateProjectionMatrix()
    this.sun.position.set(c.x + 45, 160, c.z + 70)
    this.sun.target.position.set(c.x, 0, c.z)
  }

  private shoot(content: Group, margin: number, ground: boolean): string {
    this.scene.add(content)
    this.ground.visible = ground
    this.frame(content, margin)
    this.renderer.render(this.scene, this.camera)
    const url = this.renderer.domElement.toDataURL('image/png')
    this.scene.remove(content)
    return url
  }

  /** The finished build. */
  build(build: Build, types: Readonly<Record<string, PartType>>, factory: VisualFactory): string {
    const g = new Group()
    const visuals: PartVisual[] = []
    for (const p of build.parts) {
      const v = factory.create(types[p.type])
      v.object.position.set(...p.pose.pos)
      v.object.quaternion.set(...p.pose.quat)
      g.add(v.object)
      visuals.push(v)
    }
    const url = this.shoot(g, 0.86, true)
    for (const v of visuals) v.dispose?.()
    return url
  }

  /** One part, posed to read well as a small icon. */
  part(type: PartType, factory: VisualFactory): string {
    const v = factory.create(type)
    const g = new Group()
    g.add(v.object)
    if (type.kind === 'peg') v.object.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI * 0.3)
    else if (type.kind === 'wheel') v.object.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI * 0.32)
    else v.object.quaternion.copy(new Quaternion())
    const url = this.shoot(g, 0.72, false)
    v.dispose?.()
    return url
  }

  dispose(): void {
    this.ground.geometry.dispose()
    ;(this.ground.material as ShadowMaterial).dispose()
    this.env.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

/** Render many images without blocking the page: one per animation frame. */
export async function renderLater<T>(
  items: readonly T[],
  render: (item: T) => void,
  /** While this says so, the queue waits (a build or game is open), then goes on. */
  paused?: () => boolean,
  cancelled?: () => boolean,
): Promise<void> {
  for (const item of items) {
    do {
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      if (cancelled?.()) return
    } while (paused?.())
    render(item)
  }
}
