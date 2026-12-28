import * as THREE from 'three'
import { Builder, ao, decal, glass, label, paintSurface, randomPaint } from './stationKit.ts'
import { displays, elevator, vending } from './stationFittings.ts'
import { train } from './stationTrain.ts'
import { terminal } from './terminal.ts'
import type { WorldFrame } from './world.ts'

const metal = '#5a7078',
  steel = '#334554',
  silver = '#bac4c3',
  white = '#f4f3e7'
const wood = '#ae6538',
  timber = '#cf8447',
  accent = '#e83e40'

export class Station {
  private stages: Array<(world: WorldFrame) => void>
  constructor(scene: THREE.Scene) {
    const platform = new THREE.Group(),
      country = new THREE.Group(),
      streetFurniture = new THREE.Group()
    scene.add(platform, country)
    platform.add(streetFurniture)
    const rails = trackbed(platform)
    const platformMarkings = paving(platform)
    seating(streetFurniture)
    vending(streetFurniture)
    city(platform)
    const travel = landscape(country)
    this.stages = [
      train(scene),
      (w) => {
        platform.visible = !w.travel && !w.network
        country.visible = w.travel
        streetFurniture.visible = !w.menu
        platformMarkings.visible = !w.road
        if (w.travel) travel(w)
      },
      rails,
      displays(platform),
      elevator(platform),
      arcade(platform),
      foliage(platform),
      renovation(platform),
      terminal(scene, seating, city),
    ]
  }
  update(w: WorldFrame) {
    for (const stage of this.stages) stage(w)
  }
}

function trackbed(parent: THREE.Object3D) {
  const tracks = new Builder(parent, false),
    mast = new Builder(parent)
  tracks.box(0, -1.47, -3, 180, 0.55, 10, '#665e57')
  for (const z of [-1.85, -5.93]) {
    for (let x = -50; x < 50; x += 0.64) tracks.box(x, -1.135, z, 0.223, 0.126, 2.553, '#655046')
    for (const s of [-1, 1]) {
      tracks.box(0, -1.024, z + s * 0.716, 150, 0.122, 0.102, '#6e6562')
      tracks.box(0, -0.952, z + s * 0.716, 150, 0.035, 0.126, silver)
    }
    tracks.box(0, 4.812, z, 135, 0.024, 0.022, '#302c2e')
    tracks.box(0, 5.439, z, 135, 0.029, 0.035, '#413e3e')
    for (let i = -43; i < 50; i += 5.5) tracks.box(i, 5.13, z, 0.013, 0.636, 0.015, steel)
  }
  tracks.finish()
  for (const x of [-35, -13, 9, 31]) {
    for (const z of [-7.864, -0.015]) {
      mast.box(x, 2.823, z, 0.181, 5.951, 0.181, metal)
      mast.box(x - 0.145, 2.823, z, 0.058, 5.951, 0.231, steel)
      mast.box(x + 0.145, 2.823, z, 0.058, 5.951, 0.231, steel)
      mast.box(x, 0.45, z, 0.41, 0.92, 0.363, '#96908a')
      mast.beam(x, 4.337, z, x, 5.839, z + (z < -1 ? 1.672 : -1.672), 0.097, 0.097, metal)
    }
    mast.box(x, 5.853, -3.946, 0.156, 0.121, 8.294, metal)
    mast.box(x, 6.244, -3.946, 0.156, 0.128, 8.294, metal)
    for (let i = 0; i < 16; i++) {
      mast.beam(
        x,
        i % 2 ? 5.85 : 6.25,
        -8 + 0.5 * i,
        x,
        i % 2 ? 6.25 : 5.85,
        -7.5 + 0.5 * i,
        0.063,
        0.063,
        metal,
      )
    }
    for (const z of [-1.85, -5.93]) {
      mast.rod(x, 5.674, z, 0.042, 0.551, steel)
      for (let j = 0; j < 3; j++) mast.rod(x, 5.54 + j * 0.089, z, 0.094, 0.035, '#894437')
    }
  }
  mast.finish()
  const road = new Builder(parent)
  road.box(0, -0.241, -3.8, 120, 0.481, 7.601, '#47505b')
  road.box(0, 0.005, -7.144, 120, 0.019, 0.08, white)
  for (let i = -32; i < 32; i++) {
    road.box(i * 2, 0.011, -0.173, 1.31, 0.015, 0.069, '#f8cb56')
    road.box(i * 2, 0.011, -3.887, 1.023, 0.015, 0.083, white)
  }
  road.rod(3.783, 1.472, -0.082, 0.054, 3.126, steel)
  road.rod(3.783, 2.964, -0.076, 0.404, 0.119, '#16724c', Math.PI / 2)
  road.rod(3.783, 2.964, -0.011, 0.353, 0.054, '#ffe138', Math.PI / 2)
  for (const s of [-1, 1]) road.box(3.783 + s * 0.127, 2.964, 0.021, 0.081, 0.429, 0.026, '#16724c')
  road.box(3.783, 2.964, 0.021, 0.245, 0.076, 0.027, '#16724c')
  label(road.group, 'Ersatzverkehr', 3.783, 2.358, 0.006, 1.417, 0.315)
  forecourt(road)
  road.finish()
  return (w: WorldFrame) => {
    road.group.visible = w.road
    tracks.group.visible = mast.group.visible = !w.road
  }
}

