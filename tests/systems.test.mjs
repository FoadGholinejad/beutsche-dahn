import test from 'node:test'
import assert from 'node:assert/strict'
import { Journal, ids, tiers, draw, odds, selectRare, saveKey } from '../src/systems.ts'
import { Journey } from '../src/journey.ts'

const store = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
}
const stats = { seed: 'BD-533', seconds: 24, delay: 58, distance: 11.2, boarded: false, result: 'waiting' }

test('the five denominators and the individual override match the design', () => {
  assert.deepEqual(
    Object.values(tiers).map((t) => t.odds),
    [20, 100, 500, 1000, 10000],
  )
  assert.deepEqual(Object.fromEntries(ids.map((id) => [id, odds(id)])), {
    luggage: 20,
    pigeons: 100,
    perfect: 1000,
    early: 500,
    honest: 1000,
    apocalypse: 10000,
    bus: 500,
    driver: 1000,
    birthday: 1000,
    ghost: 5000,
    compensation: 1000,
    swiss: 10000,
    platforms: 1000,
    retirement: 10000,
  })
})
test('unrelated streams never shift a roll and collisions resolve to one eligible story', () => {
  let collisions = 0
  for (let i = 0; i < 5000; i++) {
    const seed = 'test-' + i
    const independent = ids.filter((id) => draw(seed, 'roll/' + id) < 1 / odds(id))
    const result = selectRare(seed)
    if (independent.length > 1) collisions++
    assert.ok(independent.length ? independent.includes(result) : result === null)
    assert.equal(selectRare(seed, []), null)
    draw(seed, 'extra-passenger')
    assert.equal(selectRare(seed), result)
    assert.equal(selectRare(seed, ['early']), independent.includes('early') ? 'early' : null)
  }
  assert.ok(collisions > 0)
})
test('only observations and outcomes survive restart, including after a corrupted primary write', () => {
  const storage = store()
  const j = new Journal(storage)
  j.discover('bus', stats, 'normal')
  const observed = new Journal(storage)
  assert.equal(observed.profile.discoveries.bus.result, 'waiting')
  assert.equal(observed.profile.journeys, 0)
  assert.equal(observed.profile.discoveries.bus.seed, stats.seed)
  j.finish({ ...stats, result: 'taxi' }, 'bus', 'normal')
  storage.setItem(saveKey, '{broken')
  const recovered = new Journal(storage)
  assert.deepEqual(recovered.profile, j.profile)
  assert.equal(recovered.profile.arrived, 1)
  assert.equal(recovered.profile.discoveries.bus.result, 'taxi')
  assert.equal(recovered.profile.minutes, stats.delay)
  assert.equal(recovered.profile.distance, 11)
  const next = new Journey('demo-0', 'normal', recovered, { say() {}, play() {} })
  assert.equal(next.rare.id, null)
  assert.ok(next.world.network && next.director.atStation)
  assert.equal(next.director.storyCount, 0)
  assert.equal(next.locked, false)
  assert.equal(next.world.cancelled, false)
  assert.equal(next.world.player.age, 0)
})
test('bus arrivals and voluntary diversions preserve earlier discoveries across restarts', () => {
  const storage = store()
  const journal = new Journal(storage)
  journal.discover('bus', stats, 'normal')
  journal.finish({ ...stats, result: 'taxi' }, 'bus', 'normal')
  const first = { ...journal.profile.discoveries.bus }
  journal.finish({ ...stats, seed: '00000093', result: 'bus', boarded: true }, null, 'normal')
  journal.finish({ ...stats, seed: '00000001', result: 'diverted', boarded: true }, null, 'normal')
  const restored = new Journal(storage)
  assert.equal(restored.profile.journeys, 3)
  assert.equal(restored.profile.arrived, 2)
  assert.deepEqual(restored.profile.discoveries, { bus: first })
})
test('malformed profiles and a storage quota failure cannot prevent finishing a journey', () => {
  const storage = store()
  storage.setItem(
    saveKey,
    JSON.stringify({ journeys: -22, discoveries: { ghost: { seed: '<bad>' }, spoiler: { seed: 'x' } } }),
  )
  storage.setItem = () => {
    throw Error('quota')
  }
  const j = new Journal(storage)
  assert.equal(j.profile.journeys, 0)
  assert.deepEqual(j.profile.discoveries, {})
  j.discover('bus', stats, 'normal')
  j.finish({ ...stats, result: 'taxi' }, 'bus', 'normal')
  assert.equal(j.persistent, false)
  assert.equal(j.profile.arrived, 1)
  assert.equal(j.profile.discoveries.bus.result, 'taxi')
})
test('new journeys ignore a forced id in normal play and commit only once', () => {
  const j = new Journal(store())
  const g = new Journey('demo-0', 'normal', j, { say() {}, play() {} }, 'perfect')
  assert.equal(g.rare.id, null)
  g.finish('missed')
  g.finish('arrived')
  assert.equal(j.profile.journeys, 1)
  assert.equal(j.profile.arrived, 0)
})
test('the first legal instant to board still includes the driver greeting', () => {
  const lines = []
  const g = new Journey('BD-3390', 'normal', new Journal(store()), { say: (s) => lines.push(s), play() {} })
  g.go(0, 0.83)
  for (let i = 0; i < 1500 && !g.open; i++) g.update(1 / 60)
  assert.ok(g.open)
  g.interact()
  assert.equal(g.phase, 'board')
  assert.match(lines[0], /willkommen/)
})
test('a late sprint extends the boarding window and a missed departure keeps the doors closed', () => {
  const run = () => new Journey('BD-3255', 'normal', new Journal(store()), { say() {}, play() {} })
  const missed = run()
  for (let i = 0; i < 680; i++) {
    missed.update(1 / 60)
    if (missed.elapsed >= 2) assert.equal(missed.world.door, 0)
  }
  assert.equal(missed.phase, 'exit')
  const g = run()
  for (let i = 0; i < 8 * 60; i++) g.update(1 / 60)
  g.go(0, 0.83)
  for (let i = 0; i < 4 * 60; i++) g.update(1 / 60)
  assert.equal(g.open, true)
  assert.ok(g.dwell - g.phaseTime > 10)
})
