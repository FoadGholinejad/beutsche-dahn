import * as T from 'three'
import { Stage, joint, ease, clamp, print } from './peopleStage.ts'
import type { WorldFrame } from './world.ts'
import type { Actor } from './peopleActor.ts'

const midnight = 0x202c38,
  tyre = 0x1b2028,
  chrome = 0xb9c7d2,
  red = 0xd82737,
  gold = 0xffbc28

function vehicle(s: Stage, bus: boolean) {
  const rig = joint(s.root)
  const p = s.part.bind(s)
  const wheels: T.Group[] = []
  const length = bus ? 10.3 : 4.48,
    width = bus ? 2.54 : 1.88,
    radius = bus ? 0.49 : 0.337
  const body = bus ? 0xef393d : 0xf9e2ae
  const window = 0x36536a
  const half = length / 2,
    side = width / 2
  p(rig, 'contact', 0xffffff, 0, 0.022, 0, length * 1.35, width * 1.6, 1, -Math.PI / 2)
  p(rig, 'soft', midnight, 0, 0.34, 0, length - 0.11, 0.27, width - 0.09)
  p(rig, 'soft', body, 0, bus ? 0.932 : 0.649, 0, length, bus ? 1.23 : 0.73, width)
  p(rig, 'box', body, 0, bus ? 0.89 : 0.631, 0, length - 0.142, bus ? 1.02 : 0.481, width + 0.03)
  if (bus) {
    p(rig, 'box', 0xf3eddb, 0, 1.492, 0, length - 0.033, 0.556, width + 0.032)
    p(rig, 'box', midnight, 0, 2.184, 0, length - 0.048, 1.62, width + 0.006)
    p(rig, 'soft', 0xf2eeea, 0, 3.012, 0, length, 0.215, width)
    p(rig, 'soft', 0x879aab, 0, 3.176, 0, 3.173, 0.306, 1.963)
    p(rig, 'box', window, half - 0.015, 2.069, 0, 0.078, 1.438, width - 0.148)
    p(rig, 'box', midnight, half + 0.024, 2.693, 0, 0.057, 0.408, width - 0.132)
    print(rig, ['SEV'], 1.793, 0.321, half + 0.054, 2.692, 0, '#1d2831', '#ffbc28', Math.PI / 2)
    for (const d of [-1, 1]) {
      const z = side * d
      for (let j = 0; j < 7; j++) {
        const x = -4.23 + j * 1.406
        if (j === 4 || j === 6) {
          p(rig, 'box', midnight, x, 1.583, z, 1.345, 2.39, 0.08)
          for (const k of [-1, 1]) {
            p(rig, 'box', window, x + k * 0.31, 1.62, z + 0.049 * d, 0.542, 2.067, 0.03)
            p(rig, 'box', gold, x + k * 0.154, 1.575, z + 0.07 * d, 0.039, 1.55, 0.026)
          }
        } else {
          p(rig, 'box', window, x, 2.154, z + 0.019 * d, 1.298, 1.252, 0.027)
          p(rig, 'box', 0x50738a, x, 2.68, z + 0.033 * d, 1.292, 0.15, 0.018)
        }
      }
      p(rig, 'box', midnight, half - 0.083, 2.706, z + 0.085 * d, 0.074, 0.09, 0.476)
      p(rig, 'soft', midnight, half + 0.011, 2.451, z + 0.319 * d, 0.173, 0.532, 0.208)
      p(rig, 'box', midnight, -1.136, 2.532, z, 3.689, 0.438, 0.117)
      print(
        rig,
        ['Schienenersatzverkehr'],
        3.54,
        0.381,
        -1.136,
        2.532,
        z + d * 0.061,
        '#1d2831',
        '#ffca42',
        d > 0 ? 0 : Math.PI,
      )
    }
  } else {
    p(rig, 'box', midnight, -0.113, 1.186, 0, 2.42, 0.51, 1.747)
    p(rig, 'box', window, 1.234, 1.211, 0, 0.09, 0.748, 1.707, 0, 0, 0.721)
    p(rig, 'box', window, -1.427, 1.22, 0, 0.104, 0.693, 1.729, 0, 0, -0.655)
    p(rig, 'soft', body, -0.136, 1.501, 0, 2.218, 0.116, 1.834)
    p(rig, 'soft', gold, -0.119, 1.668, 0, 0.743, 0.282, 0.289)
    p(rig, 'box', midnight, -0.119, 1.562, 0, 0.796, 0.064, 0.328)
    print(rig, ['TAXI'], 0.677, 0.212, -0.119, 1.68, 0.147, '#ffc93a', '#141e2c')
    for (const d of [-1, 1]) {
      const z = d * side
      for (const k of [-1, 1]) {
        p(rig, 'box', window, -0.087 + k * 0.563, 1.211, z * 0.93, 1.04, 0.454, 0.037)
        p(rig, 'box', chrome, -0.526 + k * 1.067, 0.902, z, 0.204, 0.041, 0.067)
        p(rig, 'box', midnight, -0.101 + k * 1.215, 1.196, z * 0.913, 0.081, 0.692, 0.076, 0, 0, 0.61 * k)
      }
      p(rig, 'box', midnight, 0, 0.711, z, 4.286, 0.103, 0.057)
      p(rig, 'box', midnight, 0.976, 1.118, z, 0.094, 0.069, 0.327)
      p(rig, 'soft', body, 1.013, 1.145, z + 0.18 * d, 0.176, 0.144, 0.23)
      for (let i = 0; i < 16; i++) {
        p(rig, 'box', gold, -1.093 + i * 0.141, 0.687 + 0.049 * (i % 2), z + d * 0.032, 0.135, 0.049, 0.008)
      }
    }
  }
  for (const d of [-1, 1]) {
    p(rig, 'soft', midnight, d * half, 0.493, 0, 0.089, 0.195, width - 0.044)
    p(rig, 'box', midnight, d * half, 0.72, 0, 0.089, 0.281, width * 0.442)
    for (let j = 0; j < 4; j++)
      p(rig, 'box', chrome, d * (half + 0.046), 0.627 + j * 0.067, 0, 0.02, 0.02, width * 0.416)
    p(rig, 'glow', 0xfff9e4, half, 0.753, d * width * 0.352, 0.061, 0.137, width * 0.181)
    p(rig, 'glow', 0xfca937, half, 0.737, d * width * 0.447, 0.068, 0.129, 0.072)
    p(rig, 'glow', red, -half, 0.776, d * width * 0.355, 0.082, 0.211, width * 0.172)
    for (const k of [-1, 1]) {
      const w = joint(rig, k * length * 0.305, radius, d * (side - 0.105))
      wheels.push(w)
      p(w, 'round', tyre, 0, 0, 0, 2 * radius, 0.313, 2 * radius, Math.PI / 2)
      p(w, 'round', chrome, 0, 0, 0.158 * d, radius * 1.31, 0.064, radius * 1.31, Math.PI / 2)
      p(w, 'round', midnight, 0, 0, 0.193 * d, radius * 0.46, 0.038, radius * 0.46, Math.PI / 2)
      for (let j = 0; j < 6; j++) {
        const theta = (j * Math.PI) / 3
        p(
          w,
          'round',
          midnight,
          Math.cos(theta) * radius * 0.463,
          Math.sin(theta) * radius * 0.463,
          0.192 * d,
          0.054,
          0.034,
          0.054,
          Math.PI / 2,
        )
      }
    }
  }
  print(
    rig,
    [bus ? 'DO BD 2026' : 'DO TX 40'],
    0.592,
    0.126,
    half + 0.051,
    0.437,
    0,
    '#ecf1f0',
    '#111822',
    Math.PI / 2,
  )
  return (w: WorldFrame) => {
    rig.visible = w.vehicle === (bus ? 'bus' : 'taxi')
    if (!rig.visible) return
    rig.position.set(w.vehicleX, w.network ? 6.8 : 0, w.network ? 19.2 : -1.85)
    for (const wheel of wheels) wheel.rotation.z = -w.vehicleX / radius
  }
}

