import test from 'node:test'
import assert from 'node:assert/strict'
import { clearPath, walkable, walkRoute } from '../src/walking.ts'
import { Journey } from '../src/journey.ts'
import { Journal } from '../src/systems.ts'

const targets = [
  { x: -5, z: 5.86 },
  { x: 8, z: 6.25 },
  { x: -12, z: 0.83 },
  { x: 0, z: 0.83 },
  { x: 0, z: 0.77 },
]
function journey() {
  // The punctual train uses the original single platform and both doors.
  const game = new Journey('BD-3390', 'normal', new Journal(), { say() {}, play() {} })
  assert.equal(game.rare.id, 'perfect')
  assert.equal(game.world.network, false)
  return game
}

test('all interactions are reachable from across the platform without clipping furniture', () => {
  for (let x = -16.8; x < 16.8; x += 1.2)
    for (let z = 0.45; z < 6.72; z += 0.75) {
      if (!walkable({ x, z })) continue
      for (const goal of targets) {
        let prev = { x, z }
        const route = walkRoute(prev, goal.x, goal.z)
        assert.deepEqual(route.at(-1), goal)
        for (const point of route) {
          assert.ok(walkable(point) && clearPath(prev, point))
          prev = point
        }
      }
    }
})

test('a click beyond the platform or inside furniture selects a reachable point', () => {
  for (const [x, z] of [
    [-5, 5],
    [8, 4],
    [-6.72, 2.53],
    [9, 0.5],
    [-42, 100],
    [64, -1],
  ]) {
    const game = journey()
    game.go(x, z)
    const goal = game.target
    assert.ok(walkable(goal))
    for (let i = 0; i < 600 && game.target; i++) game.update(1 / 60)
    assert.equal(game.target, null)
    assert.equal(game.world.player.x, goal.x)
    assert.equal(game.world.player.z, goal.z)
  }
})

test('interacting behind the bench walks around before sitting; keyboard input cancels a walk', () => {
  const game = journey(),
    p = game.world.player
  Object.assign(p, { x: -5, z: 4.15 })
  assert.equal(game.nearby, 'sit')
  game.interact()
  assert.equal(p.seated, false)
  let approach
  for (let i = 0; i < 180 && !p.seated; i++) {
    assert.ok(walkable(p))
    approach = p.z
    game.update(1 / 60)
  }
  assert.ok(p.seated && approach > 5.79)
  game.seek('lift')
  assert.ok(!p.seated && game.target)
  game.update(1 / 60, { x: 0, z: 1, run: true })
  assert.equal(game.target, null)
  for (let i = 0; i < 100; i++) game.update(1 / 60, { x: 0, z: -1, run: true })
  assert.ok(walkable(p) && p.z >= 5.79)
})

test('walking from either end of the platform boards the nearest open door', () => {
  for (const [x, door] of [
    [-16.6, -12],
    [16.4, 0],
  ]) {
    const game = journey(),
      p = game.world.player
    Object.assign(p, { x, z: 6.54 })
    while (!game.open && game.elapsed < 20) game.update(1 / 30)
    game.seek('board')
    for (let i = 0; i < 300 && game.phase === 'ready'; i++) {
      assert.ok(walkable(p))
      game.update(1 / 30)
    }
    assert.equal(game.phase, 'board')
    assert.equal(p.x, door)
  }
})
