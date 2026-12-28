import type { Actor, Move } from './peopleActor.ts'
import type { WorldFrame, Track } from './world.ts'
import { networkHeight, networkWalkable, passengerRoute, trackAt, trackZ } from './navigation.ts'
import type { Point } from './navigation.ts'

const startingPairs = [
  [33.35, 8.2],
  [36.14, 8.85],
  [38.1, 9.3],
  [39.78, 10.43],
  [34.37, 11.67],
  [34.9, 12.85],
  [38.7, 12.64],
]
const waitingPairs = [
  [-1.11, 2.38],
  [0, 3.74],
  [-4.5, 2.52],
  [2.43, 3.69],
  [5.16, 2.31],
  [-5.73, 3.55],
  [1.29, 1.52],
]
// Independent pace (m/s), lateral spacing on the bridge, and stair lane.
// The front runners keep up with a sprint and a few catch up at walking pace.
const runners = [
  [3.21, 0.94, 2.05],
  [3.87, 2.82, 3.67],
  [3.47, 4.7, 2.85],
  [4.06, 3.76, 2.85],
  [2.77, 1.88, 1.68],
  [3.12, 5.61, 2.05],
  [3.78, 1.31, 2.98],
]
const stations = [4, 6, 7] as const
const bystanders = [
  [-10.74, 2.79],
  [-8.23, 1.29],
  [-1.31, 4.52],
  [6.68, 1.97],
  [11.27, 3.09],
]
const patrols = [
  [33, -4, 4],
  [38, -14, 6],
  [35, -24, 8],
  [40, -34, 3],
  [33, -40, 4],
  [37, -52, 5],
  [39, -61, 4],
  [-37, -31, 20],
]
const distance = (q: Point, p: Point) => Math.hypot(q.x - p.x, q.z - p.z)
const interpolateAngle = (a: number, b: number, f: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, f)

function target(i: number, track: Track | 0): Point {
  if (!track) return { x: i % 2 ? 34.4 - i * 0.38 : 38.52 + i * 0.48, z: 14.42 - (i % 3) * 1.18 }
  const [x, z] = waitingPairs[i]
  return { x, z: trackZ(track) + z }
}

// Travellers remember their place in the station even while off camera. They
// reroute from that exact point when an announcement changes their destination.
export class RunningCrowd {
  private lastGoal = -1
  private lastClosure = -1
  private lastTime = 0
  private world?: WorldFrame
  runners: { point: Point; route: Point[]; stride: number; speed: number; yaw: number; start: number }[] = []

  update(w: WorldFrame) {
    if (this.world !== w || this.lastTime > w.time) {
      const initial = trackAt(w.player)
      this.runners = startingPairs.map(([x, z], i) => ({
        point: initial ? target(i, initial) : { x, z },
        route: [],
        stride: i,
        speed: 0,
        yaw: Math.PI,
        start: 0,
      }))
      this.lastGoal = -1
      this.lastTime = w.time
      this.world = w
    }
    const dt = w.time - this.lastTime
    this.lastTime = w.time
    if (this.lastGoal !== w.crowdGoal || this.lastClosure !== w.closedEast) {
      this.lastGoal = w.crowdGoal
      this.lastClosure = w.closedEast
      this.runners.forEach((runner, i) => {
        const goal = target(i, w.crowdGoal)
        const from = { ...runner.point }
        runner.route = []
        // If a gate shuts behind a passenger, leave the flight at the nearest
        // landing first. No passenger ever gets moved to a different platform.
        if (w.closedEast && !networkWalkable(from, w.closedEast)) {
          from.x = from.x > 24 ? 31.6 : 17
          runner.route.push({ ...from })
        }
        const [, offset, lane] = runners[i]
        const path = passengerRoute(from, goal, w.closedEast, offset, lane)
        runner.route.push(...path)
        runner.start = w.time + 0.075 * (i % 4) + 0.04 * i
      })
    }
    this.runners.forEach((r, i) => {
      const speed = runners[i][0]
      let budget = Math.min(dt, Math.max(0, w.time - r.start)) * speed
      r.speed = 0
      if (r.route.length === 0)
        r.yaw = interpolateAngle(r.yaw, w.crowdGoal ? Math.PI + Math.sin(i) * 0.56 : 0, dt * 4)
      while (r.route.length && budget > 0) {
        const q = r.route[0]
        const d = distance(q, r.point)
        if (d > 0) {
          const step = Math.min(budget, d)
          const dx = q.x - r.point.x,
            dz = q.z - r.point.z
          r.yaw = interpolateAngle(r.yaw, Math.atan2(dx, dz), dt * 16)
          r.speed = speed
          r.stride += step * 3.1
          r.point.x += (dx * step) / d
          r.point.z += (dz * step) / d
          budget -= step
        }
        if (d === 0 || distance(q, r.point) < 1e-6) r.point = r.route.shift()!
      }
    })
  }
}