function forecourt(b: Builder) {
  // The replacement service has a dedicated stop on the square outside the station.
  const green = '#1a624e',
    yellow = '#fbd74a',
    dark = '#334451'
  b.box(0, 0.012, 0.386, 96, 0.022, 0.769, '#bab5a9')
  b.box(0, 0.011, -7.69, 96, 0.027, 0.206, '#ddd8c9')
  for (let i = 0; i < 9; i++) b.box(-6.803, 0.018, -0.462 - 0.833 * i, 2.131, 0.013, 0.399, '#e4e6d9')
  for (const x of [-11.4, -5.24, 6.42, 12.42]) {
    b.rod(x, 2.38, -7.868, 0.068, 4.846, steel)
    b.rod(x, 0.5, -7.868, 0.123, 0.988, metal)
    b.beam(x, 4.728, -7.869, x, 4.996, -7.101, 0.075, 0.075, steel)
    b.box(x, 5.024, -6.914, 0.419, 0.146, 0.891, dark)
    b.box(x, 4.939, -6.914, 0.352, 0.066, 0.751, '#fff6bb')
  }
  for (const x of [-13, -11.2, -9.4, -4.2, -2.62, -1.04, 0.54, 2.12, 3.7, 5.28, 7.44, 9.12, 10.8]) {
    b.rod(x, 0.411, -7.841, 0.08, 0.809, metal)
    b.rod(x, 0.702, -7.841, 0.081, 0.078, white)
    b.rod(x, 0.816, -7.841, 0.081, 0.069, accent)
    b.rod(x, 0.067, -7.841, 0.128, 0.109, dark)
  }
  for (const x of [-1.962, 2.492]) b.box(x, 1.524, -8.818, 0.096, 3.026, 0.091, metal)
  b.box(0.265, 3.09, -8.818, 5.446, 0.956, 0.139, dark)
  label(b.group, 'Hbf · Vorplatz', 0.265, 3.09, -8.734, 5.353, 0.913, green)
  for (const x of [-10, -2.05, 2.05, 7]) {
    // Drop-off lane markings.
    b.box(x, 0.018, -5.442, 1.51, 0.018, 0.079, white)
    b.beam(x - 0.751, 0.018, -5.442, x - 0.428, 0.018, -5.719, 0.071, 0.071, white)
    b.beam(x - 0.751, 0.018, -5.442, x - 0.428, 0.018, -5.165, 0.071, 0.071, white)
  }
  // Shelter on the same pair of support footings used by walking collision checks.
  for (const [x, z] of [
    [-6.7, 2.5],
    [-2.28, 0.93],
  ]) {
    b.rod(x, 1.436, z, 0.072, 2.876, green)
    b.rod(x, 0.121, z, 0.122, 0.238, dark)
    b.rod(x, 1.063, z, 0.075, 0.111, yellow)
  }
  const canopy = new Builder(b.group)
  canopy.group.position.set(-4.49, 0, 1.716)
  canopy.group.rotation.y = 0.341
  canopy.box(0, 2.89, 0, 5.176, 0.126, 1.626, dark)
  canopy.box(0, 3.018, 0, 5.017, 0.139, 1.554, '#75a99b')
  canopy.box(0, 2.767, 0.771, 5.245, 0.32, 0.125, green)
  canopy.box(0, 2.604, 0.782, 5.25, 0.056, 0.127, yellow)
  for (let i = -2; i <= 2; i++) canopy.box(i, 3.087, 0, 0.059, 0.089, 1.582, green)
  for (const z of [-0.611, 0.611]) canopy.box(0, 2.789, z, 4.747, 0.061, 0.084, '#fffad4')
  label(canopy.group, 'Haltestelle  ·  SEV', 0, 2.773, 0.841, 4.212, 0.296, green)
  canopy.box(-2.324, 1.471, 0, 0.861, 1.246, 0.143, dark)
  const { context: c, texture } = paintSurface(196, 286)
  c.fillStyle = '#fffaef'
  c.fillRect(0, 0, 196, 286)
  c.fillStyle = green
  c.fillRect(0, 0, 196, 39)
  c.fillStyle = 'white'
  c.font = 'bold 22px Arial'
  c.fillText('Fahrplan', 10, 27)
  for (let i = 0; i < 9; i++) {
    c.fillStyle = i % 2 ? '#e6e9d8' : '#fbfaf3'
    c.fillRect(0, 42 + i * 26, 196, 26)
    c.fillStyle = dark
    c.font = 'bold 16px Arial'
    c.fillText(String(12 + i) + '     00   15   30   45', 9, 60 + i * 26)
  }
  decal(canopy.group, texture, -2.324, 1.471, 0.082, 0.795, 1.172)
  canopy.finish()
  // Glazed stop across the road. Keep the centre of the frame clear for approaching vehicles.
  for (const x of [-8.918, -5.329]) b.box(x, 1.283, -9.413, 0.094, 2.57, 0.108, green)
  b.box(-7.117, 2.638, -9.285, 4.111, 0.177, 1.639, green)
  b.box(-7.117, 2.533, -8.511, 4.101, 0.095, 0.105, yellow)
  glass(b.group, -7.117, 1.371, -9.411, 3.569, 2.343, 0.05, 0.38, '#6faeaa')
}

