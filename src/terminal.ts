import * as T from 'three'
import { Builder, ao, decal, label, paintSurface, randomPaint } from './stationKit.ts'
import { vending } from './stationFittings.ts'
import { serviceTrain } from './stationTrain.ts'
import type { WorldFrame, Track } from './world.ts'

const tracks = [4, 6, 7] as const
const bases = { 4: 0, 6: -32, 7: -64 }
const themes = {
  4: {
    color: '#23559f',
    light: '#79b5e5',
    shop: 'WESTFALEN · BUCH',
    wall: '#b66347',
    roof: '#4b647b',
  },
  6: {
    color: '#057d77',
    light: '#66d9ba',
    shop: 'BLUMEN & KAFFEE',
    wall: '#e4c990',
    roof: '#397a76',
  },
  7: {
    color: '#c95b27',
    light: '#f6ac61',
    shop: 'WERKSTATT  07',
    wall: '#9f836e',
    roof: '#974734',
  },
} as const
const navy = '#102b4c',
  steel = '#415566',
  metal = '#708391',
  ivory = '#fff9ef',
  yellow = '#ffbf27',
  trim = '#e7e8e1'
const deck = 6.8
const unit = Math.PI / 2
const floor = (
  parent: T.Object3D,
  text: string,
  x: number,
  z: number,
  width: number,
  depth: number,
  paint: string,
  level = 0,
) => {
  return label(parent, text, x, level + 0.027, z, width, depth, paint, ivory, 0, -unit)
}

function tree(b: Builder, x: number, y: number, z: number, size: number, tint: string, secondary: string) {
  b.rod(x, y + size * 0.39, z, size * 0.036, size * 0.84, '#735846')
  for (let i = 0; i < 6; i++)
    b.crown(
      x + Math.cos(i * 2.39) * size * 0.161,
      y + (0.55 + i * 0.061) * size,
      z + Math.sin(i * 2.39) * size * 0.156,
      size * 0.579,
      size * 0.606,
      size * 0.55,
      i % 2 ? tint : secondary,
    )
}

function oakPlanter(
  b: Builder,
  x: number,
  y: number,
  z: number,
  size: number,
  tint = '#78a24f',
  secondary = '#9abb5c',
) {
  b.box(x, y + 0.24, z, 1.35, 0.49, 1.33, '#936552')
  b.box(x, y + 0.466, z, 1.405, 0.101, 1.391, '#cf8e5c')
  b.box(x, y + 0.52, z, 1.244, 0.017, 1.213, '#533f36')
  tree(b, x, y + 0.51, z, size, tint, secondary)
}

function rail(
  b: Builder,
  x: number,
  z: number,
  x2: number,
  z2: number,
  y: number,
  color: string,
  height = 1.04,
) {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z) / 1.9))
  for (let j = 0; j <= n; j++) {
    const u = j / n
    b.box(x + (x2 - x) * u, y + height / 2, z + (z2 - z) * u, 0.073, height, 0.073, steel)
  }
  for (const h of [0.19, 0.61, 1]) {
    b.beam(
      x,
      y + h * height,
      z,
      x2,
      y + h * height,
      z2,
      h === 1 ? 0.108 : 0.038,
      h === 1 ? 0.108 : 0.038,
      h === 1 ? color : metal,
    )
  }
}

function track(parent: T.Object3D, number: Track) {
  const b = new Builder(parent, false),
    steelwork = new Builder(parent)
  const { color } = themes[number]
  // Each boarding island has its own rail bed and independent route under both bridges.
  b.box(0, -1.288, -3.96, 194, 0.354, 8.225, '#655f59')
  for (const z of [-1.85, -5.85]) {
    for (let i = -70; i <= 70; i++) b.box(i * 0.827, -1.06, z, 0.239, 0.123, 2.669, '#584937')
    for (const s of [-1, 1]) {
      b.box(0, -0.979, z + s * 0.716, 190, 0.116, 0.106, '#675d5b')
      b.box(0, -0.922, z + s * 0.716, 190, 0.035, 0.135, '#b3babe')
    }
    b.box(0, 4.818, z, 149, 0.022, 0.021, '#444a52')
    b.box(0, 5.39, z, 149, 0.022, 0.021, '#4e4f54')
    for (let i = -5; i <= 5; i++) b.box(i * 6, 5.11, z, 0.016, 0.563, 0.016, steel)
  }
  for (const x of [-47, -19, 14.4, 48]) {
    for (const z of [-7.935, -0.073]) {
      steelwork.box(x, 2.5, z, 0.215, 6.458, 0.211, metal)
      steelwork.box(x, 0.251, z, 0.397, 0.704, 0.351, '#c7bab0')
      steelwork.beam(x, 4.48, z, x, 5.703, z + (z < -1 ? 1.47 : -1.47), 0.096, 0.096, metal)
    }
    steelwork.box(x, 5.705, -4, 0.167, 0.117, 8.36, steel)
    steelwork.box(x, 6.087, -4, 0.165, 0.129, 8.36, metal)
    for (let i = 0; i < 12; i++) {
      steelwork.beam(
        x,
        i % 2 ? 5.7 : 6.09,
        -8 + (i * 2) / 3,
        x,
        i % 2 ? 6.09 : 5.7,
        -8 + ((i + 1) * 2) / 3,
        0.067,
        0.067,
        metal,
      )
    }
    for (const z of [-1.85, -5.85]) {
      steelwork.rod(x, 5.574, z, 0.055, 0.418, steel)
      for (let j = 0; j < 3; j++) steelwork.rod(x, 5.445 + j * 0.084, z, 0.106, 0.045, color)
    }
  }
  b.finish()
  steelwork.finish()
}

