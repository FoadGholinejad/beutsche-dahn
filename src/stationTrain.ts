import * as THREE from 'three'
import { Builder, decal, glass, label, paintSurface } from './stationKit.ts'
import type { WorldFrame, LineState } from './world.ts'

const shadow = '#1a2532',
  aluminium = '#a5adb7',
  porcelain = '#ede9dc',
  trim = '#333a4a'
const livery = '#e52c3b'

function monogram() {
  const { texture, context: c } = paintSurface(240, 166)
  c.fillStyle = '#fffbec'
  c.fillRect(0, 0, 240, 166)
  c.lineWidth = 12
  c.strokeStyle = livery
  c.fillStyle = livery
  c.beginPath()
  c.roundRect(11, 11, 218, 144, 24)
  c.stroke()
  c.font = '1000 126px Arial'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillText('BD', 120, 90, 189)
  return texture
}

function carriageSeats(b: Builder, offset: number, antique: boolean) {
  const seat = antique ? '#78503a' : '#2f527e'
  const head = antique ? '#b27946' : '#6995bc'
  for (const s of [-1, 1]) {
    for (const [pos, dir] of [
      [1.65, 1],
      [2.62, -1],
      [3.16, 1],
      [4.09, -1],
    ]) {
      const x = offset + pos * s
      const d = dir * s
      for (const z of [-1.04, 1.04]) {
        b.box(x, 0.31, z, 0.29, 0.43, 0.43, '#59616d')
        b.box(x, 0.5, z, 0.52, 0.12, 0.68, seat)
        b.box(x - d * 0.25, 0.89, z, 0.1, 0.79, 0.69, seat, 0, 0, 0.085 * d)
        b.box(x - d * 0.28, 1.24, z, 0.135, 0.22, 0.52, head, 0, 0, 0.085 * d)
        b.box(x - d * 0.285, 1.32, z, 0.155, 0.13, 0.26, porcelain, 0, 0, 0.085 * d)
        for (const z2 of [z - 0.327, z + 0.327]) {
          b.box(x - 0.04 * d, 0.74, z2, 0.33, 0.06, 0.05, shadow)
          b.box(x - 0.18 * d, 0.65, z2, 0.055, 0.16, 0.05, shadow)
        }
      }
    }
  }
}

function door(parent: THREE.Object3D, x: number, s: number, antique: boolean) {
  const b = new Builder(parent)
  b.group.position.set(x, 0, 1.53)
  const paint = antique ? '#6c4a37' : '#e6e5d9'
  b.box(s * 0.461, 1.357, 0, 0.907, 2.553, 0.094, trim)
  b.box(s * 0.461, 1.365, 0.058, 0.834, 2.48, 0.055, paint)
  b.box(s * 0.461, 1.365, -0.055, 0.834, 2.48, 0.055, paint)
  for (const z of [-0.096, 0.096]) {
    b.box(s * 0.465, 1.72, z, 0.612, 1.375, 0.036, shadow)
    b.box(s * 0.465, 1.72, z + Math.sign(z) * 0.022, 0.515, 1.265, 0.025, antique ? '#233738' : '#45627d')
    b.box(s * 0.465, 1.63, z + Math.sign(z) * 0.04, 0.52, 0.045, 0.009, antique ? '#efc985' : '#f1f0e2')
    b.box(s * 0.465, 0.179, z, 0.836, 0.1, 0.018, aluminium)
  }
  b.box(s * 0.203, 0.94, 0.096, 0.178, 0.178, 0.07, shadow)
  b.rod(s * 0.203, 0.94, 0.144, 0.062, 0.032, '#83dc73', Math.PI / 2)
  b.box(s * 0.147, 0.885, -0.1, 0.07, 0.29, 0.09, antique ? '#dbb55d' : '#ffb12f')
  return b.finish()
}