function paving(parent: THREE.Object3D) {
  const b = new Builder(parent, false)
  const random = randomPaint(58)
  b.box(0, -0.582, 5.101, 112, 1.021, 10.204, '#979591')
  b.box(0, -0.071, 0.39, 112, 0.142, 0.78, '#b4b1a6')
  b.box(0, -0.037, 5.657, 112, 0.07, 9.754, '#969390')
  const paving = ['#cfcbc1', '#c4c0b9', '#d5d0c7', '#cac8c0', '#cccac4', '#c9c7bc']
  for (let j = 0; j < 14; j++) {
    for (let i = -18; i < 18; i++) {
      const x = 1.27 * (i + (j % 2) * 0.5)
      b.box(
        x,
        -0.023,
        0.782 + 0.324 + j * 0.649,
        1.249,
        0.046,
        0.628,
        paving[Math.floor(random() * paving.length)],
      )
    }
  }
  const edge = new Builder(parent, false)
  edge.box(0, 0.005, 0.089, 112, 0.011, 0.158, '#f5eede')
  edge.box(0, 0.006, 0.246, 112, 0.013, 0.084, '#eab632')
  edge.box(0, 0.006, 0.528, 112, 0.012, 0.305, '#f6efe3')
  for (let i = 0; i < 4; i++) edge.box(0, 0.022, 0.423 + i * 0.071, 112, 0.019, 0.035, '#e1ddc8')
  for (let i = -30; i < 30; i++) edge.box(i * 0.83, 0.016, 0.371, 0.018, 0.006, 0.737, '#97978a')
  b.box(0, -0.566, -11.513, 112, 1.123, 7.862, '#bab5a9')
  edge.box(0, 0.002, -7.769, 112, 0.022, 0.234, '#ffecb7')
  edge.box(0, 0.016, -8.173, 112, 0.023, 0.274, white)
  b.box(0, -1.83, -23, 196, 1.013, 72, '#95a885')
  b.finish()
  return edge.finish()
}

