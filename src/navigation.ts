import type { Bounds } from './walking.ts'
import { clearFurniture, obstacles } from './walking.ts'

export type Point = { x: number; z: number }
const tracks = [4, 6, 7] as const
const epsilon = 1e-8
const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.z - b.z, networkHeight(a.x, a.z) - networkHeight(b.x, b.z))
export function trackZ(track: number) {
  return track === 7 ? -64 : track === 6 ? -32 : 0
}
export function trackAt(p: Point) {
  if (Math.abs(p.x) > 17) return null
  return tracks.find((t) => p.z >= trackZ(t) + 0.45 && p.z <= trackZ(t) + 6.72) ?? null
}
export function networkHeight(x: number, _z: number) {
  // East stairs and the longer accessible ramp both climb to the same deck.
  return Math.min(1, Math.max(0, (Math.abs(x) - 17) / (x < 0 ? 17 : 14))) * 6.8
}

// The inner edge of each elevated passage is guarded by a railing. Carry the
// level end of every flight 60 cm into the passage before allowing a turn.
// Height still changes at the actual top of each staircase.
const east: Bounds = [31.6, 42.6, -68.5, 16.75]
const west: Bounds = [-40.6, -34.6, -68.5, 8.5]
const landings = [-34, -17, 17, 31]
const joins = [west[1], -17, 17, east[0]]
const floors: Bounds[] = [east, west]
const furniture: Bounds[] = []
const stairBack = 1.32
const stairFront = 4.88
for (const t of tracks) {
  const z = trackZ(t)
  floors.push(
    [-17, 17, z + 0.45, z + 6.72],
    [west[1], -17, z + stairBack, z + stairFront],
    [17, east[0], z + stairBack, z + stairFront],
  )
  for (const [l, r, b, f] of obstacles) {
    // The network lift opens onto the rear edge of each platform.
    if (l === 6.25) furniture.push([l, r, z + 4.15, z + 7])
    else furniture.push([l, r, z + b, z + f])
  }
}

function inside(x: number, z: number, [l, r, b, f]: Bounds) {
  return x >= l - epsilon && x <= r + epsilon && z >= b - epsilon && z <= f + epsilon
}
function available(box: Bounds, closedEast: number) {
  return !(closedEast && box[0] === 17 && box[2] === trackZ(closedEast) + stairBack)
}

export function networkWalkable(p: Point, closedEast = 0) {
  return (
    floors.some((b) => available(b, closedEast) && inside(p.x, p.z, b)) &&
    !furniture.some(([l, r, b, f]) => p.x > l && p.x < r && p.z > b && p.z < f)
  )
}

// Each x-band contains disjoint convex rectangles. Split a candidate line at
// their joins. Requiring both ends of each piece to fit on the *same* surface
// prevents cutting through the air between platforms, even on a long click.
export function networkClear(start: Point, end: Point, closedEast = 0) {
  const [a, b] = start.x <= end.x ? [start, end] : [end, start]
  const at = (x: number) => a.z + ((x - a.x) / (b.x - a.x)) * (b.z - a.z)
  let x = a.x,
    z = a.z
  const onFloor = (endX: number, endZ: number) =>
    floors.some((f) => available(f, closedEast) && inside(x, z, f) && inside(endX, endZ, f))
  for (const boundary of joins) {
    if (boundary <= x || boundary >= b.x) continue
    const next = at(boundary)
    if (!onFloor(boundary, next)) return false
    x = boundary
    z = next
  }
  return onFloor(b.x, b.z) && clearFurniture(a, b, furniture)
}

const pin = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
function snap(x: number, z: number, closedEast: number) {
  if (networkWalkable({ x, z }, closedEast)) return { x, z }
  let best = Infinity,
    point: Point = { x: 37, z: 11 }
  const test = (u: number, v: number) => {
    const d = (x - u) ** 2 + (z - v) ** 2
    if (d < best && networkWalkable({ x: u, z: v }, closedEast)) {
      best = d
      point = { x: u, z: v }
    }
  }
  for (const [l, r, b, f] of [...floors, ...furniture]) {
    const u = pin(x, l, r),
      v = pin(z, b, f)
    test(u, v)
    test(l, v)
    test(r, v)
    test(u, b)
    test(u, f)
  }
  return point
}

