import * as T from 'three'
import { Station } from './station.ts'
import { People } from './people.ts'
import { makeWorld } from './world.ts'
import type { WorldFrame } from './world.ts'
import type { Journey, Shot } from './journey.ts'
import { clamp, smooth, mix } from './journey.ts'
import { Builder, randomPaint } from './stationKit.ts'
import { networkHeight, networkWalkable } from './navigation.ts'

type Pose = [number, number, number, number, number, number, number]
function pose(shot: Shot | 'menu', w: WorldFrame, mobile: boolean): Pose {
  const t = w.time,
    p = w.player,
    a = Math.sin(t * 0.23)
  if (w.network && shot !== 'cake') {
    const east = smooth((p.x - 22) / 9)
    const bus = w.vehicle === 'bus' ? smooth((p.z - 5) / 8) : 0
    if (bus && (w.prop === 'queue' || w.prop === 'lastSeat') && p.z > 12 && Math.abs(p.x - 37) < 3.5) {
      // Look over the queue toward the doors when negotiating with the driver.
      return [32.6, 12.15, 7.15, 37.2, 8.15, 16.65, mobile ? 57 : 46]
    }
    const wide = shot === 'wide' || shot === 'train'
    const ox = mix(p.x + 1.6, Math.min(p.x, 37) - 1.5, east)
    return [
      ox + bus * 9,
      p.y + 5.8 + bus * 6.6,
      p.z + 10.7 - bus * 5,
      p.x - (wide ? 3 : 0),
      p.y + 1.46,
      p.z - 1.6 + bus * 2.9,
      mobile ? 57 : wide ? 49 : 44,
    ]
  }
  switch (shot) {
    case 'menu':
      return mobile
        ? [7.2, 3.38, 11.9, 2.7, 0.98, 0.65, 49]
        : [7.76 + a * 0.21, 3.06 + 0.045 * a, 9.86, 0.28, 1.9, 0.24, 42]
    case 'platform': {
      const px = p.x * 0.91
      const x = px > 5 && px < 10 ? -1.6 : 1.75
      const d = Math.min(1, Math.abs(p.x - 8) / 4)
      return [px + x * d, 5.25 + 0.13 * p.z, 10.8 + p.z * 0.61, px, 1.56, 1 + p.z * 0.28, mobile ? 56 : 43]
    }
    case 'train':
      return [5 + a * 0.55, 3.7, 11.75, -0.5, 1.87, -0.84, 42]
    case 'speaker':
      return [-0.27, 2.68 + a * 0.4, 7.88, -1.92, 1.7, 2.44, 40]
    case 'board':
      return [-2.32 + 0.25 * a, 3.31, 7.47, -4.5, 3.16, 1.7, mobile ? 74 : 37]
    case 'worker':
      return [4.41, 1.42, 5.56, 3.45, 0.9, 2.1, 43]
    case 'watch':
      return [-0.65, 1.95, 6.45, -2.16, 1.15, 2.78, 34]
    case 'wide':
      return [5.26, 3.7, 11.2, 0.26, 1.81, -0.43, 43]
    case 'arrival':
      return [4.93, 2.58, 8.48, 0.78, 1.56, 0.04, 41]
    case 'fog':
      return [2.28, 1.92, 7.76, 0.75, 1.47, 0.16, 39]
    case 'driver':
      return [4.8, 2.4, 2.6, 5.03, 1.6, -0.83, 35]
    case 'cake': {
      const side = p.x > 11 ? -1 : 1
      return [p.x + 0.1 * side, 1.62, p.z + 3.68, p.x + side * 0.7, 1.1, p.z + 0.22, mobile ? 54 : 36]
    }
    case 'bench':
      return [-3.88 + 1.93 * Math.sin(t * 0.28), 1.81 + 1.8 * (1 - Math.abs(a)), 10.4, -5, 1.37, 4.96, 41]
    case 'lift':
      return [7.71, 2.48, 10.54, 8, 1.54, 4.74, 42]
    case 'swiss':
      return [6.67, 4.74, 11.41, 3.93, 2.34, -2.9, 52]
    case 'interior':
      return [2.84 + 0.18 * a, 1.53 + 0.016 * Math.sin(t * 6), -1.96, -0.41, 1.13, -1.78, 53]
    case 'seat':
      return [-0.02, 1.58 + 0.012 * Math.sin(6 * t), -2.31, -2.16, 1.11, -0.98, 53]
    case 'window':
      return [2.16 + a * 0.07, 1.58, -2.35, 2.12, 1.16, -0.81, 58]
    case 'road':
      return [1.18, 5.96, 12.76, 0.04, 1.27, 0.25, 45]
    case 'birds': {
      const flight = Math.max(0, t - 4.28)
      return [1.4, 1.2, 5.1, -1.87 * flight, 0.4 + 2.03 * flight, 2.4 - 2.85 * flight, 39]
    }
    case 'bag':
      return [-8.16 + t * 2.45, 3.45, 2.72, -8.4 + t * 2.45, 0.56, 1.18, 46]
  }
}

