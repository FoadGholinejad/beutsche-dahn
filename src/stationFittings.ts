import * as THREE from 'three'
import { Builder, ao, decal, label, paintSurface } from './stationKit.ts'
import type { WorldFrame } from './world.ts'

const navy = '#1d3043',
  zinc = '#9daeb4',
  steel = '#4f6672'
const unit = Math.PI / 2

function plus(base: string, offset: number) {
  const [h, m] = base.split(':').map(Number)
  const t = h * 60 + m + offset
  return [Math.floor(t / 60) % 24, t % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

function paintBoard(c: CanvasRenderingContext2D, w: WorldFrame, base: string) {
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = '#f5fbff',
    bold = true,
  ) {
    c.fillStyle = color
    c.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif'
    c.textAlign = 'left'
    c.fillText(str, x, y, width)
  }
  c.fillStyle = '#0c2349'
  c.fillRect(0, 0, 1240, 486)
  c.fillStyle = w.swiss ? '#c83236' : '#183866'
  c.fillRect(0, 0, 1240, 99)
  // Clock icon and a railway pictogram on the departure board.
  c.strokeStyle = 'white'
  c.lineWidth = 5
  c.beginPath()
  c.arc(60, 49, 29, 0, Math.PI * 2)
  c.stroke()
  c.beginPath()
  c.moveTo(60, 30)
  c.lineTo(60, 49)
  c.lineTo(74, 54)
  c.stroke()
  text('Abfahrt', 116, 71, 63, 275)
  text('Departures', 388, 68, 35, 245, '#bed2ea', false)
  text(w.clock, 1035, 71, 65, 194)
  const atDestination = w.station === w.destination
  const rows = w.swiss
    ? ([
        [plus(base, 2), 'IC 1', 'Genève', 4, 0],
        [plus(base, 6), 'IR 36', 'Basel SBB', 16, 0],
        [plus(base, 10), 'IC 5', 'St. Gallen', 9, 0],
        [plus(base, 13), 'S 8', 'Winterthur', 41, 0],
        [plus(base, 18), 'IR 70', 'Luzern', 6, 0],
      ] as const)
    : atDestination
      ? ([
          [plus(base, 3), 'RE 1', 'Aachen Hbf', w.platform, 0],
          [plus(base, 5), 'ICE 102', 'Dortmund Hbf', 6, 5],
          [plus(base, 8), 'S 12', 'Hennef', 10, 3],
          [w.connection ?? plus(base, 14), 'RE 5', 'Bonn Hbf', 8, w.connection ? 0 : 16],
          [plus(base, 18), 'ICE 721', 'München Hbf', 5, 0],
        ] as const)
      : ([
          [w.departure, w.trainName, w.destination, w.platform, w.delay],
          [plus(w.departure, 4), 'ICE 612', 'Hamburg Hbf', 6, 35],
          [plus(w.departure, 7), 'S 1', 'Essen Hbf', 3, 8],
          [plus(w.departure, 13), 'RE 6', 'Düsseldorf Hbf', 8, 20],
          [plus(w.departure, 18), 'IC 2047', 'Hannover Hbf', 5, 5],
        ] as const)
  rows.forEach(([time, line, city, platform, delay], i) => {
    const y = 100 + i * 77
    c.fillStyle = i % 2 ? '#142e54' : '#0a1e3e'
    c.fillRect(0, y, 1240, 76)
    const cancelled = !w.punctual && i === 0 && w.cancelled
    const late = !w.punctual && delay > 0
    const early = !w.punctual && delay < 0
    const color = cancelled ? '#ff8b79' : late ? '#ffd166' : early ? '#91dcff' : '#8de6bd'
    const status = cancelled ? 'Ausfall' : late ? '+' + delay : early ? String(delay) : 'pünktlich'
    text(time, 25, y + 56, 51, 139)
    c.fillStyle = line.startsWith('S') ? '#08794b' : line.startsWith('IC') ? '#f8f6f1' : '#d73343'
    c.fillRect(190, y + 12, 168, 53)
    text(line, 204, y + 53, 39, 140, line.startsWith('IC') ? '#b12734' : 'white')
    text(city, 386, y + 56, 51, 443)
    text(status, 864, y + 55, 47, 194, color)
    text('Gl. ' + platform, 1090, y + 54, 43, 134)
  })
}

export function displays(parent: THREE.Object3D) {
  const board = new THREE.Group(),
    railSigns = new THREE.Group(),
    peripheralSigns = new THREE.Group()
  parent.add(board, railSigns, peripheralSigns)
  const b = new Builder(board)
  b.group.position.set(-4.5, 3.45, 1.7)
  b.group.rotation.y = 0.35
  b.box(0, 0, 0, 5.43, 2.273, 0.25, navy)
  b.box(0, 0, 0.115, 5.315, 2.152, 0.061, '#101d2c')
  b.box(0, 1.148, 0, 5.53, 0.08, 0.374, steel)
  b.box(0, -1.121, 0, 5.42, 0.09, 0.283, steel)
  for (const s of [-1, 1]) {
    b.box(s * 2.35, -2.176, -0.081, 0.162, 2.51, 0.157, steel)
    b.box(s * 2.35, -3.308, -0.076, 0.255, 0.28, 0.291, zinc)
    b.box(s * 2.35, -3.409, -0.076, 0.317, 0.082, 0.334, navy)
    b.box(s * 2.35, -1.206, -0.071, 0.254, 0.243, 0.211, zinc)
    b.box(s * 2.707, 0, 0.036, 0.038, 2.232, 0.189, zinc)
  }
  b.finish()
  ao(board, -6.736, 2.446, 0.83, 0.62)
  ao(board, -2.324, 0.821, 0.84, 0.64)
  const screen = paintSurface(1240, 486)
  const display = decal(b.group, screen.texture, 0, 0, 0.15, 5.225, 2.048)
  const fixture = new Builder(board)
  fixture.box(-1.741, 3.028, 0.718, 0.669, 0.075, 0.096, steel)
  fixture.box(-1.533, 3.028, 0.892, 0.088, 0.099, 0.441, steel)
  fixture.box(-1.533, 3.028, 1.135, 0.425, 0.309, 0.276, navy)
  fixture.box(-1.533, 3.028, 1.292, 0.515, 0.372, 0.15, zinc)
  for (let i = 0; i < 7; i++) fixture.box(-1.533, 2.884 + 0.048 * i, 1.374, 0.446, 0.024, 0.036, navy)
  fixture.box(-2.369, 1.678, 0.987, 0.348, 0.577, 0.099, navy)
  fixture.box(-2.369, 1.692, 1.047, 0.298, 0.524, 0.071, '#ece8d9')
  fixture.box(-2.369, 1.801, 1.085, 0.223, 0.165, 0.062, '#5a9fac')
  fixture.rod(-2.369, 1.561, 1.096, 0.037, 0.077, '#ed4d3f', unit)
  // Station, clock and platform number signs.
  fixture.finish()
  const rail = new Builder(railSigns)
  rail.box(8.765, 3.24, 0.286, 0.13, 6.51, 0.13, steel)
  rail.box(8.765, 0.267, 0.286, 0.269, 0.559, 0.273, zinc)
  rail.box(7.287, 4.418, 0.286, 2.955, 0.118, 0.181, steel)
  rail.beam(8.739, 5.514, 0.286, 7.284, 4.404, 0.286, 0.067, 0.067, steel)
  rail.box(6.552, 3.737, 0.286, 1.191, 1.209, 0.181, navy)
  const platform = paintSurface(236, 256)
  decal(railSigns, platform.texture, 6.552, 3.737, 0.393, 1.119, 1.126)
  rail.rod(7.919, 3.733, 0.277, 0.551, 0.256, navy, unit)
  rail.box(7.919, 4.335, 0.283, 0.081, 0.217, 0.078, navy)
  const face = paintSurface(300, 300)
  decal(railSigns, face.texture, 7.919, 3.733, 0.422, 1.028, 1.028, 0, 0, true)
  rail.finish()
  const places = new Builder(peripheralSigns)
  const station = paintSurface(860, 165)
  for (const [x, y, z, ry] of [
    [-15.58, 2.62, 1.224, 0.28],
    [0.26, 3.418, -8.712, 0],
    [13.828, 2.715, 1.55, -0.24],
  ]) {
    places.box(x, y, z, 4.929, 1.026, 0.111, navy, 0, ry)
    for (const sign of [-1, 1]) {
      places.box(
        x + sign * 2.048 * Math.cos(ry),
        y / 2,
        z - sign * 2.048 * Math.sin(ry),
        0.091,
        y,
        0.09,
        steel,
      )
    }
    decal(
      peripheralSigns,
      station.texture,
      x + Math.sin(ry) * 0.061,
      y,
      z + Math.cos(ry) * 0.061,
      4.782,
      0.926,
      ry,
    )
  }
  places.finish()
  let prev = '',
    base = '',
    lastStation = ''
  return (w: WorldFrame) => {
    railSigns.visible = !w.road
    peripheralSigns.visible = board.visible = !w.road && !w.menu
    if (w.road) return
    display.material.color.setScalar(1 - w.flicker * (0.64 + 0.35 * Math.sin(w.time * 71)))
    const key = [
      w.clock,
      w.platform,
      w.station,
      w.departure,
      w.trainName,
      w.destination,
      w.delay,
      w.cancelled,
      w.punctual,
      w.swiss,
    ].join('/')
    if (prev === key) return
    prev = key
    if (w.station !== lastStation) {
      lastStation = w.station
      base = w.clock
    }
    paintBoard(screen.context, w, base)
    screen.texture.needsUpdate = true
    const p = platform.context
    p.fillStyle = '#142d57'
    p.fillRect(0, 0, 236, 256)
    // The train can be reassigned to a new platform. The physical sign stays put.
    p.textAlign = 'center'
    p.fillStyle = 'white'
    p.font = 'bold 206px Arial'
    p.fillText('4', 118, 201, 220)
    platform.texture.needsUpdate = true
    const c = face.context
    c.fillStyle = '#fffbec'
    c.beginPath()
    c.arc(150, 150, 149, 0, Math.PI * 2)
    c.fill()
    c.save()
    c.translate(150, 150)
    c.fillStyle = '#112037'
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0
      c.fillRect(big ? -6 : -2, -144, big ? 12 : 4, big ? 29 : 13)
      c.rotate(Math.PI / 30)
    }
    const [h, m] = w.clock.split(':').map(Number)
    const hour = ((h + m / 60) * Math.PI) / 6
    c.rotate(hour)
    c.fillRect(-8, -84, 16, 104)
    c.rotate((m * Math.PI) / 30 - hour)
    c.fillRect(-6, -118, 12, 138)
    c.fillStyle = '#db2c39'
    c.beginPath()
    c.arc(0, 0, 11, 0, Math.PI * 2)
    c.fill()
    c.restore()
    face.texture.needsUpdate = true
    const s = station.context
    s.fillStyle = '#17376a'
    s.fillRect(0, 0, 860, 165)
    s.font = 'bold 110px Arial'
    s.fillStyle = 'white'
    s.textAlign = 'center'
    s.fillText(w.station, 430, 121, 817)
    station.texture.needsUpdate = true
  }
}

