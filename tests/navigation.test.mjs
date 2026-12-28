import test from 'node:test'
import assert from 'node:assert/strict'
import {
  networkRoute,
  networkHeight,
  networkWalkable,
  networkClear,
  trackAt,
  trackZ,
} from '../src/navigation.ts'

const stops = [
  { x: 37, z: 11 },
  { x: 41, z: -42 },
  { x: 42, z: -12 },
  { x: 37, z: 16 },
  { x: -36, z: -18 },
]
for (const track of [4, 6, 7]) {
  const base = trackZ(track)
  for (const [x, z] of [
    [8, 2],
    [0, 0.83],
    [-12, 0.83],
    [3, 2.5],
    [-7, 3.45],
    [-15, 2],
    [15, 3.1],
  ])
    stops.push({ x, z: z + base })
}
function walk(a, b, closed = 0) {
  const route = networkRoute(a, b.x, b.z, closed)
  assert.deepEqual(route.at(-1), b)
  let distance = 0
  for (const p of route) {
    const info = JSON.stringify({ a, b, p, closed })
    assert.ok(networkClear(a, p, closed), info)
    const length = Math.hypot(p.x - a.x, p.z - a.z)
    distance += length
    const y0 = networkHeight(a.x, a.z),
      y1 = networkHeight(p.x, p.z)
    for (let i = 0; i < Math.ceil(length / 1.5); i++) {
      const f = (i * 1.5) / length
      const x = a.x + (p.x - a.x) * f,
        z = a.z + (p.z - a.z) * f
      assert.ok(networkWalkable({ x, z }, closed), info)
      assert.ok(Math.abs(networkHeight(x, z) - (y0 + (y1 - y0) * f)) < 0.00001, info)
    }
    a = p
  }
  return { route, distance }
}
test('all objective locations and train doors have a continuous path in each closure state', () => {
  for (const closed of [0, 4, 6, 7]) for (const a of stops) for (const b of stops) walk(a, b, closed)
})
test('tracks, voids between stairs and furniture reject keyboard shortcuts and long click cuts', () => {
  for (const p of [
    { x: 2, z: -1.85 },
    { x: 6, z: -13 },
    { x: 27, z: -18 },
    { x: -27, z: -11 },
    { x: 8, z: 5 },
    { x: 0, z: -55 },
  ])
    assert.equal(networkWalkable(p), false)
  for (const x of [-30, -5, 0, 10, 22]) {
    assert.equal(networkClear({ x, z: 3 }, { x, z: -61 }), false)
  }
  assert.equal(networkClear({ x: 34, z: 0 }, { x: 34, z: -64 }), true)
  assert.equal(trackAt({ x: 34, z: -64 }), null)
})
test('route from Gleis 4 to 7 uses two stair flights, and the western ramp if the first is shut', () => {
  const a = { x: 2, z: 3.2 },
    b = { x: 2, z: -60.8 }
  assert.equal(trackAt(a), 4)
  assert.equal(trackAt(b), 7)
  const east = walk(a, b),
    west = walk(a, b, 4)
  assert.ok(east.distance > 110 && west.distance > 110)
  assert.equal(east.route.filter((q) => q.x === 31).length, 2)
  assert.equal(west.route.filter((q) => q.x === -34).length, 2)
  assert.equal(networkHeight(24, 3), 3.4)
  assert.equal(networkHeight(-25.5, 3), 3.4)
})
test('off-path taps snap to reachable ground instead of skipping a platform', () => {
  for (const [x, z] of [
    [100, 70],
    [-99, -99],
    [25, -40],
    [0, -1.85],
    [8, 5],
    [0, -32],
    [8, -60],
    [-13, 5.5],
  ]) {
    const a = stops[0],
      route = networkRoute(a, x, z)
    assert.ok(route.length)
    assert.ok(networkWalkable(route.at(-1)))
    walk(a, route.at(-1))
  }
})