function seating(parent: THREE.Object3D) {
  const b = new Builder(parent)
  for (const [x, z] of [
    [-5, 4.976],
    [-12.244, 4.851],
    [12.984, 4.834],
    [5.3, -9.244],
    [-7.111, -9.329],
  ]) {
    for (const s of [-1, 1]) {
      b.box(x + s * 0.979, 0.233, z + 0.18, 0.121, 0.453, 0.476, steel)
      b.box(x + s * 0.98, 0.032, z + 0.18, 0.203, 0.064, 0.589, metal)
      b.beam(x + s * 1.151, 0.407, z + 0.314, x + s * 1.151, 1.047, z - 0.07, 0.061, 0.071, metal)
      b.box(x + s * 1.151, 0.663, z + 0.143, 0.065, 0.052, 0.435, metal)
      b.box(x + s * 1.151, 0.561, z + 0.327, 0.065, 0.207, 0.066, metal)
    }
    for (let i = 0; i < 4; i++) {
      b.box(x, 0.438, z - 0.038 + i * 0.154, 2.623, 0.084, 0.141, i % 2 ? wood : timber)
      b.box(x, 0.573 + i * 0.131, z - 0.069 - i * 0.027, 2.623, 0.115, 0.062, i % 2 ? timber : wood, -0.196)
    }
    b.box(x, 0.352, z + 0.175, 2.488, 0.095, 0.102, steel)
    ao(parent, x, z + 0.154, 3.825, 1.623)
  }
  for (const [x, z] of [
    [-7.15, 5.145],
    [15.175, 5.112],
    [-11.678, -8.97],
  ]) {
    b.rod(x, 0.468, z, 0.285, 0.838, metal)
    b.rod(x, 0.458, z, 0.291, 0.082, '#dcd9d1')
    b.rod(x, 0.886, z, 0.305, 0.063, steel)
    b.rod(x, 0.917, z, 0.244, 0.034, '#202733')
    b.rod(x, 0.098, z, 0.315, 0.138, steel)
    for (const s of [-1, 1]) b.box(x + s * 0.222, 0.941, z, 0.046, 0.299, 0.048, steel)
    b.rod(x, 1.087, z, 0.303, 0.055, metal)
    ao(parent, x, z, 1.25, 1.252)
  }
  b.finish()
}

