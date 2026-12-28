import type { WorldFrame } from './world.ts'
import type { Actor } from './peopleActor.ts'
import { Stage, joint, ease, clamp, print } from './peopleStage.ts'
import type { Group } from 'three'

const ink = 0x1b2b3d,
  steel = 0xc2d0d6,
  white = 0xfff6df,
  red = 0xe82c48,
  amber = 0xffbf22,
  teal = 0x078a85
const halfPi = Math.PI / 2

function machine(s: Stage) {
  const rig = joint(s.root, -0.46, 0.096, -2.91)
  rig.rotation.y = 1.28
  const p = s.part.bind(s)
  p(rig, 'soft', ink, 0, 0.91, 0, 0.67, 1.81, 0.51)
  p(rig, 'box', red, 0, 1.514, 0.067, 0.692, 0.501, 0.45)
  p(rig, 'soft', steel, 0, 0.523, 0.163, 0.597, 0.923, 0.262)
  p(rig, 'box', ink, 0, 1.132, 0.222, 0.573, 0.27, 0.12)
  p(rig, 'box', white, 0, 0.936, 0.268, 0.632, 0.058, 0.222)
  p(rig, 'round', ink, 0, 1.224, 0.327, 0.072, 0.126, 0.092)
  p(rig, 'round', red, 0.21, 1.39, 0.31, 0.076, 0.065, 0.076, halfPi)
  p(rig, 'round', teal, -0.21, 1.39, 0.31, 0.076, 0.065, 0.076, halfPi)
  print(rig, ['BordBistro'], 0.628, 0.134, 0, 1.643, 0.302, '#e93147', '#fff5dc')
  const fault = print(rig, ['FEHLER 42'], 0.282, 0.104, 0, 1.39, 0.3, '#151c25', '#ffc426')
  const running = print(rig, ['ESPRESSO'], 0.282, 0.104, 0, 1.39, 0.3, '#151c25', '#78f7c2')
  const mug = joint(rig, 0, 0.973, 0.35)
  p(mug, 'round', white, 0, 0.084, 0, 0.157, 0.155, 0.157)
  p(mug, 'round', red, 0, 0.088, 0, 0.163, 0.079, 0.163)
  p(mug, 'round', white, 0, 0.162, 0, 0.173, 0.016, 0.173)
  const coffee = joint(mug)
  p(coffee, 'round', 0x5c301a, 0, 0.16, 0.003, 0.148, 0.012, 0.148)
  const pour = joint(rig, 0, 1.162, 0.326)
  p(pour, 'round', 0x754028, 0, -0.013, 0, 0.023, 0.042, 0.023)
  const drops = Array.from({ length: 9 }, (_, i) => {
    const bit = joint(rig)
    p(bit, 'ball', i % 2 ? 0x6a2f13 : 0xbc875e, 0, 0, 0, 0.017, 0.024, 0.017)
    return bit
  })
  return (w: WorldFrame) => {
    const event = w.onboard
    rig.visible = event?.kind === 'coffee'
    if (!rig.visible || !event) return
    const pumping = event.step === 'pour'
    fault.visible = !pumping && !event.solved
    running.visible = !fault.visible
    pour.visible = pumping
    coffee.visible = event.progress > 0
    mug.position.z = 0.35 + Math.sin(w.time * 39) * (pumping ? 0.006 : 0)
    drops.forEach((bit, i) => {
      bit.visible = pumping
      if (!pumping) return
      const t = (event.seconds * 3.93 + i * 0.529) % 1
      bit.position.set(0.13 * t * Math.sin(i * 3), 1.142 + 0.17 * t - 0.295 * t * t, 0.351 + t * 0.114)
    })
  }
}

function seatBag(s: Stage) {
  const prop = joint(s.root, -2.62, 0.65, -0.81)
  prop.rotation.y = 1.81
  const p = s.part.bind(s)
  p(prop, 'soft', ink, 0, 0.301, 0, 0.448, 0.502, 0.221)
  p(prop, 'soft', red, 0, 0.309, 0.042, 0.453, 0.464, 0.185)
  p(prop, 'soft', 0xbb202e, 0, 0.202, 0.149, 0.38, 0.198, 0.058)
  p(prop, 'box', white, 0, 0.26, 0.184, 0.314, 0.017, 0.016)
  p(prop, 'box', ink, 0, 0.53, 0, 0.148, 0.102, 0.069)
  p(prop, 'box', amber, 0.148, 0.231, 0.197, 0.025, 0.085, 0.011)
  print(prop, ['40'], 0.126, 0.076, 0, 0.423, 0.141, '#122344', '#f9f2d1')
  for (const d of [-1, 1]) p(prop, 'soft', ink, d * 0.112, 0.309, -0.119, 0.061, 0.356, 0.104)
  return (w: WorldFrame) => {
    const e = w.onboard
    prop.visible = e?.kind === 'reservation' && !e.solved
    prop.rotation.z = Math.sin(0.86 * w.time) * 0.036
  }
}