// Nearby pedestrians sidestep moving passengers and keep a clear lane to
// boarding doors. Rendering culls distant actors but never stops the walkers.
export class StationPeople {
  private group = new RunningCrowd()
  private occupied: Point[] = []
  private lastSeen: number[] = []
  render(w: WorldFrame, passengers: Actor[], employee: Actor) {
    const t = w.time
    this.group.update(w)
    const p = w.player
    this.occupied.length = 0
    if (p.visible) this.occupied.push(p)
    if (employee.root.visible) this.occupied.push(employee.root.position)
    for (const actor of passengers) actor.root.visible = false
    const draw = (
      i: number,
      x: number,
      z: number,
      yaw: number,
      speed: number,
      stride: number,
      move: Move,
    ) => {
      if (Math.abs(x - p.x) > 18 || Math.abs(z - p.z) > 21 || w.crowd === 'empty') return
      // Approach the lane smoothly after passing someone. The logical route
      // stays fixed, so a standing player can never block the whole staircase.
      const actor = passengers[i]
      const last = actor.root.position
      const dt = t - this.lastSeen[i]
      this.lastSeen[i] = t
      const step = dt >= 0 && dt < 0.25 ? dt * Math.max(3.2, speed + 1.6) : Infinity
      const distanceBack = Math.hypot(x - last.x, z - last.z)
      if (distanceBack > step && distanceBack < 6) {
        const q = {
          x: last.x + ((x - last.x) * step) / distanceBack,
          z: last.z + ((z - last.z) * step) / distanceBack,
        }
        if (networkWalkable(q, w.closedEast)) {
          x = q.x
          z = q.z
        }
      }
      for (const other of this.occupied) {
        const dx = x - other.x,
          dz = z - other.z
        if (Math.abs(dx) > 0.9 || Math.abs(dz) > 0.9) continue
        const d = Math.hypot(dx, dz)
        const min = other === p ? 0.87 : 0.72
        if (d >= min) continue
        // Prefer continuing around the same side of an obstruction. A direct
        // radial push would jump through the other person when paths cross.
        const desired = Math.atan2(dz, dx)
        const previous = Math.atan2(last.z - other.z, last.x - other.x)
        let best = Infinity,
          chosen: Point | undefined
        for (let angle = -1; angle < 24; angle++) {
          const a = angle < 0 ? previous : desired + (angle * Math.PI) / 12
          const q = { x: other.x + min * Math.cos(a), z: other.z + min * Math.sin(a) }
          if (!networkWalkable(q, w.closedEast)) continue
          let score = (q.x - x) ** 2 + (q.z - z) ** 2 + 9 * Math.max(0, distance(q, last) - step) ** 2
          for (const person of this.occupied) {
            if (person === other) continue
            const gap = (person === p ? 0.87 : 0.72) ** 2 - (q.x - person.x) ** 2 - (q.z - person.z) ** 2
            if (gap > 0) score += 16 * gap
          }
          if (score < best) {
            best = score
            chosen = q
          }
          if (angle === 0 && score <= (min - d) ** 2 + 0.0001) break
        }
        if (chosen) {
          x = chosen.x
          z = chosen.z
        }
        break
      }
      actor.root.visible = true
      actor.root.position.set(x, networkHeight(x, z), z)
      this.occupied.push(actor.root.position)
      actor.root.rotation.y = yaw
      const moving = speed > 0.12
      const turn = moving ? 0 : Math.sin(t * 0.89 + i * 4) * 0.26
      actor.pose(t, moving ? 'idle' : move, 1, w.age, speed / 2.5, false, turn, stride)
    }
    const react = (i: number, track: Track | null): Move => {
      if (w.reaction !== 'idle' && (!track || track === w.crowdGoal || track === trackAt(p)))
        return w.reaction
      if (track) {
        const state = w.lines[track].status
        if (state === 'Fahrer fehlt' || state === 'Fällt aus' || state === 'Tür defekt')
          return (['disbelief', 'phone', 'watch'] as const)[i % 3]
        if (state === 'Abgefahren' || state === 'Gesperrt') return 'suspicious'
      }
      return i % 4 === 0 ? 'watch' : i % 4 === 1 ? 'phone' : 'idle'
    }
    let id = 0
    for (const r of this.group.runners) {
      draw(id, r.point.x, r.point.z, r.yaw, r.speed, r.stride, react(id, trackAt(r.point)))
      id++
    }
    for (const track of stations) {
      for (const [x, z] of bystanders) {
        const yaw = Math.atan2(-x * 0.49, -z - 1.6) + Math.sin(id * 5) * 0.49
        draw(id, x, trackZ(track) + z, yaw, 0, id, react(id, track))
        id++
      }
    }
    for (const [x, z, range] of patrols) {
      const f = (t * 1.14) / range + id
      const dir = Math.cos(f)
      const yaw = Math.PI * 0.5 * (1 - Math.max(-1, Math.min(1, dir * 5)))
      draw(
        id,
        x,
        z + range * Math.sin(f),
        yaw,
        Math.abs(dir) * 1.14,
        t * 5.7 + id,
        id % 3 === 0 ? 'phone' : 'idle',
      )
      id++
    }
    if (w.prop === 'packed' || w.prop === 'queue' || w.crowd === 'forty') {
      for (let j = 0; id < passengers.length; j++, id++) {
        const d = j % 2 === 0 ? -1 : 1
        draw(
          id,
          37 + d * (1.17 + 0.91 * (Math.floor(j / 2) % 6)),
          16.13 - 0.95 * Math.floor(j / 12) - 0.21 * (j % 3),
          -0.37 * d,
          0,
          id,
          j % 3 === 0 ? 'watch' : 'disbelief',
        )
      }
    }
  }
}