function arcade(parent: THREE.Object3D) {
  const b = new Builder(parent),
    led = new Builder(parent, false, true)
  const roof = '#426072'
  for (const x of [-20, -13, -6, 1, 8, 15, 22]) {
    b.box(x, 2.052, -10.387, 0.193, 4.105, 0.206, steel)
    b.box(x, 0.213, -10.387, 0.401, 0.413, 0.372, metal)
    b.box(x, 4.137, -10.453, 0.151, 0.208, 5.02, steel)
    b.beam(x, 3.217, -10.389, x, 4.143, -8.172, 0.132, 0.132, steel)
    b.beam(x, 3.217, -10.389, x, 4.143, -12.43, 0.132, 0.132, steel)
    b.beam(x, 3.456, -10.389, x - 1.024, 4.153, -10.389, 0.133, 0.133, steel)
    b.beam(x, 3.456, -10.389, x + 1.024, 4.153, -10.389, 0.133, 0.133, steel)
    led.box(x + 3.516, 4.108, -9.036, 4.968, 0.067, 0.123, '#fff6dc')
  }
  b.box(0, 4.31, -10.669, 58, 0.177, 5.755, roof)
  b.box(0, 4.443, -7.809, 58, 0.188, 0.161, silver)
  b.box(0, 4.267, -7.777, 58, 0.153, 0.143, steel)
  b.box(0, 4.498, -11.623, 58, 0.29, 1.04, '#86a6b0')
  for (let i = -22; i < 22; i++) b.box(i, 4.41, -10.709, 0.07, 0.092, 5.794, metal)
  const shops: [number, string, string, string, string][] = [
    [-18.22, 'Bäckerei', '#942d36', 'Brezel  3,90 €', 'Brezel  1,20 Fr.'],
    [-10.23, 'KAFFEE', '#2c554c', 'Kaffee  5,60 €', 'Kaffee  1,80 Fr.'],
    [-3.88, 'Reisezentrum', '#c63444', 'Information', 'Information'],
    [10.532, 'KIOSK', '#215984', 'Wasser  4,90 €', 'Wasser  1,00 Fr.'],
    [17.201, 'Blumen', '#ba6947', 'Rosen  8,90 €', 'Rosen  2,00 Fr.'],
  ]
  const oldTags: THREE.Object3D[] = [],
    swissTags: THREE.Object3D[] = []
  for (const [x, title, paint, price, fair] of shops) {
    b.box(x, 1.855, -14.204, 6.164, 3.782, 3.289, '#b4a997')
    b.box(x, 1.45, -12.514, 5.852, 2.801, 0.157, '#31495a')
    b.box(x, 3.186, -12.429, 6.221, 0.937, 0.439, paint)
    label(parent, title, x, 3.184, -12.202, 5.911, 0.864, paint)
    for (let i = 0; i < 8; i++) {
      const xx = x - 2.675 + i * 0.764
      b.box(xx, 2.625, -12.122, 0.761, 0.11, 1.017, i % 2 ? white : paint, 0.167)
      b.box(xx, 2.483, -11.634, 0.759, 0.186, 0.08, i % 2 ? white : paint)
      b.box(xx, 1.244, -12.395, 0.064, 2.489, 0.154, zinc)
      if (i % 4 === 0) led.box(xx + 0.347, 1.594, -12.397, 0.616, 1.413, 0.068, '#fcd991')
    }
    b.box(x, 1.085, -12.262, 5.968, 0.069, 0.286, metal)
    b.box(x, 1.641, -12.03, 4.606, 0.834, 0.11, paint)
    oldTags.push(label(parent, price, x, 1.641, -11.966, 4.476, 0.741, paint))
    swissTags.push(label(parent, fair, x, 1.641, -11.966, 4.476, 0.741, paint))
  }
  // Opposite concourse with two reversible escalators.
  const steps = new Builder(parent)
  b.box(2.435, 3.625, -18.427, 4.62, 0.238, 3.276, metal)
  for (const s of [-1, 1]) {
    b.box(2.435 + s * 2.114, 4.24, -18.427, 0.126, 0.989, 3.286, metal)
    b.box(2.435 + s * 2.114, 4.766, -18.427, 0.163, 0.077, 3.397, steel)
  }
  for (const x of [1.476, 3.396]) {
    for (const s of [-1, 1]) {
      const xx = x + s * 0.823
      b.beam(xx, 0.516, -9.911, xx, 4.291, -16.914, 0.103, 0.971, '#7494a0')
      b.beam(xx, 0.934, -9.783, xx, 4.705, -16.791, 0.137, 0.149, steel)
      b.beam(xx, 0.152, -10.111, xx, 3.926, -17.117, 0.141, 0.231, metal)
      led.box(xx, 0.262, -9.769, 0.083, 0.101, 0.117, '#b8f693')
    }
    for (let i = 0; i < 20; i++) {
      steps.box(x, i * 0.188, -10.076 - i * 0.35, 1.574, 0.212, 0.365, metal)
      steps.box(x, i * 0.188 + 0.103, -9.919 - i * 0.35, 1.565, 0.023, 0.047, '#f5b22f')
    }
  }
  b.finish()
  led.finish()
  steps.finish()
  const barrier = new Builder(parent)
  barrier.box(2.435, 0.67, -9.623, 3.689, 0.682, 0.145, accent)
  for (const s of [-1, 1]) barrier.box(2.435 + s * 1.686, 0.381, -9.624, 0.119, 0.756, 0.132, steel)
  label(barrier.group, 'Außer Betrieb', 2.435, 0.681, -9.533, 3.619, 0.592, accent)
  barrier.finish()
  return (w: WorldFrame) => {
    for (const sign of oldTags) sign.visible = !w.swiss
    for (const sign of swissTags) sign.visible = w.swiss
    barrier.group.visible = !w.swiss && w.renovation < 0.78
    const t = barrier.group.visible ? 0 : (w.time * 1.72) % 1
    steps.group.position.set(0, 0.188 * t, -0.35 * t)
  }
}
const zinc = '#85919a'