// Switch the bodywork without building a duplicate train or recolouring its interior.
function expressPaint(body: THREE.Group) {
  const local = new THREE.Color(livery),
    stripe = new THREE.Color('#f4eedb')
  const pearl = new THREE.Color('#f3f5fc')
  const sample = new THREE.Color()
  const areas: { mesh: THREE.InstancedMesh; index: number; band: boolean }[] = []
  body.traverse((child) => {
    if (!(child instanceof THREE.InstancedMesh) || !child.instanceColor) return
    for (let index = 0; index < child.count; index++) {
      child.getColorAt(index, sample)
      const color = sample.getHex()
      if (color === local.getHex() || color === stripe.getHex()) {
        areas.push({ mesh: child, index, band: color === stripe.getHex() })
      }
    }
  })
  let applied = false
  return (express: boolean) => {
    if (applied === express) return
    applied = express
    for (const { mesh, index, band } of areas) {
      mesh.setColorAt(index, express ? (band ? local : pearl) : band ? stripe : local)
      mesh.instanceColor!.needsUpdate = true
    }
  }
}

function locomotive(parent: THREE.Group, antique: boolean) {
  const b = new Builder(parent),
    led = new Builder(parent, false, true)
  const red = antique ? '#174b4b' : livery
  const ivory = antique ? '#dca95e' : '#f4eedb'
  const top = antique ? '#325053' : '#bdc9ce'
  const gold = antique ? '#dca95e' : '#f8bc29'
  const panels = antique ? '#64482f' : '#e0ddcd'
  const rail = antique ? '#dab95b' : '#b5c5ce'
  const bd = monogram()
  const leaves: { leaf: THREE.Group; sign: number }[] = []
  const destination = paintSurface(900, 125)
  const rear = paintSurface(900, 125)
  for (const x of [0, -12]) {
    // Bogies, high platform, threshold plate and interior aisle.
    b.box(x, -0.3, 0, 11.86, 0.45, 2.96, shadow)
    b.box(x, -0.01, 0, 11.93, 0.18, 3.15, trim)
    b.box(x, 0.082, 0, 11.94, 0.014, 2.98, antique ? '#775238' : '#697581')
    b.box(x, 0.096, 0, 11.95, 0.013, 1.14, antique ? '#674438' : '#536674')
    b.box(x, 0.108, 0, 2.46, 0.01, 2.96, antique ? '#7b573b' : '#7c8794')
    b.box(x, 0.085, 1.655, 1.874, 0.08, 0.23, aluminium)
    b.box(x, 0.122, 1.754, 1.878, 0.02, 0.058, gold)
    for (const w of [-4.25, -3.18, 3.18, 4.25]) {
      for (const z of [-0.7, 0.7]) {
        b.rod(x + w, -0.614, z, 0.355, 0.182, shadow, Math.PI / 2)
        b.rod(x + w, -0.614, z + Math.sign(z) * 0.096, 0.227, 0.03, '#47505b', Math.PI / 2)
      }
    }
    // Continuous passenger saloon. Keep the centre line unobstructed for the travelling camera.
    for (const z of [-1, 1]) {
      const dz = z * 1.508
      const last = x === 0 ? 5.86 : 5.965
      const start = -5.965
      const w = last - start
      const mid = x + (start + last) * 0.5
      for (const [left, right] of [
        [start, -0.934],
        [0.934, last],
      ]) {
        const half = x + (left + right) * 0.5
        b.box(half, 0.485, dz, right - left, 0.854, 0.158, red)
        b.box(half, 0.952, dz, right - left, 0.15, 0.163, shadow)
        b.box(half, 0.707, dz, right - left, 0.152, 0.176, ivory)
        b.box(half, 0.168, dz, right - left, 0.072, 0.178, antique ? '#d0a956' : '#a2acb8')
        b.box(half, 0.559, z * 1.414, right - left, 0.945, 0.062, panels)
        b.box(half, 1.025, z * 1.395, right - left, 0.05, 0.123, rail)
      }
      b.box(mid, 2.744, dz, w, 0.286, 0.169, shadow)
      b.box(mid, 2.919, dz, w, 0.09, 0.171, ivory)
      b.box(mid, 3.018, dz, w, 0.164, 0.152, red)
      b.box(mid, 2.676, z * 1.394, w, 0.23, 0.087, panels)
      b.box(mid, 2.51, z * 1.226, w, 0.064, 0.412, rail)
      b.box(mid, 2.57, z * 1.013, w, 0.127, 0.067, rail)
      for (const s of [-1, 1]) {
        const end = x === 0 && s === 1 ? 4.56 : 5.94
        const pane = x + s * 2.73
        b.box(x + s * 1.018, 1.812, dz, 0.17, 1.594, 0.16, shadow)
        b.box(x + s * 1.021, 1.344, z * 1.421, 0.216, 2.523, 0.093, panels)
        b.box(x + s * 0.935, 1.344, z * 1.491, 0.076, 2.544, 0.196, trim)
        b.box(x + s * 2.86, 1.812, dz, 0.079, 1.584, 0.108, shadow)
        b.box(x + s * 2.86, 1.812, z * 1.432, 0.087, 1.584, 0.08, rail)
        b.box(x + s * (4.355 + end) * 0.5, 1.812, dz, end - 4.355, 1.594, 0.16, shadow)
        b.box(x + s * (4.355 + end) * 0.5, 1.812, z * 1.41, end - 4.355, 1.594, 0.085, panels)
        b.box(pane, 1.035, dz, 3.275, 0.062, 0.104, shadow)
        b.box(pane, 2.573, dz, 3.275, 0.076, 0.104, shadow)
        if (antique) {
          for (const mullion of [1.73, 2.291, 3.341, 3.88])
            b.box(x + s * mullion, 1.812, dz, 0.054, 1.548, 0.156, '#b68d4a')
          b.box(pane, 2.194, dz, 3.275, 0.059, 0.168, '#b68d4a')
        }
        glass(
          parent,
          pane,
          1.809,
          dz,
          3.265,
          1.515,
          0.03,
          antique ? 0.29 : 0.31,
          antique ? '#74d8ca' : '#395c7a',
        )
        b.rod(x + s * 1.178, 1.375, z * 0.823, 0.036, 2.546, gold)
        b.rod(x + s * 1.178, 2.027, z * 0.823, 0.044, 0.126, shadow)
        b.rod(x + s * 1.178, 0.876, z * 0.823, 0.044, 0.126, shadow)
        b.box(x + s * 1.171, 2.573, z * 0.92, 0.082, 0.093, 0.849, rail)
        if (z > 0 && end > 5) {
          label(parent, '2', x + s * 5.464, 2.12, 1.596, 0.407, 0.54, '#192532', ivory)
          b.box(x + s * 4.876, 1.795, 1.59, 0.396, 1.04, 0.029, red)
          b.box(x + s * 4.876, 1.57, 1.618, 0.224, 0.056, 0.031, porcelain)
          b.rod(x + s * 4.876, 2.085, 1.613, 0.133, 0.035, porcelain, Math.PI / 2)
        }
      }
      if (z > 0) {
        decal(parent, (x === 0 ? destination : rear).texture, x + 2.693, 2.733, 1.601, 2.958, 0.325)
        if (!antique) decal(parent, bd, x + 2.059, 0.436, 1.605, 0.519, 0.32)
        else label(parent, 'DR  •  03', x + 2.059, 0.437, 1.604, 0.994, 0.319, red, ivory)
      } else {
        b.box(x, 1.353, dz, 1.86, 2.598, 0.165, panels)
        for (const s of [-1, 1]) {
          b.box(x + s * 0.46, 1.767, dz + 0.097, 0.666, 1.275, 0.058, shadow)
          b.box(x + s * 0.46, 1.767, dz + 0.136, 0.579, 1.165, 0.029, antique ? '#1d393d' : '#3e5a70')
          b.box(x + s * 0.46, 1.723, dz + 0.158, 0.576, 0.051, 0.035, ivory)
          b.rod(x + s * 0.172, 0.945, dz + 0.141, 0.058, 0.068, gold, Math.PI / 2)
        }
        b.box(x, 1.3, dz + 0.087, 0.034, 2.543, 0.048, shadow)
        decal(parent, (x === 0 ? destination : rear).texture, x, 2.465, -1.193, 1.644, 0.207)
        b.box(x, 2.483, -1.25, 1.785, 0.265, 0.097, shadow)
      }
    }
    carriageSeats(b, x, antique)
    for (const s of [-1, 1]) {
      leaves.push({ leaf: door(parent, x, s, antique), sign: s })
      b.box(x + s * 1.054, 0.504, 1.608, 0.126, 0.583, 0.06, trim)
      b.box(x + s * 1.054, 0.73, 1.647, 0.068, 0.096, 0.022, '#c7eec1')
    }
    // Roof-mounted electrical equipment and light diffusers.
    b.box(x, 2.873, 0, 11.922, 0.416, 2.888, panels)
    b.box(x, 3.187, 0, 11.929, 0.4, 2.76, top)
    for (const z of [-1, 1]) {
      b.box(x, 3.204, z * 1.413, 11.9, 0.372, 0.236, top, -z * 0.735)
      led.box(x, 2.647, z * 0.539, 11.578, 0.05, 0.171, antique ? '#fedf9a' : '#fff7dd')
      b.box(x, 2.65, z * 0.78, 11.618, 0.073, 0.028, rail)
      b.box(x, 2.65, z * 0.342, 11.618, 0.073, 0.028, rail)
      b.box(x, 3.401, z * 0.914, 10, 0.072, 0.099, rail)
    }
    for (const sign of [-1, 1]) {
      const vent = x + sign * 3.743
      b.box(vent, 3.454, 0, 2.765, 0.218, 1.371, '#75818c')
      b.box(vent, 3.59, 0, 2.703, 0.103, 1.26, top)
      for (let i = 0; i < 10; i++) b.box(vent - 1.026 + i * 0.23, 3.656, 0, 0.13, 0.04, 1.192, '#55616f')
    }
  }
  b.box(-6, 1.373, 0, 0.164, 3.62, 2.87, shadow)
  b.box(-17.937, 1.408, 0, 0.149, 3.795, 3.13, red)
  b.box(-17.843, 1.392, 0, 0.112, 2.76, 2.917, panels)
  // Cab. The two raked glazing panels follow the sloping nose.
  b.box(6.136, 0.385, 0, 0.632, 1.021, 3.068, red)
  b.box(6.445, 0.671, 0, 0.139, 0.16, 3.085, ivory)
  b.box(6.217, -0.129, 0, 0.691, 0.332, 2.798, trim)
  b.box(6.29, -0.311, 0, 0.368, 0.232, 1.122, shadow)
  b.box(6.17, 0.828, 0, 0.547, 0.182, 2.94, shadow)
  b.box(6.172, 1.88, 0, 0.141, 2.195, 3.046, shadow, 0, 0, 0.257)
  b.box(5.842, 3.027, 0, 0.211, 0.296, 2.929, red, 0, 0, 0.258)
  b.box(5.224, 3.166, 0, 1.261, 0.146, 2.762, top)
  b.box(4.5, 1.361, 0, 0.092, 2.668, 2.894, panels)
  b.box(4.425, 1.288, 0, 0.063, 2.447, 0.925, trim)
  b.box(4.388, 1.761, 0, 0.039, 1.043, 0.717, '#456072')
  b.box(5.18, 0.542, 0.702, 0.575, 0.144, 0.58, trim)
  b.box(5.752, 0.911, 0, 0.481, 0.514, 2.449, shadow)
  b.box(5.73, 1.174, 0, 0.521, 0.048, 2.41, '#506279', 0, 0, 0.195)
  b.box(5.691, 1.218, 0.714, 0.144, 0.057, 0.48, '#9cc0cb', 0, 0, 0.195)
  for (const s of [-1, 1]) {
    b.box(6.3, 1.746, s * 0.746, 0.076, 1.514, 1.315, antique ? '#193234' : '#354e68', 0, 0, 0.257)
    b.box(6.342, 1.73, s * 0.805, 0.077, 0.08, 1.169, '#748493', 0, 0, 0.257)
    b.box(6.408, 1.496, s * 0.681, 0.081, 0.649, 0.037, shadow, 0, 0, 0.257)
    b.box(6.217, 1.793, s * 1.498, 0.234, 1.873, 0.164, red, 0, 0, 0.279)
    b.box(5.739, 1.781, s * 1.5, 0.235, 1.711, 0.176, shadow)
    glass(parent, 5.103, 1.807, s * 1.493, 1.081, 1.584, 0.045, 0.22, '#476682')
    b.box(5.971, 1.804, s * 1.497, 0.325, 1.708, 0.054, shadow)
    b.box(6.018, 0.711, s * 1.563, 0.589, 0.15, 0.058, ivory)
    b.box(6.457, 0.417, s * 1.119, 0.129, 0.372, 0.58, shadow)
    led.rod(6.546, 0.429, s * 1.145, 0.123, 0.048, '#fff6d8', 0, Math.PI / 2)
    led.rod(6.542, 0.419, s * 0.95, 0.058, 0.05, '#f0a23c', 0, Math.PI / 2)
    b.box(5.815, 1.802, s * 1.676, 0.125, 0.061, 0.41, shadow)
    b.box(5.79, 1.655, s * 1.877, 0.168, 0.34, 0.154, trim)
  }
  b.box(5.066, 1.03, 1.54, 1.16, 0.112, 0.12, shadow)
  if (!antique) decal(parent, bd, 6.531, 0.52, 0, 0.481, 0.315, Math.PI / 2)
  else {
    b.rod(6.509, 0.488, 0, 0.259, 0.173, gold, 0, Math.PI / 2)
    led.rod(6.603, 0.488, 0, 0.192, 0.032, '#fff6b8', 0, Math.PI / 2)
    b.rod(5.061, 3.592, 0, 0.173, 0.56, shadow)
    b.rod(5.061, 3.874, 0, 0.254, 0.067, gold)
    for (const z of [-1.125, 1.125]) b.rod(5.391, 3.488, z, 0.096, 0.337, gold, 0, Math.PI / 2)
    for (let i = 0; i < 8; i++)
      b.box(6.521, -0.176, -1.065 + i * 0.301, 0.117, 0.417, 0.05, gold, 0, 0, 0.287)
  }
  decal(parent, destination.texture, 6.076, 2.709, 0, 2.492, 0.371, Math.PI / 2, -0.257)
  // Offset pantograph with an insulated graphite collector shoe.
  for (const z of [-0.35, 0.35]) {
    b.beam(-10.281, 3.472, z, -11.717, 4.037, z, 0.062, 0.063, shadow)
    b.beam(-11.717, 4.037, z, -10.281, 4.749, z, 0.059, 0.056, shadow)
    b.rod(-10.281, 3.424, z, 0.099, 0.144, '#914234')
  }
  b.box(-10.281, 4.749, 0, 0.188, 0.075, 1.988, shadow)
  const paint = expressPaint(b.finish())
  led.finish()
  let previous = ''
  return (w: Pick<WorldFrame, 'door' | 'trainName' | 'destination'>, split = false) => {
    paint(!antique && w.trainName.startsWith('ICE'))
    for (const { leaf, sign } of leaves) {
      leaf.position.x = (leaf.userData.baseX ??= leaf.position.x) + sign * w.door * 0.99
      leaf.position.z = 1.53 + Math.min(1, w.door * 7) * 0.274
    }
    const display = antique ? 'PLANMÄSSIG' : w.trainName + '   ' + (split ? 'Köln Hbf' : w.destination)
    if (display + split !== previous) {
      for (const screen of [destination, rear]) {
        const c = screen.context
        c.fillStyle = '#161e26'
        c.fillRect(0, 0, 900, 125)
        c.font = 'bold 104px Arial'
        c.textBaseline = 'middle'
        c.textAlign = 'center'
        c.fillStyle = antique ? '#c5f6d2' : '#ffe196'
        c.fillText(screen === rear && split ? w.trainName + '   Hamm' : display, 450, 67, 875)
        screen.texture.needsUpdate = true
      }
      previous = display + split
    }
  }
}