function party(s: Stage, crew: Actor) {
  const p = s.part.bind(s)
  const cake = joint(crew.torso, 0, 0.211, 0.451)
  p(cake, 'soft', chrome, 0, -0.016, 0, 1.054, 0.059, 0.577)
  p(cake, 'soft', 0xba6637, 0, 0.147, 0, 0.993, 0.317, 0.534)
  p(cake, 'box', 0xffebcd, 0, 0.159, 0, 0.991, 0.055, 0.535)
  p(cake, 'soft', 0xffedd4, 0, 0.307, 0, 1.014, 0.077, 0.549)
  p(cake, 'soft', 0xff7392, 0, 0.166, 0.274, 0.966, 0.271, 0.034)
  print(
    cake,
    ['Alles Gute zum ersten', 'Jahr Ihrer Verspätung.'],
    0.921,
    0.239,
    0,
    0.166,
    0.293,
    '#fff2de',
    '#7d1d39',
  )
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.111
    for (const d of [-1, 1]) {
      p(cake, 'ball', 0xfffbdf, x, 0.336, d * 0.211, 0.114, 0.091, 0.122)
      if (i % 2 === 0) p(cake, 'ball', 0xd02d44, x, 0.397, d * 0.211, 0.065, 0.067, 0.065)
    }
  }
  p(cake, 'soft', red, 0, 0.442, 0, 0.077, 0.246, 0.05)
  p(cake, 'box', red, -0.042, 0.522, 0, 0.081, 0.062, 0.047, 0, 0, 0.58)
  const flame = joint(cake, 0, 0.628, 0)
  p(flame, 'ball', 0xffab29, 0, 0, 0, 0.074, 0.122, 0.066)
  p(flame, 'glow', 0xffefb5, 0, -0.011, 0.023, 0.032, 0.057, 0.025)
  const bits = Array.from({ length: 92 }, (_, i) => {
    const bit = joint(s.root)
    p(bit, 'box', [0xf8544a, 0xffd729, 0x33b8ae, 0xf57fab, 0x7d64ea][i % 5], 0, 0, 0, 0.054, 0.106, 0.011)
    return bit
  })
  return (w: WorldFrame) => {
    cake.visible = w.employee === 'cake'
    flame.scale.y = 0.94 + 0.15 * Math.sin(w.time * 21)
    flame.rotation.z = 0.174 * Math.sin(w.time * 14)
    // Each burst has its own drift, drag and staggered release.
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i],
        t = w.employeeTime - 3.18 - (i % 11) * 0.158
      b.visible = cake.visible && t >= 0 && t < 4.2
      if (!b.visible) continue
      const angle = i * 2.39
      const distance = (0.46 + Math.abs(Math.sin(i * 12)) * 1.91) * (1 - Math.exp(-t * 2))
      const y = 1.01 + (0.98 + Math.abs(Math.cos(i * 13.4)) * 2.35) * (1 - Math.exp(-t * 4)) - t * 1.1
      b.visible = y > 0
      b.position.set(
        crew.root.position.x + Math.sin(angle) * distance - 0.51,
        y,
        crew.root.position.z + Math.cos(angle) * distance + 0.49,
      )
      b.rotation.set(t * 9, angle + t * 3, t * 6)
    }
  }
}

