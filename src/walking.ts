type Point = { x: number; z: number }
export type Bounds = [left: number, right: number, back: number, front: number]

// Platform furniture footprints include clearance for a passenger's shoulders.
const platform: Bounds = [-16.8, 16.8, 0.45, 6.72]
export const obstacles: Bounds[] = [
  [-16.02, -10.59, 4.24, 6.2], // planter and west bench
  [-9.99, -8.09, 4.2, 5.92], // ticket machine
  [-7.8, -3.3, 4.31, 5.79], // bench and bin
  [6.25, 9.75, 2.65, 5.69], // lift shaft
  [11.29, 17.05, 4.18, 6.1], // east bench and planter
  [-7.14, -6.29, 2.03, 2.86], // departure board supports
  [-2.77, -1.89, 0.5, 1.37],
  [8.35, 9.28, 0, 0.76], // platform sign
]
const inside = ({ x, z }: Point, [l, r, b, f]: Bounds) => x > l && x < r && z > b && z < f
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export function walkable(p: Point) {
  const [l, r, b, f] = platform
  return p.x >= l && p.x <= r && p.z >= b && p.z <= f && !obstacles.some((box) => inside(p, box))
}

// Segment/box intersection: both axes must occupy the open box at the same time.
// Following an edge is allowed, so a corner can also serve as a waypoint.
export function clearPath(a: Point, b: Point) {
  return clearFurniture(a, b, obstacles)
}

export function clearFurniture(a: Point, b: Point, furniture: Bounds[]) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  return !furniture.some(([l, r, back, front]) => {
    if (
      Math.max(a.x, b.x) <= l ||
      Math.min(a.x, b.x) >= r ||
      Math.max(a.z, b.z) <= back ||
      Math.min(a.z, b.z) >= front
    )
      return false
    if (!dx || !dz) return true
    const x0 = (l - a.x) / dx,
      x1 = (r - a.x) / dx,
      z0 = (back - a.z) / dz,
      z1 = (front - a.z) / dz
    return Math.max(Math.min(x0, x1), Math.min(z0, z1), 0) < Math.min(Math.max(x0, x1), Math.max(z0, z1), 1)
  })
}

function destination(x: number, z: number) {
  const [left, right, back, front] = platform
  x = Math.max(left, Math.min(right, x))
  z = Math.max(back, Math.min(front, z))
  const point = { x, z }
  const box = obstacles.find((b) => inside(point, b))
  if (!box) return point
  const [l, r, b, f] = box
  return [
    { x: l, z },
    { x: r, z },
    { x, z: b },
    { x, z: f },
  ]
    .filter(walkable)
    .sort((a, b) => distance(a, point) - distance(b, point))[0]
}

const corners = obstacles
  .flatMap(([l, r, b, f]) => [
    { x: l, z: b },
    { x: l, z: f },
    { x: r, z: b },
    { x: r, z: f },
  ])
  .filter(walkable)

/** Find the shortest route around visible corners once per click. */
export function walkRoute(start: Point, x: number, z: number): Point[] {
  const end = destination(x, z)
  if (clearPath(start, end)) return [end]
  const nodes = [start, ...corners, end]
  const cost = nodes.map(() => Infinity),
    previous: number[] = []
  const visited = new Set<number>()
  cost[0] = 0
  while (true) {
    let best = -1
    for (let i = 0; i < nodes.length; i++) {
      if (!visited.has(i) && cost[i] < (cost[best] ?? Infinity)) best = i
    }
    if (best < 0) return []
    if (best === nodes.length - 1) {
      const route = []
      for (let i = best; i > 0; i = previous[i]) route.push(nodes[i])
      return route.reverse()
    }
    visited.add(best)
    for (let i = 1; i < nodes.length; i++) {
      const d = cost[best] + distance(nodes[best], nodes[i])
      if (d < cost[i] && clearPath(nodes[best], nodes[i])) {
        cost[i] = d
        previous[i] = best
      }
    }
  }
}