function foliage(parent: THREE.Object3D) {
  const trunks = new Builder(parent)
  const trees = [
    [16, 5.069],
    [-15, 5.221],
    [-31, -8],
    [-19.68, -11],
    [-12.89, -11.577],
    [-6.58, -11.521],
    [6.473, -11.701],
    [14, -11],
  ]
  for (const [x, z] of trees) {
    trunks.box(x, 0.268, z, 1.377, 0.516, 1.39, '#926354')
    trunks.box(x, 0.533, z, 1.421, 0.086, 1.464, '#c58765')
    trunks.box(x, 0.585, z, 1.24, 0.037, 1.24, '#534537')
    trunks.rod(x, 1.726, z, 0.115, 2.419, '#70513e')
    for (const s of [-1, 1]) trunks.beam(x, 1.16, z, x + s * 0.73, 2.54, z - 0.12, 0.105, 0.106, '#70513e')
  }
  trunks.finish()
  const palettes = {
    spring: ['#eeaebe', '#f5c5ce', '#cf7c89'],
    summer: ['#75a14f', '#99b958', '#588845'],
    autumn: ['#df8034', '#ffb33d', '#b24730'],
    winter: ['#dce4ec', '#fff6f1', '#b7c5d4'],
  }
  const sets = Object.entries(palettes).map(([name, colors]) => {
    const b = new Builder(parent)
    for (const [x, z] of trees) {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 0.71
        b.crown(
          x + Math.cos(a) * 0.534,
          2.366 + i * 0.155,
          z + Math.sin(a) * 0.465,
          1.454,
          1.46,
          1.393,
          colors[i % 3],
        )
      }
      if (name === 'winter') b.box(x, 0.61, z, 1.336, 0.044, 1.337, colors[1])
    }
    if (name === 'winter') {
      b.box(0, 4.476, -10.572, 57, 0.059, 5.658, '#e2e8eb')
      for (const x of [-5, -12.244, 12.984]) b.box(x, 0.496, 5.14, 2.633, 0.026, 0.555, colors[1])
    }
    return { name, g: b.finish() }
  })
  return (w: WorldFrame) => {
    for (const { name, g } of sets) g.visible = name === w.season
  }
}