function passengerIsland(parent: T.Object3D, number: Track) {
  const b = new Builder(parent, false),
    edge = new Builder(parent)
  const random = randomPaint(413 + number)
  const { color, light } = themes[number]
  b.box(0, -0.641, 3.575, 34, 1.176, 7.15, '#999a94')
  const paving = ['#cfcbc1', '#c4c0b9', '#d5d0c7', '#cac8c0', '#cccac4', '#c9c7bc']
  for (let i = 0; i < 27; i++)
    for (let j = 0; j < 9; j++) {
      b.box(
        -17 + ((i + 0.5) * 34) / 27,
        -0.031,
        0.8 + (j + 0.5) * 0.696,
        34 / 27 - 0.013,
        0.062,
        0.683,
        paving[Math.floor(random() * paving.length)],
      )
    }
  b.box(0, -0.035, 0.407, 34, 0.07, 0.815, '#efe6cb')
  b.box(0, 0.01, 0.095, 34, 0.02, 0.165, color)
  b.box(0, 0.012, 0.246, 34, 0.019, 0.082, yellow)
  for (let i = 0; i < 4; i++) b.box(0, 0.02, 0.453 + i * 0.061, 34, 0.018, 0.036, ivory)
  for (let j = -20; j <= 20; j++) b.box(0.83 * j, 0.016, 0.382, 0.018, 0.014, 0.745, '#bdb4af')
  b.box(0, 0.004, 3.94, 34, 0.015, 0.154, color)
  b.box(0, 0.008, 4.059, 34, 0.016, 0.061, light)
  b.box(0, 0.006, 6.97, 34, 0.023, 0.255, metal)
  rail(edge, -16.97, 7.011, 16.97, 7.011, 0, color, 0.79)
  for (const s of [-1, 1]) {
    rail(edge, s * 16.974, 0.15, s * 16.974, 0.71, 0, color)
    rail(edge, s * 16.974, 5.48, s * 16.974, 7, 0, color)
  }
  for (const [x, sign] of [
    [-13.62, '←  Westhalle'],
    [12.98, 'Osthalle  →'],
  ] as const) {
    floor(parent, sign, x, 3.129, 4.249, 1.202, color)
  }
  for (const x of [-12, 0]) {
    const tag = x === 0 ? 'A' : 'B'
    b.box(x, 0.014, 1.026, 1.735, 0.017, 0.19, color)
    floor(parent, tag, x, 1.655, 0.978, 1.02, color)
    b.box(x - 0.863, 0.014, 1.432, 0.089, 0.017, 0.964, color)
    b.box(x + 0.863, 0.014, 1.432, 0.089, 0.017, 0.964, color)
  }
  // Keep the beds below eye level on the approach to both landings.
  for (const x of [-15.053, 16.15]) {
    edge.box(x, 0.226, 5.125, 1.314, 0.451, 1.33, '#865d45')
    edge.box(x, 0.422, 5.125, 1.395, 0.117, 1.41, '#c2895a')
    edge.box(x, 0.478, 5.125, 1.252, 0.04, 1.26, '#5d4c37')
    for (let k = 0; k < 8; k++) {
      const xx = x + Math.sin(k * 2.39) * 0.46,
        zz = 5.125 + Math.cos(k * 2.39) * 0.423
      edge.crown(xx, 0.551, zz, 0.481, 0.371, 0.492, k % 2 ? '#659343' : '#8baa51')
      edge.crown(
        xx,
        0.687 + random() * 0.104,
        zz,
        0.229,
        0.173,
        0.287,
        k % 2 ? light : number === 6 ? '#eb8b7b' : ivory,
      )
    }
  }
  b.finish()
  edge.finish()
}