export class Scene {
  renderer: T.WebGLRenderer
  camera = new T.PerspectiveCamera(42, 1, 0.04, 180)
  scene = new T.Scene()
  station: Station
  people: People
  home = makeWorld()
  private sun = new T.DirectionalLight('#fff0d6', 2.45)
  private sky = new T.HemisphereLight('#fff6ef', '#ffdeb7', 1.73)
  private fog = new T.FogExp2('#ffecd8', 0.022)
  private look = new T.Vector3()
  private pos = new T.Vector3()
  private target = new T.Vector3()
  private clouds: T.Group
  private gradient: T.ShaderMaterial
  private lastTravel = false
  private network = false
  private slowFrames = 0
  private ready = false
  private prev = ''
  private ray = new T.Raycaster()
  private ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private stars: T.Points
  private flakes: T.Points
  private low = false
  private lastShadow = 0
  private readonly daylight = new T.Color('#ffefdf')
  private readonly night = new T.Color('#63869d')
  private readonly mist = new T.Color()
  constructor(canvas: HTMLCanvasElement) {
    const view = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    view.shadowMap.enabled = true
    view.shadowMap.type = T.PCFSoftShadowMap
    view.shadowMap.autoUpdate = false
    const light = this.sun
    light.castShadow = true
    light.position.set(9, 14, 7)
    Object.assign(light.shadow.camera, { left: -19, right: 19, top: 15, bottom: -15, near: 0.5, far: 48 })
    light.shadow.mapSize.set(1536, 1536)
    light.shadow.normalBias = 0.021
    light.shadow.bias = -0.00015
    light.shadow.radius = 3
    this.scene.fog = this.fog
    this.scene.add(light, light.target, this.sky)
    const fill = new T.DirectionalLight('#bdd6ff', 0.68)
    fill.position.set(-11, 5, -5)
    this.scene.add(fill)
    this.gradient = new T.ShaderMaterial({
      uniforms: { low: { value: new T.Color('#fff5d5') }, high: { value: new T.Color('#4aa5e2') } },
      vertexShader:
        'varying vec3 v; void main(){v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 v;
        uniform vec3 high,low;
        void main(){vec3 dir=normalize(v);
        float h=pow(max(0.,dir.y*2.7+.05),.56);
        gl_FragColor=vec4(mix(low,high,min(1.,h)),1.);
        #include <colorspace_fragment>
        }`,
      side: T.BackSide,
      depthWrite: false,
    })
    this.scene.add(new T.Mesh(new T.SphereGeometry(124, 48, 32), this.gradient))
    const clouds = new Builder(this.scene, false, true)
    const random = randomPaint(3456)
    for (let i = 0; i < 22; i++) {
      const x = random() * 157 - 86,
        y = random() * 15 + 10,
        z = -59 + random() * 11
      for (let j = 0; j < 7; j++) {
        clouds.crown(
          x + j * 1.52,
          y + random() * 1.23,
          z,
          3 + random() * 6,
          1.58 + random() * 2.46,
          4.8,
          '#fffae9',
        )
      }
    }
    this.clouds = clouds.finish()
    function dust(n: number, size: number, sky: boolean) {
      const points = []
      for (let i = 0; i < n; i++)
        points.push(
          new T.Vector3(
            (random() - 0.5) * (sky ? 160 : 26),
            random() * (sky ? 40 : 10),
            sky ? -64 : random() * 16 - 7,
          ),
        )
      return new T.Points(
        new T.BufferGeometry().setFromPoints(points),
        new T.PointsMaterial({ color: 0xffffff, size, fog: !sky, transparent: true, opacity: 0.8 }),
      )
    }
    this.stars = dust(530, 0.11, true)
    this.flakes = dust(900, 0.045, false)
    this.scene.add(this.stars, this.flakes)
    this.station = new Station(this.scene)
    this.people = new People(this.scene)
    this.home.menu = true
    Object.assign(this.home.player, { x: 4.15, z: 3.29, yaw: 0.77 })
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, this.low ? 1 : 1.45, Math.sqrt((this.low ? 800000 : 1730000) / (w * h))),
    )
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.ready = false
  }
  quality(low: boolean) {
    if (low !== this.low) {
      this.low = low
      this.resize()
    }
  }
  project(x: number, y: number, z: number) {
    const v = this.target.set(x, y, z).project(this.camera)
    return { x: ((v.x + 1) * innerWidth) / 2, y: ((1 - v.y) * innerHeight) / 2 }
  }
  point(x: number, y: number) {
    this.ray.setFromCamera(new T.Vector2((x * 2) / innerWidth - 1, 1 - (y * 2) / innerHeight), this.camera)
    if (this.network) {
      // Intersect the actual walk surfaces, including both sloping approaches.
      const { origin: o, direction: d } = this.ray.ray
      let best = Infinity,
        point: T.Vector3 | null = null
      for (const [slope, offset] of [
        [0, 0],
        [0, 6.8],
        [6.8 / 14, (-17 * 6.8) / 14],
        [-0.4, -6.8],
      ]) {
        const t = (offset + slope * o.x - o.y) / (d.y - slope * d.x)
        if (t <= 0 || t >= best) continue
        const hit = this.ray.ray.at(t, new T.Vector3())
        if (Math.abs(networkHeight(hit.x, hit.z) - hit.y) < 0.06 && networkWalkable(hit)) {
          point = hit
          best = t
        }
      }
      if (point) return point
      return this.ray.ray.intersectPlane(
        new T.Plane(this.ground.normal, -networkHeight(this.look.x, this.look.z)),
        new T.Vector3(),
      )
    }
    return this.ray.ray.intersectPlane(this.ground, new T.Vector3())
  }
  private atmosphere(w: WorldFrame, g: Journey | null) {
    const night = w.ghost
    const dark = night ? 1 : w.age > 0 && w.age < 1 ? 0.44 * (1 + Math.cos(w.time * 3.07)) : 0
    const winter = w.season === 'winter'
    const fog = g?.fog ?? 0
    this.mist.copy(this.daylight).lerp(this.night, dark)
    if (winter) this.mist.lerp(new T.Color('#d9f6ff'), 0.64)
    this.fog.color.copy(this.mist)
    this.fog.density = (w.network ? 0.023 : 0.016) + Math.pow(fog, 1.56) * 0.31
    this.clouds.position.z = w.network ? -65 : 0
    this.gradient.uniforms.low.value.copy(this.mist)
    this.gradient.uniforms.high.value
      .set(night ? '#071931' : winter ? '#97c6df' : '#338fe0')
      .multiplyScalar(1 - 0.8 * dark)
    this.clouds.visible = !night
    this.clouds.position.x = Math.sin(w.time * 0.037) * 5
    this.stars.visible = night
    this.flakes.visible = winter
    if (winter) {
      this.flakes.position.y = -1 - ((w.time * 2.3) % 3)
      this.flakes.position.x = Math.cos(w.time * 1.56)
    }
    this.sky.intensity = mix(w.travel ? 2.54 : 1.58, w.travel ? 1.83 : 1.08, dark)
    this.sky.color.set(night ? '#8ebeff' : '#def0ff')
    this.sky.groundColor.set(night ? '#63829c' : '#ffe6d4')
    this.sun.color.set(night ? '#acd6ff' : winter ? '#e4faff' : '#ffedcb')
    this.sun.intensity = mix(w.swiss ? 2.68 : 2.33, 0.55, dark)
    if (w.age > 0 && w.age < 1) this.sun.position.set(12 * Math.cos(w.time * 2.1), 12, 8)
    else this.sun.position.set(9, 14, 7)
    if (w.network) {
      this.sun.target.position.set(Math.round(w.player.x / 5) * 5, w.player.y, Math.round(w.player.z / 5) * 5)
      this.sun.position.add(this.sun.target.position)
    } else this.sun.target.position.set(0, 0, 0)
  }
  render(g: Journey | null, dt: number, homeTime: number) {
    this.home.time = homeTime
    const w = g?.world ?? this.home
    this.network = w.network
    if (dt > 0.045) this.slowFrames++
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    if (
      this.slowFrames === 25 &&
      !this.low &&
      this.renderer.domElement.width * this.renderer.domElement.height > 970000
    ) {
      this.renderer.setPixelRatio(Math.sqrt(940000 / (innerWidth * innerHeight)))
      this.renderer.setSize(innerWidth, innerHeight, false)
    }
    this.station.update(w)
    this.people.update(w)
    this.atmosphere(w, g)
    const shot = g?.shot ?? 'menu'
    const mobile = this.camera.aspect < 1
    const [x, y, z, tx, ty, tz, f] = pose(shot, w, mobile)
    const cut =
      !this.ready ||
      this.lastTravel !== w.travel ||
      (g?.fade ?? 0) > 0.92 ||
      (this.prev === 'menu' && shot !== 'menu') ||
      (shot === 'menu' && this.prev !== 'menu')
    const k = cut ? 1 : 1 - Math.exp(-dt * (shot === 'platform' ? 5.4 : 3.4))
    this.camera.position.lerp(this.pos.set(x, y, z), k)
    this.look.lerp(this.target.set(tx, ty, tz), k)
    this.camera.lookAt(this.look)
    this.camera.fov = mix(
      this.camera.fov,
      f + (mobile && shot !== 'menu' && shot !== 'platform' && shot !== 'board' ? 16 : 0),
      k,
    )
    this.camera.updateProjectionMatrix()
    if (
      cut ||
      performance.now() - this.lastShadow > (this.low || this.slowFrames > 20 ? 90 : w.network ? 48 : 30)
    ) {
      this.renderer.shadowMap.needsUpdate = true
      this.lastShadow = performance.now()
    }
    this.renderer.render(this.scene, this.camera)
    this.lastTravel = w.travel
    this.prev = shot
    this.ready = true
  }
}