// Distant platforms only need a silhouette. This leaves the seat rows, glass,
// door leaves and the detailed bogies out of the draw list until approached.
function trainShell(parent: THREE.Object3D) {
  const shell = new Builder(parent, false)
  for (const x of [0, -12]) {
    shell.box(x, 1.45, 0, 11.92, 3.28, 3.03, livery)
    shell.box(x, 3.242, 0, 11.86, 0.365, 2.982, '#bdc9ce')
    shell.box(x, -0.472, 0, 11.84, 0.56, 2.904, shadow)
    shell.box(x, 1.881, 1.523, 11.81, 1.864, 0.072, '#243950')
    shell.box(x, 0.711, 1.524, 11.79, 0.149, 0.079, porcelain)
    shell.box(x, 1.35, 1.573, 1.83, 2.624, 0.107, porcelain)
    shell.box(x, 1.795, 1.635, 1.502, 1.035, 0.069, '#34424e')
    for (const s of [-1, 1]) {
      shell.box(x + s * 4.881, 1.781, 1.571, 0.404, 1.044, 0.051, livery)
      shell.box(x + s * 3.574, 3.507, 0, 2.764, 0.222, 1.285, aluminium)
    }
  }
  shell.box(6.055, 1.68, 0, 0.235, 2.832, 2.84, shadow, 0, 0, 0.148)
  return shell.finish()
}