function stereo(s: Stage) {
  const sound = joint(s.root, 1.97, 1.051, -1.23)
  const p = s.part.bind(s)
  p(sound, 'soft', ink, 0, 0, 0, 0.31, 0.151, 0.126)
  p(sound, 'glow', teal, 0, 0.086, 0, 0.168, 0.026, 0.057)
  const pulses = [-1, 1].map((d) => {
    const driver = joint(sound, d * 0.083, 0, -0.07)
    p(driver, 'round', steel, 0, 0, 0, 0.128, 0.03, 0.128, halfPi)
    p(driver, 'round', ink, 0, 0, -0.016, 0.091, 0.036, 0.091, halfPi)
    p(driver, 'round', amber, 0, 0, -0.039, 0.044, 0.022, 0.044, halfPi)
    return driver
  })
  const waves = [-1, 1].flatMap((d) =>
    [0, 1, 2].map((i) => {
      const wave = joint(sound)
      for (let j = -4; j <= 4; j++) {
        const a = j * 0.172
        p(
          wave,
          'glow',
          i === 1 ? white : amber,
          d * 0.132 * Math.cos(a),
          0.132 * Math.sin(a),
          0,
          0.017,
          0.033,
          0.014,
          0,
          0,
          d * a,
        )
      }
      return { d, i, wave }
    }),
  )
  return (w: WorldFrame) => {
    const e = w.onboard
    sound.visible = e?.kind === 'noise'
    if (!sound.visible || !e) return
    const intensity = e.solved ? 0 : 1 - clamp(e.progress)
    for (const speaker of pulses) speaker.scale.setScalar(1 + intensity * Math.sin(w.time * 17) * 0.128)
    for (const { d, i, wave } of waves) {
      const t = (w.time * 1.41 + i / 3) % 1
      wave.visible = t < 0.83 && intensity > 0.09
      wave.position.set(d * (0.139 + t * 0.189), 0, -0.062)
      wave.scale.set(0.55 + 0.913 * t, 0.57 + 1.23 * t, 1)
    }
  }
}

function suitcase(s: Stage) {
  const p = s.part.bind(s),
    rig = joint(s.root)
  p(rig, 'soft', ink, 0, 0.426, 0, 0.497, 0.743, 0.321)
  for (const d of [-1, 1]) {
    p(rig, 'soft', teal, 0, 0.43, d * 0.09, 0.494, 0.705, 0.181)
    p(rig, 'round', steel, d * 0.079, 0.901, 0, 0.033, 0.356, 0.033)
    for (const k of [-1, 1]) p(rig, 'round', ink, d * 0.2, 0.062, k * 0.122, 0.095, 0.086, 0.095, halfPi)
  }
  for (let i = 0; i < 5; i++) p(rig, 'soft', 0x43c1bb, (i - 2) * 0.077, 0.466, 0.179, 0.038, 0.54, 0.026)
  p(rig, 'soft', ink, 0, 1.085, 0, 0.231, 0.052, 0.086)
  p(rig, 'box', amber, 0.052, 0.416, 0.197, 0.051, 0.725, 0.016)
  print(rig, ['KÖLN'], 0.257, 0.092, -0.088, 0.567, 0.211, '#fff2dc', '#bd2b36')
  return (w: WorldFrame) => {
    const e = w.onboard
    rig.visible = e?.kind === 'baggage'
    if (!rig.visible || !e) return
    const travel = e.solved ? 0 : Math.sin(e.seconds * 2.4)
    rig.position.set(0.24 + 0.44 * travel, 0.136, -2.203 + 0.09 * Math.sin(e.seconds * 1.73))
    rig.rotation.set(0, 1.14, travel * 0.071)
  }
}