type Graph = { nodes: Point[]; edges: [number, number][][] }
const graphs = new Map<number, Graph>()
function graph(closure: number) {
  const cached = graphs.get(closure)
  if (cached) return cached
  const nodes: Point[] = []
  for (const [l, r, b, f] of [...floors, ...furniture]) {
    for (const x of [l, r])
      for (const z of [b, f]) {
        if (networkWalkable({ x, z }, closure)) nodes.push({ x, z })
      }
  }
  const edges: [number, number][][] = nodes.map(() => [])
  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < i; j++) {
      if (!networkClear(nodes[i], nodes[j], closure)) continue
      const d = distance(nodes[i], nodes[j])
      edges[i].push([j, d])
      edges[j].push([i, d])
    }
  }
  const result = { nodes, edges }
  graphs.set(closure, result)
  return result
}

// Emit explicit top and bottom points for sloping segments so steering,
// height interpolation and wayfinding all use the same physical turns.
function splitLandings(start: Point, route: Point[]) {
  const points: Point[] = []
  let a = start
  for (const b of route) {
    const cuts = a.x <= b.x ? landings : [...landings].reverse()
    for (const x of cuts) {
      if (x <= Math.min(a.x, b.x) || x >= Math.max(a.x, b.x)) continue
      points.push({ x, z: a.z + ((x - a.x) / (b.x - a.x)) * (b.z - a.z) })
    }
    points.push({ x: b.x, z: b.z })
    a = b
  }
  return points
}

// Keep a runner in the same part of both stair flights and out of the
// player's shortest path across the bridge. Only move a corner when its two
// adjoining segments remain on walkable surfaces, including after a closure.
export function passengerRoute(
  start: Point,
  end: Point,
  closedEast: number,
  lateral: number,
  stairZ: number,
) {
  const route = networkRoute(start, end.x, end.z, closedEast)
  let prev = start
  for (let i = 0; i < route.length - 1; i++) {
    const q = route[i]
    const portal = q.x === east[0] || q.x === west[1]
    if (portal || landings.includes(q.x)) {
      const x = q.x + (portal ? Math.sign(q.x) * lateral : 0)
      const z = 32 * Math.round(q.z / 32) + stairZ
      for (const candidate of [
        { x, z },
        { x, z: q.z },
      ]) {
        if (networkClear(prev, candidate, closedEast) && networkClear(candidate, route[i + 1], closedEast)) {
          route[i] = candidate
          break
        }
      }
    }
    prev = route[i]
  }
  return route
}

/** Visibility routing against a cached deck graph. Per-click work only attaches
 * the two endpoints and finds their shortest path. All waypoints remain physical. */
export function networkRoute(start: Point, x: number, z: number, closedEast = 0): Point[] {
  const end = snap(x, z, closedEast)
  if (networkClear(start, end, closedEast)) return splitLandings(start, [end])
  if (!networkWalkable(start, closedEast)) return []
  const { nodes, edges } = graph(closedEast)
  const distances = nodes.map((p) => (networkClear(start, p, closedEast) ? distance(start, p) : Infinity))
  const visited = new Uint8Array(nodes.length)
  const prev: number[] = Array(nodes.length).fill(-1)
  let best = Infinity,
    tail = -1
  for (;;) {
    let i = -1
    for (let j = 0; j < nodes.length; j++) {
      if (!visited[j] && distances[j] < best && (i < 0 || distances[j] < distances[i])) i = j
    }
    if (i === -1) break
    visited[i] = 1
    const last = distances[i] + distance(nodes[i], end)
    if (last < best && networkClear(nodes[i], end, closedEast)) {
      tail = i
      best = last
    }
    for (const [j, d] of edges[i]) {
      const cost = distances[i] + d
      if (cost < distances[j]) {
        distances[j] = cost
        prev[j] = i
      }
    }
  }
  if (tail < 0) return []
  const path: Point[] = [end]
  for (let i = tail; i >= 0; i = prev[i]) path.push(nodes[i])
  return splitLandings(start, path.reverse())
}