function doorIndicators(parent: THREE.Object3D) {
  const panels = [0, -12].map((x) => {
    const panel = paintSurface(640, 90)
    decal(parent, panel.texture, x, 2.733, 1.603, 2.207, 0.306)
    return panel
  })
  let last = ''
  return (line: LineState, split: boolean) => {
    const open = line.door > 0.89
    const faulty = ['Tür defekt', 'Gesperrt', 'Fahrer fehlt'].includes(line.status)
    const wrong = line.destination === 'Hamm (Westf.)' && line.name === 'RE 1'
    const key = [open, line.status, split, wrong].join('/')
    if (key === last) return
    last = key
    panels.forEach(({ context: c, texture }, index) => {
      const position = index === 0 ? 'A' : 'B'
      let text = position + (open ? '  ·  Einstieg' : '  ·  zu')
      if (faulty) text = line.status
      else if (split) text = position + (index === 0 ? '  ·  Köln' : '  ·  Hamm')
      else if (wrong && index === 1) text = '82  ·  RE 3'
      else if (line.status === 'Kurzzug') text = 'Wagen ' + (9 + index)
      c.fillStyle = faulty ? '#ab172c' : open ? '#006453' : '#4c3525'
      c.fillRect(0, 0, 640, 90)
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.font = 'bold 80px Arial'
      c.fillStyle = '#fffbec'
      c.fillText(text, 320, 49, 538)
      c.fillStyle = faulty ? '#ff7b5c' : open ? '#79f8b3' : '#ffd248'
      for (const left of [10, 607]) c.fillRect(left, 14, 23, 62)
      texture.needsUpdate = true
    })
  }
}

