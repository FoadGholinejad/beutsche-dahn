import * as T from 'three'
import { Stage, joint, ease, clamp } from './peopleStage.ts'
import type { Reaction } from './world.ts'

const navy = 0x17304f,
  ink = 0x261d25,
  cream = 0xfff0d7,
  gold = 0xffb837
type Outfit = [
  skin: number,
  hair: number,
  coat: number,
  lining: number,
  trousers: number,
  style: string,
  scale: number,
]
const traveller: Outfit = [0xe9a473, 0x382323, 0xffac08, 0xffe0a1, 0x22405c, 'tuft', 1.04]
const rail: Outfit = [0xe7a475, 0x544043, navy, 0xcc253e, 0x16243c, 'cap', 1.06]
const costumes: Outfit[] = [
  [0xf8c498, 0x623629, 0x266b88, 0xffc248, 0x33404f, 'specs', 1.025],
  [0xa86546, 0x2a1c24, 0xeb6048, 0xffdeb4, 0x1f4564, 'curls', 0.945],
  [0xffc599, 0x773921, 0x308079, 0xe29b5e, 0x5c3a46, 'scarf', 0.975],
  [0xc58458, 0x352522, 0xc37840, 0xffefcb, 0x434d67, 'beard', 1.075],
  [0xe3aa74, 0x46404a, 0x684d8a, 0x76cfcd, 0x302a41, 'bun', 1],
  [0xffd2a7, 0xb06938, 0x1b4778, 0xf15040, 0x76513e, 'hat', 1.053],
  [0xefac7a, 0xe8a04a, 0xac3c54, 0xfdd279, 0x3e3134, 'bob', 0.93],
  [0x99533b, 0x302127, 0x335369, 0x2fbbc5, 0xab7747, 'tuft', 1.04],
  [0xffc895, 0x9a8b7c, 0x6c8571, 0xffdda8, 0x243b51, 'specs', 1.01],
  [0xeda473, 0x7d3521, 0xf7b353, 0x914662, 0x7d333e, 'bun', 0.88],
  [0xc9895d, 0x453132, 0x9e4444, 0xf1d1b3, 0x28273b, 'scarf', 1.025],
  [0xb36540, 0x2b2124, 0x55829e, 0xff8d42, 0x383342, 'hat', 0.96],
  [0xfcd3b1, 0x51332d, 0x349b92, 0xffe7ba, 0x734457, 'bob', 0.995],
]
const down = new T.Vector3(0, -1, 0)
const gray = new T.Color(0xe4e1dd)
const direction = new T.Vector3(),
  pole = new T.Vector3(),
  target = new T.Vector3()
const rotation = new T.Quaternion()
export type Move = Reaction | 'coffee' | 'drop' | 'cake' | 'cancel' | 'phone' | 'whisper' | 'drive'

// Two equal-length segments reach a wrist target in torso space. Keep the elbow
// below and outside the arm even when the palms come together for a clap.
function reach(shoulder: T.Group, elbow: T.Group, side: number, x: number, y: number, z: number) {
  target.set(x, y, z).sub(shoulder.position)
  const length = Math.min(0.5299, target.length())
  direction.copy(target).normalize()
  target.copy(direction).multiplyScalar(length)
  pole.set(side * 0.45, -1, -0.28)
  pole.addScaledVector(direction, -pole.dot(direction)).normalize()
  pole.multiplyScalar(Math.sqrt(0.265 ** 2 - length ** 2 * 0.25)).addScaledVector(target, 0.5)
  shoulder.quaternion.setFromUnitVectors(down, direction.copy(pole).normalize())
  rotation.setFromUnitVectors(down, target.sub(pole).normalize())
  elbow.quaternion.copy(shoulder.quaternion).invert().multiply(rotation)
}