function coffee(s: Stage, crew: Actor) {
  const p = s.part.bind(s)
  const cup = joint(s.root)
  p(cup, 'round', 0xf4ddba, 0, 0, 0, 0.144, 0.227, 0.144)
  p(cup, 'round', 0xbf4526, 0, -0.013, 0, 0.152, 0.106, 0.152)
  p(cup, 'round', 0xfff2d4, 0, 0.108, 0, 0.164, 0.023, 0.164)
  p(cup, 'round', 0x542a1a, 0, 0.119, 0, 0.142, 0.006, 0.142)
  const spill = joint(s.root)
  p(spill, 'round', 0x673623, 0, 0.008, 0, 0.521, 0.009, 0.388)
  for (let i = 0; i < 12; i++) {
    p(
      spill,
      'round',
      0x623620,
      0.258 * Math.cos(i * 2.13),
      0.008,
      0.204 * Math.sin(i * 2.13),
      0.093 + i * 0.004,
      0.009,
      0.068,
    )
  }
  const droplets = Array.from({ length: 17 }, () => {
    const drop = joint(s.root)
    p(drop, 'ball', 0x753a17, 0, 0, 0, 0.037, 0.075, 0.037)
    return drop
  })
  return (w: WorldFrame) => {
    const t = Math.max(0, w.employeeTime - 1.5)
    cup.visible = w.employee === 'coffee'
    const impact = t - 0.481
    spill.visible = cup.visible && impact > 0
    const base = crew.root.position
    const x = base.x + 0.419,
      z = base.z + 0.359
    const y = 1.217 - 4.905 * t * t
    const bounce = 0.097 * clamp(1 - impact * 3) * Math.abs(Math.sin(impact * 14))
    cup.position.set(
      x + 0.175 * clamp(t),
      Math.max(0.085, y) + (impact > 0 ? bounce : 0),
      z + clamp(t) * 0.335,
    )
    cup.rotation.set(0.089 + clamp(t * 1.39) * 1.48, 0, clamp(t * 1.16) * 0.509)
    spill.position.set(x + 0.043, 0, z + 0.327)
    spill.scale.setScalar(Math.max(0.01, ease(impact * 2.25)))
    for (let i = 0; i < droplets.length; i++) {
      const drop = droplets[i]
      const dt = impact - i * 0.003
      const dy = 0.083 + (1.135 + 0.77 * Math.sin(13 * i)) * dt - 4.905 * dt * dt
      drop.visible = cup.visible && dt > 0 && dy > 0
      if (drop.visible)
        drop.position.set(x + 0.094 + dt * Math.sin(i * 2.13), dy, z + 0.269 + dt * Math.cos(i * 2.13))
    }
  }
}

export function props(s: Stage, crew: Actor) {
  const show = [vehicle(s, true), vehicle(s, false), party(s, crew), coffee(s, crew)]
  return (w: WorldFrame) => {
    for (const update of show) update(w)
  }
}
