import type { Journey } from './journey.ts'
import type { Goal, Beat } from './EventDirector.ts'
import { platformGoal } from './EventDirector.ts'
import { networkRoute, networkHeight, trackAt, trackZ } from './navigation.ts'
import type { Point } from './navigation.ts'
import { tracks } from './scenarios.ts'
import type { Scene } from './scene.ts'
import type { Track } from './world.ts'
import './adventure.css'

const get = (id: string) => document.getElementById(id)!
const panel = get('objectives')
const map = get('plan') as HTMLCanvasElement
const c = map.getContext('2d')!
const target = get('waypoint')
const palette = { 4: '#6faaff', 6: '#64e5c4', 7: '#ffab64' }
const mx = (x: number) => 16 + (x + 41) * 2.12
const mz = (z: number) => 10 + (z + 66) * 1.24
const dist = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.z - b.z, networkHeight(a.x, a.z) - networkHeight(b.x, b.z))
let lastKey = '',
  lastTime = -1,
  lastWorld: Journey | null = null
let paths: Point[][] = []
function currentLocation(p: Point) {
  const n = trackAt(p)
  if (n) return 'Gleis ' + n
  if (p.x >= 31) return p.z > 13 ? 'Bussteig B' : 'Osthalle'
  if (p.x <= -34) return 'Westpassage'
  return (p.x > 0 ? 'Treppe' : 'Rampe') + ' · ' + tracks.find((t) => Math.abs(p.z - trackZ(t) - 3) < 3)
}
function drawMap(g: Journey, route: Point[]) {
  const p = g.world.player
  c.setTransform(2, 0, 0, 2, 0, 0)
  c.clearRect(0, 0, 212, 126)
  c.strokeStyle = '#7390ad'
  c.lineCap = 'round'
  for (const x of [-37, 37]) {
    c.lineWidth = x === 37 ? 15 : 9
    c.beginPath()
    c.moveTo(mx(x), mz(-64))
    c.lineTo(mx(x), mz(x < 0 ? 6 : 15))
    c.stroke()
  }
  for (const n of tracks) {
    const y = mz(trackZ(n) + 3)
    c.lineWidth = 7
    c.strokeStyle = '#7390ad'
    c.beginPath()
    c.moveTo(mx(-37), y)
    c.lineTo(mx(37), y)
    c.stroke()
    c.strokeStyle = palette[n]
    c.lineWidth = 15
    c.beginPath()
    c.moveTo(mx(-16), y)
    c.lineTo(mx(16), y)
    c.stroke()
    c.textAlign = 'center'
    c.fillStyle = palette[n]
    c.font = '800 13px "Inter Variable"'
    c.fillText(String(n), 10, y + 4.5)
    if (g.world.closedEast === n) {
      c.fillStyle = '#ff6552'
      c.fillRect(mx(24), y - 6, 5, 12)
    }
  }
  if (route.length) {
    c.lineWidth = 4
    c.strokeStyle = '#ffcb34'
    c.beginPath()
    c.moveTo(mx(p.x), mz(p.z))
    for (const node of route) c.lineTo(mx(node.x), mz(node.z))
    c.stroke()
    const to = route.at(-1)!
    c.fillStyle = '#ffc92e'
    c.strokeStyle = '#16294a'
    c.lineWidth = 1.6
    c.beginPath()
    c.arc(mx(to.x), mz(to.z), 5.2, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  c.save()
  c.translate(mx(p.x), mz(p.z))
  c.rotate(Math.PI - p.yaw)
  c.beginPath()
  c.moveTo(0, -8)
  c.lineTo(6, 6)
  c.lineTo(0, 4)
  c.lineTo(-6, 6)
  c.closePath()
  c.strokeStyle = '#142643'
  c.lineWidth = 3
  c.stroke()
  c.fillStyle = '#ffffff'
  c.fill()
  c.restore()
}
export function updateStationHud(g: Journey, view: Scene) {
  const w = g.world,
    d = g.director
  const active = w.network && g.phase === 'wait' && !g.preview && !g.locked
  const host = get('terminal-ui')
  host.hidden = !active
  if (!active) return
  const rare = w.platform as Track
  const b: Beat = d?.beat ?? {
    title: 'Gleisänderung',
    goals: [platformGoal(rare, 'Zum Zug', 1.75, 3.45, true, 2.35)],
    duration: 0,
  }
  const index = d?.selected ?? 0
  const key = d ? String(d.revision) : 'G' + g.rare.changeNumber
  const change = lastWorld !== g || key !== lastKey
  if (change) {
    lastWorld = g
    lastKey = key
    panel.dataset.step = key
    panel.innerHTML =
      '<div class="objective-label">' +
      (d ? 'REISEZIEL · KÖLN HBF' : 'AKTUELLE VERBINDUNG') +
      '</div><h3>' +
      b.title +
      '</h3>' +
      b.goals
        .map(
          (o, i) =>
            '<button data-goal="' +
            i +
            '"><kbd>' +
            (b.goals.length === 1 ? 'E' : String(i + 1)) +
            '</kbd><span>' +
            o.label +
            '<small>' +
            o.place +
            '</small></span><b></b></button>',
        )
        .join('')
  }
  const p = w.player
  if (change || lastTime > g.elapsed || g.elapsed - lastTime > 0.3) {
    paths = b.goals.map((o) => networkRoute(p, o.x, o.z, w.closedEast))
    lastTime = g.elapsed
  }
  const nodes = panel.querySelectorAll('button')
  b.goals.forEach((o, i) => {
    const node = nodes[i],
      path = paths[i]
    const near = dist(p, o) <= o.radius
    node.classList.toggle('near', near)
    node.classList.toggle('selected', index === i)
    const length = path.reduce((sum, q, j) => sum + dist(j ? path[j - 1] : p, q), 0)
    const running = g.target && dist(g.target, o) < 0.1
    const text = near ? 'Aktion' : (running ? '› ' : '') + Math.ceil(length) + ' m'
    if (node.lastChild!.textContent !== text) node.lastChild!.textContent = text
  })
  const loc = currentLocation(p)
  if (get('where').textContent !== loc) get('where').textContent = loc
  const route = paths[index] ?? []
  drawMap(g, route)
  const o = b.goals[index]
  target.hidden = !o
  if (!o) return
  const next = route.find((n) => dist(n, p) > 1.3) ?? o
  const length = dist(next, p)
  const frac = Math.min(1, 4.4 / Math.max(0.001, length))
  const x = p.x + (next.x - p.x) * frac,
    z = p.z + (next.z - p.z) * frac
  const pos = view.project(x, networkHeight(x, z) + 0.14, z)
  const near = dist(p, o) <= o.radius
  target.classList.toggle('reached', near)
  target.style.left = pos.x + 'px'
  target.style.top = pos.y + 'px'
  const at = view.project(p.x, p.y + 0.14, p.z)
  target.style.rotate = (near ? 0 : Math.atan2(pos.x - at.x, at.y - pos.y)) + 'rad'
  target.dataset.goal = String(index)
  target.setAttribute('aria-label', o.label)
}