export class Actor {
  root: T.Group
  private hips: T.Group
  torso: T.Group
  private head: T.Group
  private eyes: T.Group
  private mouth: T.Group
  private smile: T.Group
  private brows: T.Group[] = []
  private limbs: { shoulder: T.Group; elbow: T.Group; thigh: T.Group; knee: T.Group; foot: T.Group }[] = []
  private locks: T.Color[] = []
  private natural: T.Color
  private size: number
  private phase: number
  private glasses: boolean
  private mobile: T.Group
  private dial?: T.Group
  private oldAge = -1
  private shadow: T.Group
  private backpack: T.Group

  constructor(s: Stage, role: 'player' | 'crew' | 'passenger' | 'driver', index: number) {
    const p = s.part.bind(s)
    const player = role === 'player'
    const staff = role === 'crew' || role === 'driver'
    this.phase = 2 * Math.PI * ((index * 0.618034) % 1)
    const [skin, hair, coat, accent, pants, style, scale] = player
      ? traveller
      : staff
        ? rail
        : costumes[index % costumes.length]
    this.size = scale
    this.glasses = style === 'specs'
    const shade = new T.Color(coat).multiplyScalar(0.69)
    this.natural = new T.Color(hair)
    const root = (this.root = joint(s.root))
    this.shadow = joint(root)
    p(this.shadow, 'contact', 0xffffff, 0, 0.012, 0, 1.15, 0.82, 1, -Math.PI / 2)
    const hips = (this.hips = joint(root))
    const chest = (this.torso = joint(hips))
    const head = (this.head = joint(chest, 0, 0.53, 0.008))
    this.eyes = joint(head, 0, 0.211, 0.216)
    this.mouth = joint(head, 0, 0.104, 0.216)
    this.smile = joint(head, 0, 0.091, 0.216)
    this.mobile = joint(chest, 0.08, 0.28, 0.395)
    p(this.mobile, 'soft', 0x162330, 0, 0, 0, 0.136, 0.214, 0.027, -0.4)
    p(this.mobile, 'glow', 0x93ddea, 0, 0.001, -0.017, 0.11, 0.182, 0.008, -0.4)

    // Outerwear, shirt, welt pockets and the collar are distinct surfaces.
    p(hips, 'soft', pants, 0, 0.022, 0, 0.424, 0.202, 0.262)
    p(chest, 'soft', coat, 0, 0.243, 0, 0.492, 0.54, 0.32)
    p(chest, 'soft', shade, 0, 0.01, 0, 0.482, 0.065, 0.315)
    p(chest, 'box', shade, 0, 0.247, 0.165, 0.018, 0.455, 0.009)
    p(chest, 'soft', skin, 0, 0.519, 0, 0.186, 0.167, 0.195)
    p(chest, 'soft', player ? 0xef8d06 : accent, 0, 0.476, -0.013, 0.435, 0.116, 0.34)
    if (staff) {
      p(chest, 'box', cream, 0, 0.397, 0.169, 0.16, 0.17, 0.011)
      p(chest, 'box', 0xd1273b, 0, 0.37, 0.185, 0.049, 0.18, 0.012)
      p(chest, 'box', cream, 0.133, 0.295, 0.168, 0.117, 0.049, 0.015)
      p(chest, 'box', 0xd1273b, 0.093, 0.295, 0.177, 0.04, 0.049, 0.006)
      for (let i = 0; i < 3; i++) p(chest, 'ball', gold, 0, 0.219 - i * 0.071, 0.173, 0.027, 0.027, 0.02)
    } else {
      p(chest, 'box', cream, 0, 0.357, 0.182, 0.024, 0.052, 0.022)
      if (style === 'scarf' || style === 'hat')
        p(chest, 'soft', accent, 0.113, 0.336, 0.179, 0.104, 0.31, 0.06, 0, 0, 0.17)
    }
    const pack = (this.backpack = joint(chest))
    if (player || style === 'tuft' || style === 'scarf') {
      const fabric = player ? 0x19767b : 0x9b5438
      p(pack, 'soft', 0x152f42, 0, 0.235, -0.242, 0.439, 0.534, 0.223)
      p(pack, 'soft', fabric, 0, 0.233, -0.283, 0.419, 0.483, 0.212)
      p(pack, 'soft', fabric, 0, 0.134, -0.398, 0.337, 0.2, 0.08)
      p(pack, 'box', cream, 0, 0.193, -0.44, 0.294, 0.012, 0.007)
      p(pack, 'soft', 0xba6638, 0, 0.327, -0.399, 0.088, 0.088, 0.019, 0, 0, 0.785)
      for (const d of [-1, 1]) {
        p(pack, 'soft', 0x15344a, d * 0.163, 0.329, 0.16, 0.069, 0.378, 0.048, 0, 0, -0.08 * d)
        p(pack, 'soft', 0x15344a, d * 0.163, 0.485, 0.005, 0.071, 0.085, 0.362)
        p(pack, 'box', 0xa8beb4, d * 0.16, 0.23, 0.186, 0.076, 0.056, 0.023)
      }
    }
    if (player) {
      p(chest, 'soft', 0xe68104, 0, 0.416, -0.145, 0.455, 0.198, 0.238, -0.43)
      for (const d of [-1, 1])
        p(chest, 'box', cream, d * 0.066, 0.413, 0.18, 0.013, 0.124, 0.012, 0, 0, 0.09 * d)
    }

    // Sculpted silhouette and separately animated lids, brows and mouth.
    p(head, 'soft', skin, 0, 0.216, 0.005, 0.473, 0.44, 0.416)
    p(head, 'soft', new T.Color(skin).multiplyScalar(0.82), 0, 0.157, 0.219, 0.071, 0.062, 0.058)
    p(this.mouth, 'soft', 0x683733, 0, 0, 0, 0.075, 0.016, 0.009)
    p(this.smile, 'soft', 0x683733, 0, 0, 0, 0.066, 0.018, 0.012)
    for (const side of [-1, 1]) {
      p(this.smile, 'soft', 0x683733, side * 0.042, 0.009, 0, 0.039, 0.017, 0.011, 0, 0, 0.648 * side)
      if (player) p(head, 'soft', 0xed915f, side * 0.156, 0.156, 0.211, 0.067, 0.028, 0.009)
    }
    const lock = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tilt = 0,
      curly = false,
    ) => {
      this.locks.push(p(head, curly ? 'ball' : 'soft', hair, x, y, z, w, h, d, 0, 0, tilt))
    }
    lock(0, 0.381, -0.04, 0.52, 0.201, 0.446)
    lock(0, 0.239, -0.143, 0.492, 0.33, 0.2)
    for (const d of [-1, 1]) {
      p(head, 'soft', skin, d * 0.24, 0.179, 0, 0.067, 0.109, 0.081)
      lock(d * 0.214, 0.295, -0.009, 0.071, 0.177, 0.269)
      p(this.eyes, 'soft', ink, d * 0.107, 0, 0.001, 0.04, 0.066, 0.023)
      p(this.eyes, 'ball', cream, d * 0.107 - 0.005, 0.014, 0.013, 0.012, 0.015, 0.008)
      const brow = joint(head, d * 0.109, 0.285, 0.219)
      this.brows.push(brow)
      p(brow, 'soft', ink, 0, 0, 0, 0.085, 0.023, 0.019)
      if (this.glasses) {
        const x = d * 0.105
        for (const e of [-1, 1]) {
          p(head, 'box', ink, x + e * 0.076, 0.211, 0.24, 0.013, 0.122, 0.018)
          p(head, 'box', ink, x, 0.211 + 0.055 * e, 0.24, 0.148, 0.014, 0.018)
        }
        p(head, 'box', ink, d * 0.193, 0.238, 0.14, 0.012, 0.017, 0.19, 0, -0.45 * d)
      }
    }
    if (this.glasses) p(head, 'box', ink, 0, 0.232, 0.24, 0.057, 0.014, 0.017)
    if (staff) {
      p(head, 'round', navy, 0, 0.474, 0, 0.61, 0.135, 0.55)
      p(head, 'round', 0xce2638, 0, 0.419, 0, 0.588, 0.059, 0.537)
      p(head, 'soft', 0x10243a, 0, 0.384, 0.193, 0.497, 0.033, 0.28, -0.13)
      p(head, 'ball', gold, 0, 0.455, 0.274, 0.087, 0.07, 0.025)
    } else if (style === 'hat') {
      p(head, 'soft', accent, 0, 0.485, -0.015, 0.567, 0.26, 0.512)
      p(head, 'soft', shade, 0, 0.381, -0.016, 0.583, 0.119, 0.531)
      p(head, 'ball', accent, 0, 0.633, -0.02, 0.148, 0.147, 0.147)
    } else if (style === 'curls') {
      for (let j = 0; j < 10; j++)
        lock(
          0.207 * Math.cos(j * 0.628),
          0.382 + 0.016 * Math.sin(j),
          0.193 * Math.sin(j),
          0.183,
          0.192,
          0.191,
          0,
          true,
        )
      lock(0, 0.49, 0, 0.415, 0.236, 0.405, 0, true)
    } else {
      lock(-0.085, 0.392, 0.158, 0.377, 0.163, 0.185, 0.24)
      lock(0.172, 0.364, 0.152, 0.176, 0.129, 0.156, -0.43)
      if (style === 'tuft') lock(0.052, 0.453, 0.055, 0.363, 0.137, 0.334, -0.15)
      if (style === 'bun') lock(0, 0.489, -0.206, 0.259, 0.26, 0.27, 0, true)
      if (style === 'beard') {
        lock(0, 0.048, 0.042, 0.448, 0.138, 0.336)
        for (const d of [-1, 1]) lock(d * 0.2, 0.118, 0.089, 0.084, 0.174, 0.196)
      }
      if (style === 'scarf' || style === 'bob') {
        lock(0, 0.134, -0.178, 0.512, 0.44, 0.166)
        for (const d of [-1, 1]) lock(d * 0.235, 0.184, -0.041, 0.103, 0.38, 0.337)
      }
    }