// Distinct architectural silhouettes make the platforms recognizable even without the HUD.
function oppositeHall(parent: T.Object3D, number: Track, station: T.Texture) {
  const b = new Builder(parent),
    led = new Builder(parent, false, true),
    ground = new Builder(parent, false)
  const { color, light, wall, shop, roof } = themes[number]
  ground.box(0, -0.624, -14.659, 126, 1.22, 13.292, '#c7bfb4')
  ground.box(0, 0.009, -8.19, 126, 0.023, 0.191, '#ffecbb')
  ground.box(0, 0.009, -8.566, 126, 0.02, 0.27, ivory)
  for (let i = -4; i <= 4; i++) {
    const x = i * 6.034
    b.box(x, 2.052, -10.387, 0.168, 4.165, 0.164, steel)
    b.box(x, 2.19, -10.387, 0.185, 0.695, 0.18, color)
    b.beam(x, 3.094, -10.387, x, 4.319, -8.171, 0.116, 0.116, metal)
    b.beam(x, 3.094, -10.387, x, 4.319, -12.56, 0.116, 0.116, metal)
    b.box(x, 4.297, -10.484, 0.16, 0.242, 5.562, metal)
    const raised = number === 6 ? 0.322 : 0
    b.box(x, 4.434 + raised, -10.514, 6.013, 0.152, 5.368, roof, number === 6 ? 0.117 : 0)
    b.box(x, 4.367, -7.801, 6.026, 0.255, 0.237, color)
    b.box(x, 4.553, -7.768, 6.019, 0.089, 0.177, light)
    led.box(x + 1.548, 4.112, -8.709, 2.867, 0.061, 0.14, '#fff1c8')
    if (number !== 6) {
      b.box(x, 2.461, -15.694, 6.039, 4.95, 6.053, wall)
      b.box(x, 4.937, -14.986, 6.039, 0.212, 5.985, steel)
      b.box(x, 5.087, -14.956, 5.954, 0.221, 5.143, roof)
      for (let j = -1; j < 2; j++) {
        const xx = x + j * 1.711
        b.box(xx, 1.478, -12.628, 1.548, 2.85, 0.119, '#eedfc4')
        b.box(xx, 1.471, -12.54, 1.311, 2.638, 0.121, number === 4 ? '#496380' : '#40494c')
        b.box(xx, 2.296, -12.426, 1.398, 0.086, 0.093, steel)
        b.box(xx, 1.416, -12.45, 0.058, 2.556, 0.082, steel)
        if (number === 4) b.rod(xx, 2.731, -12.591, 0.681, 0.094, '#efdbb9', unit)
        else b.box(xx, 1.382, -12.387, 1.378, 0.169, 0.054, yellow)
      }
      b.box(x, 3.668, -12.532, 5.943, 0.708, 0.378, color)
      if (i % 2 !== 0) {
        const title = number === 7 ? 'Betriebshof' : i < 0 ? 'Bäckerei' : 'Apotheke'
        label(parent, title, x, 3.683, -12.318, 4.834, 0.608, color)
      }
    } else {
      b.box(x, 0.377, -12.672, 5.68, 0.735, 1.943, '#9b7955')
      b.box(x, 0.764, -12.689, 5.819, 0.127, 2.013, '#d7ad76')
      for (let j = -1; j < 2; j++) {
        tree(ground, x + j * 1.635, 0.79, -12.615, 4.632 + Math.cos(i + j) * 0.832, '#517b40', '#82b45f')
      }
      for (let j = -4; j <= 4; j++)
        b.crown(
          x + 0.577 * j,
          0.955,
          -11.829,
          0.718,
          0.819,
          0.736,
          j % 3 === 0 ? '#f39b67' : j % 3 === 1 ? '#e98faa' : '#a8c54a',
        )
    }
  }
  for (const x of [-15, 2.9, 15]) {
    b.box(x, 3.111, -8.801, 5.473, 1.093, 0.144, navy)
    b.box(x, 2.538, -8.792, 5.488, 0.099, 0.156, light)
    for (const s of [-1, 1]) b.box(x + s * 2.276, 3.754, -8.8, 0.062, 1.209, 0.061, metal)
    decal(parent, station, x, 3.123, -8.718, 5.39, 1.024)
  }
  b.box(-3.606, 1.462, -10.36, 5.523, 2.928, 1.48, '#ede5d6')
  b.box(-3.606, 1.277, -9.613, 5.215, 2.019, 0.074, '#3e5b68')
  for (let i = 0; i < 8; i++) {
    const x = -6.029 + i * 0.693
    b.box(x, 1.371, -9.524, 0.083, 2.225, 0.101, metal)
    b.box(x, 2.531, -9.248, 0.695, 0.103, 0.921, i % 2 ? ivory : color, 0.261)
    b.box(x, 2.374, -8.806, 0.695, 0.197, 0.08, i % 2 ? ivory : color)
  }
  b.box(-3.606, 3.064, -9.804, 5.739, 0.738, 0.666, color)
  label(parent, shop, -3.606, 3.072, -9.456, 5.577, 0.602, color)

  if (number === 7) {
    const towerX = 6.81
    for (const s of [-1, 1]) {
      b.box(towerX + s * 1.474, 4.879, -19.58, 0.442, 10.628, 0.448, steel)
      for (let j = 0; j < 4; j++)
        b.beam(
          towerX + s * 1.474,
          2.43 * j,
          -19.56,
          towerX - s * 1.474,
          2.43 * (j + 1),
          -19.56,
          0.156,
          0.155,
          metal,
        )
    }
    b.rod(towerX, 11.339, -19.47, 2.109, 3.518, roof)
    for (const y of [9.592, 10.364, 12.137, 13.031]) b.rod(towerX, y, -19.47, 2.147, 0.167, steel)
    b.cone(towerX, 13.863, -19.47, 4.881, 1.672, 4.881, metal)
    label(parent, 'BD', towerX, 11.237, -17.308, 1.249, 1.157, '#d33232')
    for (const x of [-6.31, -8.668]) {
      b.rod(x, 5.617, -18.231, 0.713, 12.579, wall)
      for (let j = 0; j < 6; j++)
        b.rod(x, 11.885 - j * 0.744, -18.231, 0.726, 0.736, j % 2 ? '#cc503e' : '#f8e9da')
    }
  }
  if (number === 4) {
    for (let i = -2; i <= 2; i++) {
      const x = 8.158 * i
      b.box(x, 5.896, -17.351, 8.064, 3.44, 4.976, '#b47259')
      b.box(x, 7.673, -17.383, 8.118, 0.252, 5.144, '#edc9a7')
      b.box(x, 8.224, -16.226, 8.127, 0.211, 2.922, '#965342', 0.372)
      b.box(x, 8.224, -18.764, 8.127, 0.211, 2.922, '#965342', -0.372)
      for (let j = -2; j <= 2; j++) {
        b.box(x + j * 1.556, 6.265, -14.834, 1.285, 1.844, 0.112, '#efcda9')
        b.box(x + j * 1.556, 6.263, -14.737, 1.058, 1.611, 0.109, '#374f65')
        b.box(x + j * 1.556, 6.124, -14.646, 1.111, 0.087, 0.083, '#efcda9')
      }
    }
  }
  ground.finish()
  b.finish()
  led.finish()
}

// A diversion can put the player back on the network at a different station.
// All nameplates share one redraw per color when that happens.
function stationNames() {
  const surfaces = new Map<string, ReturnType<typeof paintSurface>>()
  let station = ''
  return {
    texture(bg: string) {
      if (!surfaces.has(bg)) surfaces.set(bg, paintSurface(736, 144))
      return surfaces.get(bg)!.texture
    },
    paint(w: WorldFrame) {
      if (w.station === station) return
      station = w.station
      for (const [bg, { context: c, texture }] of surfaces) {
        c.fillStyle = bg
        c.fillRect(0, 0, 736, 144)
        c.fillStyle = 'white'
        c.font = 'bold 102px Arial'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(station, 368, 76, 674)
        texture.needsUpdate = true
      }
    },
  }
}

function boardSurface() {
  const { texture, context: c } = paintSurface(1280, 492)
  let previous = ''
  function paint(w: WorldFrame) {
    const key = [
      w.clock,
      w.station,
      w.platform,
      w.departure,
      ...tracks.map((n) => {
        const l = w.lines[n]
        return [l.name, l.destination, l.status, l.delay].join(':')
      }),
    ].join('/')
    if (key === previous) return
    previous = key
    c.fillStyle = '#0a1f42'
    c.fillRect(0, 0, 1280, 492)
    c.fillStyle = '#173765'
    c.fillRect(0, 0, 1280, 101)
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillStyle = 'white'
    c.font = 'bold 62px Arial'
    c.fillText('Abfahrt', 29, 57)
    c.font = '35px Arial'
    c.fillStyle = '#b8cde7'
    c.fillText('Departures', 292, 62)
    c.font = 'bold 50px Arial'
    c.fillStyle = ivory
    c.fillText(w.station, 671, 57, 331)
    c.fillStyle = yellow
    c.font = 'bold 65px Arial'
    c.fillText(w.clock, 1069, 57, 181)
    tracks.forEach((n, j) => {
      const line = w.lines[n],
        y = 101 + j * 129,
        highlight = w.platform === n
      const color = themes[n].color
      c.fillStyle = highlight ? '#244d75' : j % 2 ? '#122e55' : '#091d39'
      c.fillRect(0, y, 1280, 127)
      if (highlight) {
        c.fillStyle = yellow
        c.fillRect(0, y, 10, 127)
      }
      c.fillStyle = color
      c.fillRect(28, y + 15, 102, 97)
      c.font = 'bold 81px Arial'
      c.fillStyle = 'white'
      c.fillText(String(n), 53, y + 70)
      c.font = 'bold 47px Arial'
      c.fillText(w.departure, 157, y + 66, 132)
      c.fillStyle = '#d13240'
      c.fillRect(320, y + 30, 144, 69)
      c.fillStyle = 'white'
      c.font = 'bold 40px Arial'
      c.fillText(line.name, 333, y + 68, 119)
      c.font = 'bold 54px Arial'
      c.fillText(line.destination, 491, y + 66, 344)
      const late = line.delay > 0
      c.font = 'bold 43px Arial'
      const cancelled = line.status === 'Fällt aus' || line.status === 'Gesperrt'
      c.fillStyle = cancelled ? '#ff9d98' : late ? '#ffda79' : '#98ebcb'
      c.fillText(line.status || 'planmäßig', 857, y + (late && !cancelled ? 42 : 65), 389)
      if (late && !cancelled) {
        c.font = 'bold 38px Arial'
        c.fillText('+' + line.delay + ' min', 857, y + 92, 389)
      }
    })
    texture.needsUpdate = true
  }
  return { texture, paint }
}

