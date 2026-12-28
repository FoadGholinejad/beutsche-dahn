import { Stage, joint, ease, clamp, print } from './peopleStage.ts'
import type { WorldFrame } from './world.ts'

function bird(s: Stage, index: number) {
  const p = s.part.bind(s)
  const root = joint(s.root)
  const body = joint(root)
  const shadow = joint(root)
  const head = joint(body, 0, 0.148, 0.106)
  const chest = index === 0 ? 0xcad3dc : index % 3 === 0 ? 0xf9f4e8 : index % 3 === 1 ? 0x9ca6bb : 0x75849b
  const mantle = index % 2 === 0 ? 0x425976 : 0x3c5459
  const feet = joint(body, 0, -0.077, 0)
  p(shadow, 'contact', 0xffffff, 0, 0.012, 0, 0.53, 0.73, 1, -Math.PI / 2)
  p(body, 'ball', chest, 0, 0, 0, 0.296, 0.274, 0.427, -0.25)
  p(body, 'soft', mantle, 0, -0.039, -0.225, 0.172, 0.051, 0.234, 0.163)
  p(body, 'ball', 0x44877f, 0, 0.092, 0.084, 0.21, 0.182, 0.199)
  p(head, 'ball', mantle, 0, 0.058, 0.037, 0.195, 0.19, 0.199)
  p(head, 'soft', 0xfaaa49, 0, 0.04, 0.143, 0.078, 0.049, 0.119, 0.074)
  p(head, 'soft', 0xffe6c6, 0, 0.069, 0.132, 0.068, 0.025, 0.05)
  const wings: ReturnType<typeof joint>[] = []
  for (const d of [-1, 1]) {
    p(head, 'ball', 0xffbe38, d * 0.072, 0.069, 0.096, 0.033, 0.052, 0.044)
    p(head, 'ball', 0x142232, d * 0.082, 0.071, 0.103, 0.024, 0.038, 0.033)
    p(head, 'ball', 0xffffff, d * 0.092, 0.081, 0.11, 0.008, 0.01, 0.009)
    p(feet, 'round', 0xea7959, d * 0.056, -0.035, 0, 0.017, 0.108, 0.017)
    p(feet, 'box', 0xea7959, d * 0.056, -0.081, 0.032, 0.024, 0.017, 0.101)
    p(feet, 'box', 0xea7959, d * 0.077, -0.081, 0.031, 0.018, 0.016, 0.105, 0, d * 0.619)
    const wing = joint(body, d * 0.098, 0.055, 0.032)
    wings.push(wing)
    p(wing, 'soft', chest, d * 0.092, 0, -0.063, 0.217, 0.078, 0.272)
    p(wing, 'soft', mantle, d * 0.092, 0, -0.143, 0.182, 0.081, 0.02)
    p(wing, 'soft', mantle, d * 0.092, 0, -0.089, 0.183, 0.081, 0.019)
    for (let i = 0; i < 5; i++) {
      p(wing, 'soft', mantle, d * 0.239, 0, -0.164 + i * 0.047, 0.222 - i * 0.014, 0.046, 0.048, 0, d * 0.33)
    }
  }
  if (index === 0) {
    p(head, 'round', 0x152840, 0, 0.171, 0.035, 0.275, 0.065, 0.258)
    p(head, 'round', 0xd02d3f, 0, 0.146, 0.035, 0.278, 0.026, 0.26)
    p(head, 'soft', 0x1e2b38, 0, 0.123, 0.155, 0.191, 0.021, 0.129, -0.053)
    p(head, 'ball', 0xffcc36, 0, 0.165, 0.167, 0.037, 0.038, 0.022)
    p(head, 'soft', 0xfcc52b, 0, 0.031, 0.212, 0.034, 0.029, 0.081)
    p(head, 'round', 0xfcc52b, 0, 0.033, 0.255, 0.067, 0.046, 0.067, 0, 0, Math.PI / 2)
    p(head, 'box', 0x463341, 0, 0.064, 0.245, 0.023, 0.005, 0.019)
  }
  const standX = [0, -0.53, 0.61, -0.94, 0.97, 0.113][index]
  const standZ = [2.4, 1.96, 2.073, 1.412, 1.33, 1.304][index]
  const scale = index === 0 ? 1.235 : 0.875 + 0.039 * index
  body.scale.setScalar(scale)
  return {
    root,
    animate: (t: number) => {
      const launch = Math.max(0, t - 4.2 - index * 0.092)
      const flying = ease((launch + 0.01) / 0.35)
      const ready = ease((t - 3.72 - index * 0.092) / 0.55)
      const attention = ease((t - 2.59) / 0.6)
      const whistle = ease((t - 3.14) / 0.32) * (1 - ease((t - 3.76) / 0.36))
      const turn = Math.sin(t * 2.35 + index * 3.13)
      root.position.set(
        standX - launch * (1.68 + 0.107 * index) * flying,
        0,
        standZ - launch * (2.61 + index * 0.116) * flying,
      )
      body.position.y = scale * 0.171 + launch * (1.69 + 0.211 * index) + 0.086 * ease(launch / 0.21)
      body.rotation.y =
        turn * 0.264 * (1 - attention) + (index === 0 ? 0.332 : -standX * 0.893) * (1 - ready) - 2.57 * ready
      body.rotation.x = -0.077 * turn * (1 - attention) - 0.197 * whistle + 0.153 * flying
      body.rotation.z = 0.271 * flying * Math.sin(launch * 2.412)
      head.rotation.x = (0.072 + 0.087 * turn) * (1 - attention) - 0.267 * whistle
      head.rotation.y = turn * 0.584 * (1 - attention)
      head.position.z = 0.116 + 0.034 * turn * (1 - attention)
      feet.rotation.x = 1.221 * flying
      shadow.scale.setScalar(Math.max(0.01, 1 - clamp(launch * 0.906)))
      for (let j = 0; j < wings.length; j++) {
        const side = j * 2 - 1
        const flourish = index === 0 && j === 1 ? whistle : 0
        const opened = Math.max(flourish, ease((launch + 0.027) / 0.134))
        const wing = wings[j]
        wing.rotation.order = 'ZYX'
        wing.scale.x = 0.52 + 0.48 * opened
        wing.rotation.y = side * 0.13 * (1 - opened)
        wing.rotation.z =
          side * ((1 - opened) * -1.123 + flourish * 1.309 + flying * (0.142 + Math.sin(launch * 27) * 0.943))
      }
    },
  }
}