export function elevator(parent: THREE.Object3D) {
  const lift = new Builder(parent)
  lift.group.position.set(8, 0, 5)
  lift.box(0, 1.661, -1.958, 2.761, 3.339, 0.13, steel)
  lift.box(0, 1.558, -1.852, 2.356, 3.135, 0.098, zinc)
  lift.box(0, 0.776, -1.772, 2.303, 0.082, 0.105, '#dfcb83')
  lift.box(0, 0.044, -0.933, 2.771, 0.061, 2.05, '#919da4')
  lift.box(0, 3.165, -0.942, 2.784, 0.306, 2.116, steel)
  lift.box(0, 3.323, -0.943, 2.961, 0.104, 2.244, navy)
  lift.box(0, 2.902, -0.931, 1.599, 0.041, 1.309, '#fff6d2')
  const doors: { s: number; g: THREE.Group }[] = []
  for (const s of [-1, 1]) {
    lift.box(s * 1.299, 1.603, -1, 0.152, 3.238, 1.923, steel)
    lift.box(s * 1.182, 1.387, 0, 0.425, 2.811, 0.143, zinc)
    lift.box(s * 1.211, 1.367, 0.083, 0.301, 2.717, 0.116, navy)
    lift.box(s * 1.348, 1.527, -0.948, 0.075, 2.713, 1.584, '#4e7583')
    lift.box(s * 1.399, 1.673, -1.023, 0.073, 3.343, 0.136, zinc)
    const d = new Builder(lift.group)
    d.box(s * 0.508, 1.39, -0.109, 1.005, 2.672, 0.155, steel)
    d.box(s * 0.521, 1.39, -0.033, 0.953, 2.636, 0.067, '#b3c2c6')
    d.box(s * 0.503, 1.78, 0.005, 0.619, 0.955, 0.049, navy)
    d.box(s * 0.503, 1.783, 0.033, 0.518, 0.848, 0.023, '#4c7085')
    d.box(s * 0.511, 0.346, 0.012, 0.931, 0.266, 0.022, zinc)
    doors.push({ s, g: d.finish() })
  }
  lift.box(0, 2.858, 0.003, 2.749, 0.513, 0.158, navy)
  lift.box(1.216, 1.438, 0.176, 0.201, 0.625, 0.098, zinc)
  lift.rod(1.216, 1.597, 0.252, 0.071, 0.061, '#9bde94', unit)
  lift.rod(1.216, 1.353, 0.252, 0.071, 0.061, '#e1e9e9', unit)
  label(lift.group, '↑↓   Aufzug', 0, 2.854, 0.089, 2.59, 0.441)
  lift.finish()
  ao(lift.group, 0, -0.31, 4.57, 2.229)
  // Fade the near wall when walking on the strip of platform behind it.
  // Clone the shared materials so the rest of the station stays opaque.
  const surfaces: THREE.Material[] = []
  lift.group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const surface = (node.material = node.material.clone())
    surface.transparent = true
    surfaces.push(surface)
  })
  return (w: WorldFrame) => {
    lift.group.visible = !w.menu
    const behind = Math.max(0, Math.min(1, (3.12 - w.player.z) * 3, (2.38 - Math.abs(w.player.x - 8)) * 2))
    for (const surface of surfaces) surface.opacity = 1 - 0.93 * behind
    for (const { s, g } of doors) {
      g.scale.x = 1 - w.elevator * 0.965
      g.position.x = w.elevator * s * 0.978
    }
  }
}