function clockFace() {
  const { texture, context: c } = paintSurface(256, 256)
  let previous = ''
  return {
    texture,
    paint(w: WorldFrame) {
      if (previous === w.clock) return
      previous = w.clock
      c.fillStyle = '#fffbec'
      c.beginPath()
      c.arc(128, 128, 127, 0, Math.PI * 2)
      c.fill()
      c.save()
      c.translate(128, 128)
      c.fillStyle = navy
      for (let i = 0; i < 60; i++) {
        const big = i % 5 === 0
        c.fillRect(big ? -5 : -1.6, -122, big ? 10 : 3.2, big ? 24 : 11)
        c.rotate(Math.PI / 30)
      }
      const [h, m] = w.clock.split(':').map(Number)
      const hour = ((h + m / 60) * Math.PI) / 6
      c.rotate(hour)
      c.fillRect(-6, -76, 12, 93)
      c.rotate((m * Math.PI) / 30 - hour)
      c.fillRect(-5, -100, 10, 113)
      c.fillStyle = '#db2c39'
      c.beginPath()
      c.arc(0, 0, 9, 0, Math.PI * 2)
      c.fill()
      c.restore()
      texture.needsUpdate = true
    },
  }
}

function signs(parent: T.Object3D, n: Track, clock: T.Texture, screen: T.Texture, station: T.Texture) {
  const b = new Builder(parent),
    led = new Builder(parent, false, true)
  const { color, light } = themes[n]
  // Tilt the board toward the tracks' eastern staircase.
  b.box(-4.5, 3.54, 1.7, 5.222, 2.1, 0.211, navy, 0, 0.35)
  b.box(-4.5, 4.663, 1.7, 5.286, 0.147, 0.289, light, 0, 0.35)
  decal(parent, screen, -4.455, 3.54, 1.824, 5.094, 1.953, 0.35)
  for (const s of [-1, 1]) {
    const x = -4.5 + s * 2.206,
      z = 1.7 - s * 0.806
    b.rod(x, 1.236, z, 0.083, 2.621, steel)
    b.rod(x, 0.112, z, 0.168, 0.218, metal)
    b.rod(x, 0.91, z, 0.089, 0.211, light)
    ao(parent, x, z, 0.869, 0.77)
  }
  b.box(-1.884, 3.25, 0.857, 0.715, 0.073, 0.102, steel)
  b.box(-1.533, 3.25, 1.047, 0.078, 0.073, 0.421, steel)
  b.box(-1.533, 3.25, 1.284, 0.47, 0.413, 0.303, metal)
  for (let i = 0; i < 7; i++) b.box(-1.533, 3.106 + i * 0.05, 1.443, 0.432, 0.022, 0.03, navy)
  b.box(8.765, 2.28, 0.286, 0.123, 4.56, 0.124, steel)
  b.box(8.765, 0.38, 0.286, 0.252, 0.747, 0.276, metal)
  b.box(6.736, 4.462, 0.286, 4.136, 0.116, 0.192, steel)
  b.beam(8.761, 3.462, 0.286, 8.084, 4.422, 0.286, 0.078, 0.079, steel)
  b.box(5.875, 3.68, 0.286, 2.317, 1.406, 0.187, navy)
  label(parent, 'Gleis', 5.229, 3.675, 0.388, 0.882, 0.468, navy)
  label(parent, String(n), 6.357, 3.675, 0.39, 1.173, 1.294, color)
  led.box(5.876, 2.928, 0.311, 2.325, 0.084, 0.162, light)
  b.rod(7.809, 3.747, 0.29, 0.585, 0.211, navy, unit)
  b.box(7.812, 4.352, 0.288, 0.096, 0.279, 0.091, metal)
  decal(parent, clock, 7.809, 3.747, 0.411, 1.109, 1.109, 0, 0, true)
  for (const x of [-14.309, 14.4]) {
    b.box(x, 3.239, 0.148, 4.245, 0.976, 0.177, navy)
    b.box(x, 2.707, 0.143, 4.252, 0.082, 0.17, color)
    if (x < 0) b.box(x + 1.862, 1.509, 0.148, 0.113, 2.863, 0.106, steel)
    label(parent, String(n), x - 1.6, 3.235, 0.243, 0.891, 0.909, color)
    decal(parent, station, x + 0.475, 3.234, 0.243, 3.127, 0.661)
  }
  b.finish()
  led.finish()
}