function bicycle(s: Stage, parent: Group, index: number) {
  const bike = joint(parent)
  const p = s.part.bind(s)
  const tint = [red, amber, 0x109159][index]
  const bar = (a: number, b: number, x: number, y: number, width: number, color: number, z = 0) => {
    p(
      bike,
      'box',
      color,
      (x + a) / 2,
      (y + b) / 2,
      z,
      Math.hypot(x - a, y - b),
      width,
      width,
      0,
      0,
      Math.atan2(y - b, x - a),
    )
  }
  for (const x of [-0.434, 0.434]) {
    const wheel = joint(bike, x, 0, 0)
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9
      p(wheel, 'box', ink, 0.248 * Math.cos(a), 0.248 * Math.sin(a), 0, 0.038, 0.091, 0.037, 0, 0, a)
      if (i % 2 === 0)
        p(wheel, 'box', steel, 0.119 * Math.cos(a), 0.119 * Math.sin(a), 0, 0.238, 0.011, 0.011, 0, 0, a)
    }
    p(wheel, 'round', ink, 0, 0, 0, 0.081, 0.099, 0.081, halfPi)
  }
  for (const [x, y, a, b] of [
    [-0.434, 0, -0.157, 0.389],
    [-0.434, 0, 0, 0],
    [0, 0, -0.157, 0.389],
    [0, 0, 0.318, 0.402],
    [-0.157, 0.389, 0.318, index === 1 ? 0.176 : 0.402],
    [0.434, 0, 0.318, 0.402],
  ])
    bar(x, y, a, b, 0.044, tint)
  bar(-0.157, 0.389, -0.157, 0.487, 0.043, steel)
  bar(0.318, 0.402, 0.277, 0.551, 0.04, steel)
  p(bike, 'round', ink, 0, 0, 0, 0.14, 0.072, 0.14, halfPi)
  p(bike, 'soft', ink, -0.157, 0.489, 0, 0.239, 0.062, 0.157)
  p(bike, 'soft', ink, 0.277, 0.547, 0, 0.064, 0.061, 0.293)
  if (index === 0) {
    p(bike, 'box', 0xbb713c, 0.433, 0.404, 0, 0.252, 0.14, 0.236)
    p(bike, 'box', 0xe8a656, 0.433, 0.483, 0, 0.268, 0.031, 0.247)
  }
  if (index === 1) {
    p(bike, 'soft', 0x233d61, -0.441, 0.406, 0, 0.211, 0.116, 0.184)
    p(bike, 'soft', amber, -0.53, 0.578, 0, 0.086, 0.292, 0.184)
  }
  return bike
}

function bicycleRack(s: Stage) {
  const root = joint(s.root)
  const bikes = [0, 1, 2].map((i) => bicycle(s, root, i))
  const states = [0, 0, 0]
  let last = 0
  for (let i = 0; i < 3; i++) {
    s.part(root, 'box', steel, -0.7 + 0.66 * i, 2.1, -3.04, 0.082, 0.061, 0.469)
    s.part(root, 'box', ink, -0.7 + 0.66 * i, 2.143, -2.81, 0.086, 0.133, 0.066)
  }
  return (w: WorldFrame) => {
    const e = w.onboard
    root.visible = e?.kind === 'bike'
    if (!root.visible || !e) {
      states.fill(0)
      last = 0
      return
    }
    const dt = Math.max(0, Math.min(0.2, e.seconds - last))
    last = e.seconds
    bikes.forEach((bike, i) => {
      const onRack = i < Math.round(3 * e.progress)
      states[i] = clamp(states[i] + (onRack ? 1 : -1) * dt * 1.86)
      const t = ease(states[i])
      bike.rotation.set(0, 1.03 + t * 0.49, t * halfPi, 'YXZ')
      bike.position.set(-0.7 + i * 0.66, 0.374 + t * 1.127, -2.392 - t * 0.443)
    })
  }
}

function paper(s: Stage, hero: Actor) {
  const ticket = joint(hero.torso, 0.096, 0.292, 0.432)
  s.part(ticket, 'box', white, 0, 0, 0, 0.288, 0.169, 0.014)
  s.part(ticket, 'box', red, 0, 0.056, 0.008, 0.275, 0.047, 0.005)
  for (let i = 0; i < 20; i++)
    s.part(ticket, 'box', ink, -0.12 + i * 0.012, -0.027, 0.008, 0.003 + (i % 3) * 0.002, 0.066, 0.005)
  return (w: WorldFrame) => {
    ticket.visible = w.prop === 'pass' || (w.onboard?.kind === 'ticket' && w.onboard.solved)
  }
}

export function trainProps(s: Stage, hero: Actor) {
  const shows = [machine(s), seatBag(s), stereo(s), suitcase(s), bicycleRack(s), paper(s, hero)]
  return (w: WorldFrame) => {
    for (const update of shows) update(w)
  }
}