function renovation(parent: THREE.Object3D) {
  const old = new Builder(parent, false)
  const random = randomPaint(42)
  for (let j = 0; j < 30; j++) {
    const x = (random() - 0.5) * 34,
      z = 1 + random() * 5.677
    old.box(
      x,
      0.011,
      z,
      0.057 + random() * 0.113,
      0.012,
      0.05 + random() * 0.118,
      [white, '#c49d66', '#91735f'][j % 3],
      0,
      random() * 2,
    )
  }
  old.finish()
  const frame = new Builder(parent)
  for (let i = 0; i < 15; i++) {
    const x = i * 1.24 - 9.08
    frame.box(x, 2.81, -7.702, 0.053, 5.621, 0.058, zinc)
    frame.beam(x, 0.017, -7.744, x + 1.24, 2.706, -7.74, 0.048, 0.043, zinc)
    frame.beam(x + 1.24, 2.706, -7.74, x, 5.542, -7.744, 0.048, 0.043, zinc)
  }
  for (const y of [2.774, 5.043]) frame.box(0.107, y, -7.872, 18.781, 0.095, 0.489, wood)
  frame.finish()
  const newRoof = new Builder(parent)
  for (let i = -16; i < 17; i++) {
    newRoof.box(i * 1.449, 4.853, -10.484, 1.422, 0.089, 6.196, '#8dc6c9', -0.124)
    newRoof.box(i * 1.449 + 0.718, 4.849, -10.484, 0.109, 0.195, 6.283, white, -0.124)
  }
  newRoof.box(0, 5.237, -7.374, 48.42, 0.373, 0.226, white)
  newRoof.box(0, 5.104, -7.228, 48.42, 0.095, 0.083, '#319185')
  newRoof.finish()
  const swiss = new Builder(parent)
  for (const x of [-12.11, -7.866, 3.601, 8.416]) {
    swiss.box(x, 5.243, -7.171, 1.011, 0.983, 0.072, '#db1e2c')
    swiss.box(x, 5.241, -7.124, 0.638, 0.181, 0.076, white)
    swiss.box(x, 5.241, -7.12, 0.181, 0.643, 0.076, white)
  }
  swiss.finish()
  return (w: WorldFrame) => {
    old.group.visible = !w.menu && !w.swiss && w.renovation < 0.43
    frame.group.visible = w.renovation > 0.15 && w.renovation < 0.787
    frame.group.scale.y = Math.min(1, Math.max(0.001, (w.renovation - 0.15) * 8))
    newRoof.group.visible = w.swiss || w.renovation > 0.54
    swiss.group.visible = w.swiss
  }
}

function city(parent: THREE.Object3D) {
  const b = new Builder(parent, false)
  const random = randomPaint(28)
  const roofs = ['#8b5447', '#7b4e43', '#536675', '#a25236', '#5c5b61']
  const walls = ['#cf8b65', '#e6ceaf', '#d8c486', '#b28877', '#bb7b62', '#bea896', '#eed8b9']
  for (let i = -9; i < 9; i++) {
    const x = i * 6.38,
      floors = 2 + Math.floor(random() * 2.75)
    const h = floors * 1.847 + 0.319,
      z = -21 - random() * 4
    const roof = roofs[Math.floor(random() * roofs.length)]
    b.box(x, (h - 1) * 0.5, z, 6.316, h + 1, 5.811, walls[Math.floor(random() * walls.length)])
    b.box(x, h, z, 6.461, 0.225, 6.047, '#e1d6c6')
    b.box(x, h + 0.695, z + 1.559, 6.417, 0.256, 3.54, roof, 0.42)
    b.box(x, h + 0.695, z - 1.559, 6.417, 0.256, 3.54, roof, -0.42)
    b.box(x, h + 0.535, z, 6.312, 1.055, 2.218, roof)
    b.box(x + 1.635, h + 1.141, z + 0.98, 0.594, 1.927, 0.606, '#9b6152')
    b.box(x + 1.635, h + 2.151, z + 0.98, 0.735, 0.183, 0.726, roof)
    for (let j = 0; j < floors; j++) {
      const y = j * 1.847 + 1.238
      for (let k = 0; k < 4; k++) {
        const xx = x - 2.17 + k * 1.452
        b.box(xx, y, z + 2.922, 0.851, 1.139, 0.083, '#e3d6c1')
        b.box(xx, y, z + 2.976, 0.714, 0.983, 0.084, random() > 0.8 ? '#efc584' : '#546674')
        b.box(xx, y - 0.597, z + 3.01, 0.934, 0.102, 0.193, '#cfbda5')
        b.box(xx, y + 0.116, z + 3.024, 0.724, 0.045, 0.049, white)
      }
    }
    for (let k = 0; k < 3; k++) {
      const xx = x - 2.143 + 2.122 * k
      b.box(xx, h + 0.491, z + 1.973, 0.879, 0.902, 0.778, '#e6d3bc')
      b.box(xx, h + 0.584, z + 2.384, 0.546, 0.671, 0.075, metal)
      b.box(xx, h + 1.028, z + 1.972, 1.025, 0.118, 1.026, roof)
    }
  }
  // Old brick civic tower and distant commercial skyline.
  b.box(-21.324, 5.132, -28.176, 3.116, 11.208, 3.348, '#a95943')
  for (const y of [8.037, 10.817]) {
    b.box(-21.324, y, -28.176, 3.443, 0.344, 3.704, '#d7ad82')
  }
  for (const x of [-22.163, -21.324, -20.484]) b.box(x, 9.414, -26.463, 0.521, 1.943, 0.116, '#3b4146')
  b.cone(-21.324, 13.245, -28.176, 5.025, 4.782, 5.254, '#426367')
  b.rod(-21.324, 15.711, -28.176, 0.059, 0.831, '#665d52')
  b.crown(-21.324, 16.119, -28.176, 0.297, 0.283, 0.296, '#e5bf7c')
  for (let i = -12; i < 12; i++) {
    const x = i * 5.45,
      h = 3 + random() * 8.9,
      z = -38 - 15 * random()
    b.box(x, h / 2, z, 5.133, h, 6.203, '#76909c')
    for (let j = 2; j < h; j += 1.381) b.box(x, j, z + 3.137, 4.748, 0.539, 0.106, '#567282')
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 20; j++) {
      const x = s * (25 + 8 * random()),
        z = -22 + j * 1.71
      b.rod(x, 1.443, z, 0.187, 6, '#665644')
      b.crown(x, 3.115 + random() * 1.651, z, 4.616, 3.852, 4.416, j % 2 ? '#68954b' : '#66834b')
    }
  }
  b.finish()
}