// The lift's glazed enclosure sits at the back edge of the walkable strip.
// Keep it low and fade it near the camera so the player remains visible.
function islandLift(parent: T.Object3D, n: Track) {
  const b = new Builder(parent)
  b.box(8, 1.47, 5.49, 2.68, 2.911, 1.858, '#7f969d')
  b.box(8, 1.41, 6.435, 2.556, 2.808, 0.098, metal)
  for (const s of [-1, 1]) {
    b.box(8 + s * 0.497, 1.277, 6.499, 0.967, 2.45, 0.063, '#b4c6ce')
    b.box(8 + s * 0.492, 1.678, 6.532, 0.628, 1.016, 0.043, '#3f5e73')
    b.box(8 + s * 0.498, 1.677, 6.564, 0.516, 0.929, 0.035, '#7494a7')
    b.box(8 + s * 1.193, 1.403, 6.52, 0.252, 2.72, 0.112, navy)
    b.box(8 + s * 1.359, 1.661, 5.492, 0.084, 1.519, 1.646, '#435f71')
  }
  b.box(8, 2.853, 6.492, 2.831, 0.496, 0.143, navy)
  b.box(8, 3.086, 5.512, 2.873, 0.164, 2.077, themes[n].color)
  b.rod(9.207, 1.575, 6.601, 0.072, 0.077, '#aae396', unit)
  b.rod(9.207, 1.341, 6.601, 0.072, 0.077, '#ffe68f', unit)
  label(b.group, '↑↓   Aufzug', 8, 2.836, 6.574, 2.538, 0.412, navy)
  const broken = new Builder(b.group)
  broken.box(8, 1.62, 6.668, 2.672, 0.532, 0.076, '#b93131', 0, 0, 0)
  label(broken.group, 'Außer Betrieb', 8, 1.625, 6.722, 2.487, 0.509, '#b93131')
  for (const s of [-1, 1]) {
    broken.beam(8 + s * 0.928, 0.125, 6.625, 8 - s * 0.917, 2.381, 6.625, 0.102, 0.049, yellow)
  }
  broken.finish()
  b.finish()
  const roof = floor(b.group, '↑↓', 8, 5.5, 1.95, 1.334, themes[n].color, 3.153)
  const surfaces: T.Material[] = []
  b.group.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    const m = (node.material = node.material.clone())
    m.transparent = true
    surfaces.push(m)
  })
  const badge = label(parent, 'Aufzug defekt', 7.668, 2.172, 0.427, 2.357, 0.529, '#c5302c')
  return (w: WorldFrame) => {
    broken.group.visible = badge.visible = w.brokenLift === n
    roof.visible = !broken.group.visible
    const z = w.player.z - bases[n]
    const hide = Math.min(1, Math.max(0, 2.805 - Math.abs(w.player.x - 7.575)))
    for (const surface of surfaces) surface.opacity = z < 4.2 && z >= 0.2 ? 1 - 0.98 * hide : 1
  }
}

function stairs(parent: T.Object3D, n: Track, east: boolean) {
  const b = new Builder(parent),
    detail = new Builder(parent, false)
  const { color, light } = themes[n]
  const x = east ? 17 : -17,
    end = east ? 31 : -34
  const length = Math.hypot(end - x, deck),
    angle = Math.atan(deck / (end - x))
  const center = (x + end) / 2
  b.box(center, deck / 2 - 0.429, 3.1, length, 0.637, 4.879, steel, 0, 0, angle)
  if (east) {
    for (let i = 0; i < 40; i++) {
      const xx = x + ((i + 0.5) * (end - x)) / 40,
        h = ((i + 0.5) * deck) / 40
      detail.box(xx, h - 0.119, 3.1, 0.354, 0.236, 4.629, '#b3b7b2')
      detail.box(xx - 0.133, h + 0.008, 3.1, 0.069, 0.021, 4.588, i % 5 === 0 ? yellow : '#fffbea')
      detail.box(xx - 0.174, h - 0.105, 3.1, 0.018, 0.112, 4.608, metal)
      for (const s of [-1, 1]) detail.box(xx, h + 0.011, 3.1 + 1.776 * s, 0.351, 0.023, 0.174, color)
    }
  } else {
    detail.box(center, deck / 2 - 0.071, 3.1, length, 0.132, 4.628, '#a8b7b6', 0, 0, angle)
    for (const s of [-1, 1])
      detail.box(center, deck / 2 + 0.011, 3.1 + 1.811 * s, length, 0.027, 0.169, light, 0, 0, angle)
    for (let j = 1; j < 34; j++)
      detail.box(
        x + ((end - x) * j) / 34,
        (deck * j) / 34 + 0.01,
        3.1,
        0.044,
        0.02,
        3.381,
        ivory,
        0,
        0,
        angle,
      )
  }
  for (const side of [-1, 1]) {
    const z = 3.1 + side * 2.36
    for (let i = 0; i <= 10; i++)
      b.box(x + ((end - x) * i) / 10, (deck * i) / 10 + 0.452, z, 0.087, 1.188, 0.091, metal)
    for (const [h, width, paint] of [
      [-0.141, 0.321, color],
      [0.485, 0.069, metal],
      [1.035, 0.13, light],
    ] as const) {
      b.box(center, deck / 2 + h, z, length, width, 0.146, paint, 0, 0, angle)
    }
    b.box(center, deck / 4 - 0.362, z, 1.013, deck / 2, 0.488, metal)
  }
  b.box(center, deck / 2 + 2.123, 0.677, 4.27, 0.813, 0.132, navy)
  b.box(center, deck / 2 + 1.173, 0.677, 0.096, 1.631, 0.098, steel)
  label(
    parent,
    east ? '←  Gleis ' + n : 'Gleis ' + n + '  →',
    center,
    deck / 2 + 2.132,
    0.752,
    4.191,
    0.752,
    color,
  )
  b.finish()
  detail.finish()
  if (!east) return
  const fences = new Builder(parent)
  // Matching physical barriers at both ends of a closed staircase.
  for (const [xx, h] of [
    [17.18, 0],
    [30.82, deck],
  ]) {
    for (const dz of [1.32, 4.86]) {
      fences.box(xx, h + 0.56, dz, 0.146, 1.104, 0.108, navy)
      fences.box(xx, h + 0.071, dz, 0.668, 0.143, 0.236, metal)
    }
    for (let i = 0; i < 12; i++) {
      fences.box(xx, h + 0.817, 1.134 + i * 0.356, 0.147, 0.339, 0.36, i % 2 ? ivory : '#df3623')
      fences.box(xx, h + 0.312, 1.134 + i * 0.356, 0.137, 0.154, 0.36, i % 2 ? '#df3623' : ivory)
    }
    if (h === deck) {
      // Replace the upper landing's normal direction sign.
      label(fences.group, 'Gesperrt', 32.037, deck + 1.538, 0.644, 4.853, 0.744, '#be302c')
      continue
    }
    fences.box(xx, h + 1.777, 1.135, 2.582, 0.554, 0.123, '#be302c')
    fences.box(xx, h + 1.248, 1.142, 0.092, 0.767, 0.132, navy)
    label(fences.group, 'Gesperrt', xx, h + 1.776, 1.212, 2.496, 0.487, '#be302c')
  }
  return fences.finish()
}