export function serviceTrain(parent: THREE.Object3D) {
  const vehicle = new THREE.Group(),
    full = new THREE.Group()
  parent.add(vehicle)
  vehicle.add(full)
  const update = locomotive(full, false)
  const indicators = doorIndicators(full)
  const shell = trainShell(vehicle)
  const paintShell = expressPaint(shell)
  return (line: LineState, split: boolean, x: number, dz: number) => {
    vehicle.visible = line.visible
    if (!line.visible) return
    vehicle.position.set(line.x, 0, -1.85)
    full.visible = dz < 23 && Math.abs(x - line.x + 6) < 33
    shell.visible = !full.visible
    if (!full.visible) {
      paintShell(line.name.startsWith('ICE'))
      return
    }
    update({ door: line.door, trainName: line.name, destination: line.destination }, split)
    indicators(line, split)
  }
}

export function train(parent: THREE.Scene) {
  const vehicle = new THREE.Group(),
    regular = new THREE.Group(),
    ghost = new THREE.Group()
  parent.add(vehicle)
  vehicle.add(regular, ghost)
  const standard = locomotive(regular, false)
  const historical = locomotive(ghost, true)
  return (w: WorldFrame) => {
    vehicle.visible = w.trainVisible && !w.road && !w.network
    vehicle.position.set(w.trainX, 0, -1.85)
    regular.visible = !w.ghost
    ghost.visible = w.ghost
    if (w.ghost) historical(w)
    else standard(w)
  }
}