function landscape(parent: THREE.Object3D) {
  const base = new Builder(parent, false)
  base.box(0, -1.709, -1.85, 400, 1.57, 286, '#899956')
  for (const s of [-1, 1]) {
    base.box(0, -1.188, -1.85 + s * 3.674, 220, 0.71, 2.465, '#776b61')
    for (const z of [-0.7, 0.7]) base.box(0, -0.728, -1.85 + s * 3.674 + z, 220, 0.233, 0.083, silver)
  }
  base.finish()
  const strips: THREE.Group[] = []
  for (let k = 0; k < 5; k++) {
    const b = new Builder(parent, false)
    const random = randomPaint(17)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 14; j++) {
        const x = -29.445 + j * 4.283,
          z = -1.85 + s * (9 + random() * 11)
        b.rod(x, 0.478, z, 0.167, 2.957, '#715447')
        b.crown(x, 2.11 + random(), z, 2.241, 3 + random() * 3, 2.745, j % 2 ? '#567e3c' : '#97a942')
        if (j % 4 === 0) {
          b.box(x, 2.625, -1.85 + s * 5.62, 0.105, 7.127, 0.106, steel)
          b.box(x, 4.672, -1.85 + s * 4.16, 0.135, 0.134, 3.232, steel)
        }
      }
      for (let j = 0; j < 7; j++) {
        const x = -27.911 + j * 8.371
        const z = -1.85 + s * (22 + random() * 6)
        const h = 4.2 + random() * 2.68
        b.box(x, h / 2 - 0.65, z, 6.95, h + 1.3, 5.7, j % 2 ? '#d8ad88' : '#eed1ae')
        for (const slope of [-1, 1]) {
          b.box(x, h + 0.67, z + slope * 1.45, 7.146, 0.23, 3.335, '#944934', slope * 0.437)
        }
        for (let i = 0; i < 4; i++) {
          for (let l = 0; l < 2; l++)
            b.box(x - 2.413 + i * 1.6, h - 1.138 - l * 2.091, z - s * 2.893, 0.921, 1.363, 0.11, steel)
        }
        b.crown(x, 0.002, -1.85 + s * 53, 43, 22 + random() * 13, 21, '#689284')
      }
    }
    strips.push(b.finish())
  }
  return (w: WorldFrame) => {
    const dist = (w.travelTime * 22) % 60
    strips.forEach((g, i) => {
      g.position.x = 60 * (i - 2) - dist
    })
  }
}