function terminalShops(parent: T.Object3D) {
  const b = new Builder(parent),
    led = new Builder(parent, false, true)
  b.box(46.015, deck + 1.97, -26, 5.096, 4.075, 86, '#e1d6bf')
  b.box(45.516, deck + 4.38, -26, 6.45, 0.38, 86, steel)
  b.box(45.516, deck + 4.726, -26, 6.53, 0.359, 86, '#9b5147')
  b.box(42.449, deck + 4.177, -26, 0.073, 0.237, 86, '#e9c289')
  // Counter fronts face diagonally up the hall, readable from the player camera.
  const fronts = [
    [10, 'KIOSK', '#106387'],
    [3.4, 'Reisebüro', '#567067'],
    [-4.5, 'Brezelhaus', '#a6532f'],
    [-12, 'Information', '#cb3735'],
    [-19.45, 'Blumen', '#305e41'],
    [-26.8, 'Presse', '#275986'],
    [-34.4, 'Kaffee', '#6a3d2c'],
    [-42, 'Fahrkarten', '#cd3231'],
    [-49, 'Fundbüro', '#38607a'],
    [-56.61, 'Bäckerei', '#946337'],
    [-64.25, 'Reiseservice', '#245e87'],
  ] as const
  for (const [z, name, color] of fronts) {
    const special = name === 'Fahrkarten' || name === 'Information'
    b.box(43.374, deck + 1.539, z, 0.29, 3.126, 6.13, '#32475a')
    b.box(43.138, deck + 0.433, z, 0.28, 0.826, 5.747, color)
    for (let i = 0; i < 5; i++) {
      const dz = z + (i - 2) * 1.208
      b.box(43.163, deck + 1.609, dz, 0.146, 2.973, 0.126, metal)
      if (!special)
        led.box(43.216, deck + 1.794, dz - 0.534, 0.069, 1.841, 0.886, i % 2 ? '#f8cb83' : '#8cb8c0')
    }
    b.box(43.178, deck + 2.903, z, 0.689, 0.871, 6.233, color)
    label(
      parent,
      name === 'Information' ? 'Reisezentrum' : name,
      42.817,
      deck + 2.905,
      z,
      5.042,
      0.791,
      color,
      ivory,
      -unit,
    )
    for (let i = 0; i < 11; i++)
      b.box(
        42.751,
        deck + 2.465,
        z + (i - 5) * 0.546,
        1.232,
        0.119,
        0.549,
        i % 2 ? ivory : color,
        0,
        0,
        0.187,
      )
    b.box(43.144, deck + (name === 'Information' ? 1 : 0.878), z, 0.411, 0.167, 5.929, '#d2ba92')
    // A perpendicular blade sign can be read from either side of the corridor.
    b.box(41.717, deck + 3.747, z - 2.931, 2.723, 0.811, 0.187, navy)
    label(parent, name, 41.712, deck + 3.75, z - 2.815, 2.691, 0.763, color)
    if (name === 'Information') {
      b.box(43.21, deck + 1.296, z, 0.357, 0.513, 0.877, navy)
      b.box(43.032, deck + 1.324, z, 0.029, 0.358, 0.684, '#548abc')
      floor(parent, 'Info   →', 41.069, z, 3.231, 1.41, color, deck)
    } else if (name === 'Fahrkarten') {
      for (const s of [-1, 1]) {
        const zz = z + s * 0.981
        b.box(43.244, deck + 1.057, zz, 0.438, 2.119, 1.289, '#d63134')
        b.box(43.018, deck + 1.32, zz, 0.027, 1.011, 1.152, navy)
        b.box(42.985, deck + 1.461, zz, 0.031, 0.617, 0.841, '#1b5b79')
        label(parent, 'Tickets', 42.963, deck + 1.613, zz, 0.784, 0.221, navy, ivory, -unit)
        for (const row of [-1, 1])
          for (const col of [-1, 1])
            led.box(
              42.967,
              deck + 1.35 + row * 0.069,
              zz + col * 0.195,
              0.015,
              0.115,
              0.354,
              row * col < 0 ? '#84c1e0' : '#f1dea8',
            )
        b.box(42.966, deck + 0.719, zz, 0.116, 0.213, 0.688, metal)
        b.box(42.89, deck + 0.753, zz, 0.052, 0.045, 0.597, navy)
      }
      floor(parent, 'Tickets   →', 41.069, z, 3.261, 1.41, color, deck)
    }
  }
  for (let i = 0; i < 15; i++) {
    const z = 15.1 - i * 5.91
    b.box(43.072, deck + 2.55, z, 0.213, 5.11, 0.198, steel)
    b.box(43.072, deck + 0.214, z, 0.283, 0.432, 0.294, metal)
    b.beam(43.107, deck + 3.71, z, 40.643, deck + 5.366, z, 0.113, 0.109, steel)
    b.box(41.767, deck + 5.352, z, 2.686, 0.13, 0.159, steel)
    led.box(40.795, deck + 5.222, z, 0.669, 0.134, 0.431, '#fff5b2')
  }
  b.finish()
  led.finish()
}