export function vending(parent: THREE.Object3D) {
  const b = new Builder(parent)
  b.group.position.set(-9.044, 0, 5.06)
  b.group.rotation.y = 0.45
  b.box(0, 1.038, 0, 1.159, 2.061, 0.621, '#e33d45')
  b.box(0, 1.003, 0.297, 1.05, 1.976, 0.105, '#cb2731')
  b.box(0, 1.188, 0.388, 0.909, 1.045, 0.108, navy)
  b.box(-0.111, 1.347, 0.435, 0.571, 0.499, 0.075, '#87c6db')
  b.box(0.281, 1.344, 0.451, 0.14, 0.42, 0.045, zinc)
  b.box(0.281, 1.398, 0.473, 0.101, 0.063, 0.029, '#6be09f')
  b.box(0.281, 1.141, 0.471, 0.106, 0.028, 0.031, navy)
  b.box(0, 0.896, 0.456, 0.658, 0.152, 0.091, steel)
  b.box(0, 0.895, 0.506, 0.521, 0.063, 0.059, navy)
  b.box(0, 0.296, 0.376, 0.922, 0.296, 0.067, steel)
  label(b.group, 'Fahrkarten', 0, 1.872, 0.379, 0.986, 0.252, '#cb2731')
  b.finish()
  ao(parent, -9.044, 5.065, 1.891, 1.199)
}