    for (const d of [-1, 1]) {
      const shoulder = joint(chest, d * 0.277, 0.416, 0)
      const elbow = joint(shoulder, 0, -0.265, 0)
      const thigh = joint(hips, d * 0.117, 0, 0)
      const knee = joint(thigh, 0, -0.31, 0)
      const foot = joint(knee, 0, -0.307, 0)
      this.limbs.push({ shoulder, elbow, thigh, knee, foot })
      p(chest, 'box', shade, d * 0.161, 0.102, 0.161, 0.112, 0.021, 0.017, 0, 0, 0.52 * d)
      p(shoulder, 'soft', coat, 0, -0.092, 0, 0.175, 0.332, 0.213)
      p(elbow, 'soft', coat, 0, -0.083, 0, 0.165, 0.259, 0.192)
      p(elbow, 'soft', staff ? gold : shade, 0, -0.183, 0, 0.166, 0.043, 0.183)
      p(elbow, 'soft', skin, 0, -0.257, 0, 0.134, 0.162, 0.151)
      p(elbow, 'ball', skin, -0.047 * d, -0.234, 0.053, 0.08, 0.099, 0.098)
      if (d > 0 && !staff && (index % 3 === 0 || this.glasses)) {
        p(elbow, 'soft', ink, 0, -0.201, 0, 0.155, 0.05, 0.172)
        const dial = (this.dial = joint(elbow, 0, -0.196, 0))
        p(dial, 'round', gold, 0, 0, 0.093, 0.103, 0.022, 0.103, Math.PI * 0.5)
        p(dial, 'round', cream, 0, 0, 0.106, 0.084, 0.013, 0.084, Math.PI * 0.5)
        p(dial, 'box', ink, 0.011, 0, 0.114, 0.036, 0.009, 0.005)
        p(dial, 'box', ink, 0, 0.014, 0.114, 0.009, 0.033, 0.005)
      }
      p(thigh, 'soft', pants, 0, -0.144, 0, 0.201, 0.386, 0.239)
      p(knee, 'soft', pants, 0, -0.113, 0, 0.188, 0.346, 0.204)
      p(knee, 'soft', staff ? pants : accent, 0, -0.251, 0, 0.174, 0.076, 0.177)
      p(foot, 'soft', player ? 0x874125 : staff ? 0x152136 : 0x392e32, 0, -0.009, 0.035, 0.198, 0.137, 0.321)
      p(foot, 'soft', staff ? ink : cream, 0, -0.063, 0.039, 0.2, 0.05, 0.329)
      if (player) p(foot, 'box', cream, 0, 0.04, 0.118, 0.117, 0.03, 0.046)
    }
  }

  pose(
    t: number,
    move: Move,
    active: number,
    age: number,
    walking: number,
    seated: boolean,
    look = 0,
    stride = t * 7 + this.phase,
    friendly = false,
    sit = Number(seated),
  ) {
    const frozen = move === 'frozen',
      phase = this.phase
    if (frozen) t = 0
    const a = clamp(active)
    const run = clamp(walking - 1)
    const sway = Math.sin(t * 1.94 + phase)
    const swing = Math.sin(stride)
    const walk = clamp(walking)
    const blink = (t + phase) % (3.64 + 0.1 * Math.cos(phase))
    const cheer = move === 'cheer' || move === 'applause' ? a : 0
    const jump = !seated && move === 'cheer' ? Math.max(0, Math.sin(t * 9 + phase)) ** 2 * a : 0
    const smile = friendly || move === 'help' || move === 'cake' || move === 'cheer' || move === 'applause'
    const worried = move === 'disbelief' || move === 'drop' || move === 'stare' || move === 'cancel'
    const watch = move === 'watch' ? a * ease((0.42 + Math.sin(t * 3 + phase)) / 0.78) : 0
    const phone = move === 'phone' ? a : 0
    const whisper = move === 'whisper' ? a : 0
    const startled = worried ? a : 0
    if (this.oldAge !== age) {
      this.oldAge = age
      for (const color of this.locks) color.copy(this.natural).lerp(gray, clamp(age) ** 1.55)
    }
    this.root.scale.setScalar(this.size * (1 - age * 0.05))
    this.shadow.visible = !seated
    this.backpack.visible = !seated
    this.mobile.visible = phone > 0.5
    this.hips.position.y =
      0.705 - 0.129 * sit - 0.028 * age + 0.133 * jump + walk * ((0.046 + 0.044 * run) * swing * swing - 0.04)
    this.hips.rotation.y = walk * swing * 0.115
    this.torso.rotation.set(
      0.012 * sway + 0.18 * age + 0.117 * walk + 0.104 * run + 0.055 * watch - 0.092 * startled - 0.075 * sit,
      -0.23 * walk * swing + 0.025 * sway,
      0.024 * sway + 0.031 * swing * walk,
    )
    this.torso.position.y = (0.007 + 0.005 * cheer) * sway
    const nod = Math.sin(t * (smile ? 6 : 1.75) + phase)
    const tilt = move === 'stare' ? -0.47 * a : move === 'suspicious' ? -0.12 * a : 0
    this.head.rotation.set(
      0.018 + 0.035 * nod + 0.54 * watch + 0.39 * phone + tilt - 0.086 * walk - 0.09 * age - 0.13 * startled,
      T.MathUtils.clamp(look, -1.23, 1.23) + 0.049 * sway + 0.17 * watch + 0.091 * walk * swing,
      0.025 * sway + (move === 'suspicious' ? 0.14 * a : 0) + whisper * 0.17,
    )
    this.eyes.scale.y = frozen
      ? 1
      : Math.max(0.061, Math.min(1, Math.abs(blink - 0.112) * 12)) * (1 + 0.18 * startled)
    this.smile.visible = smile
    this.mouth.visible = !smile
    this.mouth.scale.y = 0.85 + startled * 2.7 + whisper * (2 + Math.sin(t * 22))
    this.mouth.rotation.z = move === 'suspicious' ? 0.19 * a : 0
    for (let i = 0; i < 2; i++) {
      const d = i * 2 - 1
      this.brows[i].position.y = 0.285 + 0.032 * startled + (i === 0 && move === 'suspicious' ? 0.042 * a : 0)
      this.brows[i].rotation.z = -d * ((smile ? -0.035 : 0.102) + 0.2 * startled + 0.11 * whisper)
      const { shoulder, elbow, thigh, knee, foot } = this.limbs[i]
      const lift = Math.max(0, d * Math.cos(stride))
      const bent = (0.168 + lift * (0.438 + run * 0.714)) * walk
      thigh.rotation.x = -1.24 * sit - d * swing * walk * (0.54 + 0.269 * run) - bent * 0.42 - 0.062 * age
      knee.rotation.x = 1.27 * sit + bent + 0.124 * age
      foot.rotation.x = -0.051 * sit - (thigh.rotation.x + knee.rotation.x) * (0.79 - 0.59 * lift * walk)
      foot.rotation.y = d * 0.065

      // Walking arms swing in opposition to the corresponding foot. Other
      // gestures blend in from that natural resting position.
      const forward = (0.38 + 0.11 * run) * d * swing * walk
      const x = d * (0.331 + 0.022 * sway)
      const y = -0.086 + 0.21 * Math.abs(forward) + 0.215 * sit + 0.093 * run
      const z = 0.066 - forward + 0.256 * sit + 0.094 * run
      let tx = x,
        ty = y,
        tz = z
      switch (move) {
        case 'coffee':
        case 'drop':
          if (i === 1) {
            tx = 0.294
            ty = move === 'coffee' ? 0.336 : 0.286
            tz = move === 'coffee' ? 0.378 : 0.194
          }
          break
        case 'cake':
          tx = d * 0.37
          ty = 0.129
          tz = 0.378
          break
        case 'cancel':
        case 'help':
          if (i === 1) {
            tx = 0.556
            ty = 0.386 + nod * 0.11
            tz = 0.26
          } else {
            tx = -0.143
            ty = 0.327
            tz = 0.274
          }
          break
        case 'stare':
          break
        case 'disbelief':
          if (i === 0) {
            tx = -0.149
            ty = 0.586
            tz = 0.281
          } else {
            tx = 0.49
            ty = 0.278 + 0.065 * sway
            tz = 0.31
          }
          break
        case 'suspicious':
          if (i === 0) {
            tx = -0.058
            ty = 0.542
            tz = 0.269
          } else {
            tx = -0.006
            ty = 0.212
            tz = 0.208
          }
          break
        case 'whisper':
          if (i === 1) {
            tx = 0.167
            ty = 0.632
            tz = 0.247
          }
          break
        case 'watch':
          if (i === 1) {
            tx = x + (0.03 - x) * watch
            ty = y + (0.349 - y) * watch
            tz = z + (0.385 - z) * watch
          } else {
            tx = x + (-0.121 - x) * watch
            ty = y + (0.265 - y) * watch
            tz = z + (0.269 - z) * watch
          }
          break
        case 'drive':
          tx = d * 0.204
          ty = 0.32
          tz = 0.446
          break
        case 'phone':
          tx = 0.074 + d * 0.102
          ty = 0.233
          tz = 0.386
          break
        case 'applause': {
          const cycle = Math.sin(t * (8.34 + 0.42 * Math.cos(phase)) + phase)
          tx = d * (0.058 + 0.215 * cycle * cycle)
          ty = 0.43 + 0.038 * nod
          tz = 0.414
          break
        }
        case 'cheer':
          tx = d * (0.44 + 0.084 * nod)
          ty = 0.861 + 0.06 * d * sway
          tz = 0.067
          break
      }
      reach(shoulder, elbow, d, x + (tx - x) * a, y + (ty - y) * a, z + (tz - z) * a)
      if (i === 1 && this.dial) {
        const normal = direction.set(0.78, 0.93, 0.1).applyQuaternion(rotation.invert())
        this.dial.rotation.y = watch * Math.atan2(normal.x, normal.z)
      }
    }
  }
}