function bridge(parent: T.Object3D, east: boolean, board: T.Texture) {
  const left = east ? 31 : -41,
    right = east ? 43 : -34,
    front = east ? 17 : 9
  const mx = (left + right) / 2,
    mz = (front - 69) / 2,
    width = right - left
  const b = new Builder(parent),
    tiles = new Builder(parent, false)
  // The camera follows from the south. Hide high objects while crossing them.
  const overhead: { node: T.Group; z: number }[] = []
  function overheadAt(z: number) {
    const item = new Builder(parent)
    overhead.push({ node: item.group, z })
    return item
  }
  const open = east ? left : right,
    opposite = east ? right : left
  const colors = ['#d3c9b9', '#d6d2c7', '#dbd7cc', '#d0cdc3', '#cdc7bc']
  tiles.box(mx, deck - 0.365, mz, width + 0.481, 0.58, front + 69.31, '#827e7b')
  const n = east ? 8 : 5
  for (let j = 0; j < front + 69; j++)
    for (let i = 0; i < n; i++) {
      tiles.box(
        left + (width * (i + 0.5)) / n,
        deck - 0.042,
        -68.5 + j,
        width / n - 0.013,
        0.084,
        0.985,
        colors[(i * j + i * 3 + j) % 5],
      )
    }
  for (const x of [left - 0.185, right + 0.185]) {
    b.box(x, deck - 0.317, mz, 0.194, 0.77, front + 69.57, navy)
    b.box(x, deck + 0.085, mz, 0.247, 0.086, front + 69.63, ivory)
    for (let i = 0; i < 4; i++) {
      const z = 11 - 24 * i
      b.box(x, deck / 2 - 1.144, z, 0.759, deck + 1.082, 1.073, metal)
      for (const s of [-1, 1]) b.beam(x, deck - 3, z, x, deck - 0.721, z + s * 3.192, 0.325, 0.335, steel)
    }
  }
  // Continuous tactile spine and colored branch stripes from each landing.
  for (const s of [-1, 1]) {
    tiles.box(mx + s * 0.183, deck + 0.009, mz, 0.062, 0.015, front + 69, '#fff0b5')
    tiles.box(mx + s * 0.093, deck + 0.009, mz, 0.076, 0.015, front + 69, '#ecad38')
  }
  if (!east) {
    rail(b, opposite - 0.198, -69, opposite - 0.198, front, deck, steel)
    rail(b, left, front + 0.18, right, front + 0.18, deck, steel)
  }
  rail(b, left, -69.15, right, -69.15, deck, navy)
  let prev = -69
  for (const track of [...tracks].reverse()) {
    const z = bases[track] + 3.1,
      x = open + (east ? -0.15 : 0.15)
    rail(b, x, prev, x, z - 2.531, deck, steel)
    prev = z + 2.561
    const { color, light } = themes[track]
    tiles.box((open + mx) / 2, deck + 0.014, z, Math.abs(open - mx), 0.024, 2.293, color)
    tiles.box((open + mx) / 2, deck + 0.016, z + 1.181, Math.abs(open - mx), 0.021, 0.096, light)
    floor(
      parent,
      east ? '←  Gleis ' + track : track + '  →',
      (open + mx) / 2,
      z,
      Math.abs(open - mx) * 0.923,
      1.926,
      color,
      deck + 0.003,
    )
    const gate = overheadAt(z - 2.56)
    gate.box(x, deck + 2.071, z - 2.578, 0.148, 4.184, 0.175, steel)
    gate.box(x, deck + 3.106, z - 2.56, 2.481, 2.004, 0.137, color)
    gate.box(x, deck + 2.034, z - 2.556, 2.5, 0.147, 0.162, light)
    label(gate.group, String(track), x, deck + 3.133, z - 2.467, 2.411, 1.923, color)
    const signX = x + (east ? 1.187 : -1.187)
    gate.box(signX, deck + 1.536, z - 2.572, 4.877, 0.764, 0.137, navy)
    label(gate.group, east ? '↙  Treppe' : 'Rampe  ↘', signX, deck + 1.537, z - 2.479, 4.813, 0.709, navy)
    gate.finish()
  }
  rail(b, open + (east ? -0.15 : 0.15), prev, open + (east ? -0.15 : 0.15), front, deck, steel)

  for (const z of [-14.45, -23.3, -45.15, -54.4]) {
    const north = z < -28 ? '7  ↑' : '6 · 7  ↑',
      south = z < -28 ? '4 · 6  ↓' : '4  ↓'
    floor(parent, north, mx + (east ? 1.679 : 1.482), z, 2.601, 1.422, navy, deck)
    floor(parent, south, mx - (east ? 1.679 : 1.482), z, 2.601, 1.422, navy, deck)
  }
  const screens: T.Group[] = []
  if (east) {
    terminalShops(parent)
    for (const z of [1.6, -30.4, -62.4]) {
      const signs = new Builder(parent)
      signs.group.position.set(mx, deck + 4.966, z)
      signs.box(0, 0, 0, 8.118, 3.176, 0.214, navy)
      signs.box(0, 1.614, 0, 8.222, 0.087, 0.231, metal)
      signs.box(0, -1.616, 0, 8.239, 0.071, 0.241, steel)
      signs.box(0, 2.687, 0, 12.511, 0.172, 0.177, steel)
      for (const s of [-1, 1]) {
        signs.box(s * 3.261, 2.031, 0, 0.086, 1.29, 0.109, steel)
        signs.beam(s * 4.05, 1.479, 0, s * 5.881, 2.69, 0, 0.115, 0.118, steel)
        signs.box(s * 6.164, 1.379, 0, 0.113, 2.601, 0.121, steel)
      }
      decal(signs.group, board, 0, 0, 0.127, 7.925, 3.039)
      screens.push(signs.finish())
    }
    for (const z of [-8, -24, -39, -56, 12]) {
      const canopy = overheadAt(z)
      oakPlanter(canopy, 30.198, deck, z, 3.13)
      b.box(30.297, deck - 0.243, z, 1.913, 0.481, 1.712, steel)
      canopy.box(30.19, deck + 3.264, z + 0.719, 0.172, 6.533, 0.189, steel)
      canopy.beam(30.19, deck + 4.167, z + 0.719, 32.429, deck + 5.927, z + 0.719, 0.167, 0.178, steel)
      canopy.box(31.341, deck + 5.967, z + 0.719, 2.719, 0.135, 0.205, steel)
      canopy.box(32.494, deck + 5.811, z + 0.719, 0.706, 0.176, 0.498, '#ffecbc')
      canopy.finish()
    }
    floor(parent, '↑  4   ·   6   ·   7', 37, 7.123, 6.34, 1.829, navy, deck + 0.008)
  } else {
    for (const z of [-66, -48, -36, -14, -2]) {
      const lamp = overheadAt(z)
      lamp.box(-41.251, deck + 2.103, z, 0.13, 4.32, 0.132, steel)
      lamp.box(-40.524, deck + 4.288, z, 1.714, 0.123, 0.114, steel)
      lamp.box(-39.821, deck + 4.157, z, 0.579, 0.117, 0.516, '#fff1c1')
      label(lamp.group, 'Westhalle', -40.345, deck + 2.679, z, 2.095, 0.44, navy)
      lamp.finish()
    }
  }
  b.finish()
  tiles.finish()
  return (w: WorldFrame) => {
    for (const item of overhead) {
      const dz = w.player.z - item.z
      item.node.visible = dz >= -0.75 && dz <= 45
    }
    for (const sign of screens) {
      const dz = w.player.z - sign.position.z
      sign.visible = dz > 1.82 && dz < 36
    }
  }
}