export function luggagePath(t: number) {
  const x = -9 + 2.45 * t
  // Slalom between the departure board post and the platform edge.
  const z =
    1.18 +
    0.123 * Math.sin(t * 3.8) +
    0.667 * Math.exp(-((x + 2.28) ** 2) / 0.541) +
    0.306 * Math.exp(-((x - 11.84) ** 2) / 0.682)
  return { x, z }
}

function luggage(s: Stage) {
  const p = s.part.bind(s)
  const root = joint(s.root)
  const bag = joint(root, 0, 0.061, 0)
  const dark = 0x1d2e47,
    aluminum = 0xa9bbc9,
    shell = 0x178fa0
  p(root, 'contact', 0xffffff, 0, 0.015, 0, 0.906, 0.708, 1, -Math.PI / 2)
  p(bag, 'soft', dark, 0, 0.405, 0, 0.519, 0.73, 0.339)
  for (const d of [-1, 1]) {
    p(bag, 'soft', shell, 0, 0.407, d * 0.104, 0.542, 0.746, 0.181)
    for (let i = 0; i < 5; i++) {
      p(bag, 'soft', 0x4ab4b4, (i - 2) * 0.094, 0.409, d * 0.19, 0.036, 0.596, 0.027)
    }
    p(bag, 'round', aluminum, d * 0.117, 0.953, -0.092, 0.029, 0.397, 0.029)
    p(bag, 'soft', dark, d * 0.243, 0.093, 0, 0.092, 0.162, 0.369)
    for (const e of [-1, 1]) {
      p(bag, 'round', dark, d * 0.202, 0, e * 0.139, 0.122, 0.057, 0.122, Math.PI / 2)
      p(bag, 'round', aluminum, d * 0.202, 0, e * 0.166, 0.067, 0.022, 0.067, Math.PI / 2)
    }
  }
  p(bag, 'soft', dark, 0, 1.154, -0.092, 0.324, 0.067, 0.061)
  p(bag, 'soft', dark, 0, 0.794, 0.066, 0.208, 0.073, 0.055)
  p(bag, 'box', 0xffb636, -0.12, 0.407, 0.224, 0.051, 0.751, 0.018)
  p(bag, 'soft', dark, -0.12, 0.254, 0.242, 0.081, 0.096, 0.024)
  const sticker = print(bag, ['KÖLN'], 0.276, 0.099, 0.063, 0.522, 0.214, '#ffecce', '#dc3238')
  sticker.rotation.z = 0.223
  const label = joint(bag, 0.122, 1.134, -0.092)
  p(label, 'soft', 0xc73c4d, 0, -0.12, 0, 0.099, 0.186, 0.035)
  p(label, 'soft', 0xffeed9, 0, -0.137, 0.023, 0.064, 0.092, 0.017)
  return {
    root,
    animate: (t: number) => {
      const { x, z } = luggagePath(t)
      root.position.set(x, 0, z)
      const rock = 0.086 * Math.sin(t * 9.471) + 0.052 * Math.cos(t * 14.14)
      bag.rotation.y = 0.097 * Math.sin(t * 4.43)
      bag.rotation.z = rock
      bag.position.y = 0.061 + 0.209 * Math.abs(rock) + 0.021 * Math.max(0, Math.sin(t * 36.813))
      label.rotation.z = -0.83 + 0.314 * Math.sin(t * 8)
    },
  }
}

export function extras(s: Stage) {
  const bag = luggage(s)
  const flock = Array.from({ length: 6 }, (_, i) => bird(s, i))
  return (w: WorldFrame) => {
    const { extra, time: t } = w
    bag.root.visible = extra === 'luggage' && t < 11
    if (bag.root.visible) bag.animate(t)
    for (const pigeon of flock) {
      pigeon.root.visible = extra === 'pigeons' && t < 10
      if (pigeon.root.visible) pigeon.animate(t)
    }
  }
}