function busStop(parent: T.Object3D) {
  const b = new Builder(parent),
    green = '#177045',
    gold = '#ffd837'
  b.box(37, deck - 0.372, 20.696, 63, 0.733, 7.369, '#50575d')
  for (let i = 0; i < 32; i++) {
    b.box(i * 2 + 5, deck + 0.008, 20.725, 1.276, 0.019, 0.084, trim)
    b.box(i * 2 + 5, deck + 0.008, 17.356, 1.486, 0.019, 0.11, gold)
  }
  b.box(37, deck - 0.024, 17.011, 12.234, 0.137, 0.103, metal)
  b.rod(30.87, deck + 1.65, 14.542, 0.061, 3.43, navy)
  b.rod(30.87, deck + 3.338, 14.542, 0.648, 0.132, green, unit)
  b.rod(30.87, deck + 3.338, 14.62, 0.586, 0.058, gold, unit)
  for (const s of [-1, 1]) b.box(30.87 + s * 0.217, deck + 3.338, 14.665, 0.134, 0.671, 0.047, green)
  b.box(30.87, deck + 3.338, 14.672, 0.439, 0.104, 0.052, green)
  b.box(30.87, deck + 2.341, 14.594, 3.323, 0.57, 0.111, green)
  label(parent, 'Ersatzverkehr', 30.87, deck + 2.345, 14.657, 3.248, 0.537, green)
  floor(parent, 'Bussteig B   ↓', 37, 15.137, 4.408, 1.355, green, deck + 0.005)
  for (const x of [32.15, 41.85]) {
    b.box(x, deck + 0.328, 16.952, 0.153, 0.701, 0.144, metal)
    b.box(x, deck + 0.519, 16.952, 0.159, 0.124, 0.152, ivory)
  }
  b.finish()
}

function networkIsland(
  parent: T.Group,
  n: Track,
  clock: T.Texture,
  screen: T.Texture,
  names: ReturnType<typeof stationNames>,
  seating: (group: T.Object3D) => void,
) {
  const island = new T.Group(),
    close = new T.Group()
  island.position.z = bases[n]
  parent.add(island)
  island.add(close)
  track(island, n)
  oppositeHall(island, n, names.texture(themes[n].color))
  passengerIsland(island, n)
  seating(close)
  vending(close)
  signs(close, n, clock, screen, names.texture(navy))
  const lift = islandLift(close, n)
  const barriers = stairs(island, n, true)!
  stairs(island, n, false)
  const vehicle = serviceTrain(island)
  return (w: WorldFrame) => {
    const dz = w.player.z - island.position.z
    island.visible = dz >= -14 && dz <= 55
    if (!island.visible) return
    close.visible = dz >= -5 && dz < 23
    barriers.visible = w.closedEast === n
    if (close.visible) lift(w)
    vehicle(w.lines[n], w.split === n, w.player.x, dz)
  }
}

export function terminal(
  scene: T.Scene,
  seating: (group: T.Object3D) => void,
  city: (group: T.Object3D) => void,
) {
  const parent = new T.Group(),
    skyline = new T.Group()
  scene.add(parent)
  parent.add(skyline)
  skyline.position.z = -64
  city(skyline)
  const base = new Builder(parent, false)
  base.box(0, -1.71, -38, 232, 1.072, 174, '#839c70')
  for (let i = 0; i < 32; i++) {
    const x = (i - 16) * 4.891,
      y = 4.785 + Math.cos(i) * 2.612
    base.box(x, y / 2 - 1, -107, 4.799, y, 4.622, '#829ea3')
  }
  // Rows of brick railway workshops sit beyond the parallel west passage.
  for (let i = 0; i < 8; i++) {
    const z = 5 - 12 * i
    const height = 7.6 + Math.sin(i * 1.25) * 1.5
    base.box(-59.223, height / 2 - 1.13, z, 13.512, height, 8.981, i % 2 ? '#b27556' : '#956a52')
    base.box(-59.223, height - 1.021, z, 13.651, 0.324, 9.163, '#435865')
    base.box(-59.223, height - 0.75, z, 13.761, 0.218, 9.233, '#a5a696')
    for (let j = -2; j < 3; j++) {
      base.box(-52.431, height - 3.314, z + j * 1.598, 0.144, 2.973, 1.193, '#264553')
      base.box(-52.331, height - 3.314, z + j * 1.598, 0.094, 0.155, 1.211, '#88765c')
    }
    if (i % 2 === 0) {
      base.box(-60.53, height + 1.116, z - 2.513, 1.201, 3.994, 1.206, '#865249')
      base.box(-60.53, height + 3.116, z - 2.513, 1.327, 0.267, 1.326, '#ded1ba')
    }
  }
  base.finish()
  const board = boardSurface(),
    names = stationNames(),
    clock = clockFace()
  const parts = tracks.map((n) => networkIsland(parent, n, clock.texture, board.texture, names, seating))
  const eastSide = new T.Group(),
    westSide = new T.Group()
  parent.add(eastSide, westSide)
  const east = bridge(eastSide, true, board.texture)
  const west = bridge(westSide, false, board.texture)
  busStop(eastSide)
  // The negotiating camera faces south, across the replacement bus lane.
  const south = skyline.clone()
  south.rotation.y = Math.PI
  south.position.set(38, deck, 12)
  eastSide.add(south)
  const verge = new Builder(south, false)
  verge.box(0, -0.7, -21, 68, 1.35, 17, '#8ba873')
  verge.box(0, -0.11, -13.7, 66, 0.31, 2.6, '#cfcbba')
  for (let i = 0; i < 10; i++)
    tree(verge, 21 - i * 5.2, 0, -15.7, 4.2 + Math.sin(i * 1.72), '#61934e', '#8aae57')
  verge.finish()
  return (w: WorldFrame) => {
    parent.visible = w.network && !w.travel
    if (!parent.visible) return
    board.paint(w)
    clock.paint(w)
    names.paint(w)
    eastSide.visible = w.player.x > -12
    westSide.visible = w.player.x < 12
    south.visible = w.vehicle === 'bus' && w.player.z > 1
    if (eastSide.visible) east(w)
    if (westSide.visible) west(w)
    for (const update of parts) update(w)
  }
}
