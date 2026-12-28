import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/journey.ts'
import { Journal } from '../src/systems.ts'
import { networkClear, networkHeight, networkWalkable, trackAt } from '../src/navigation.ts'

const dt = 1 / 60
const start = (seed) => {
  const journal = new Journal({ getItem: () => null, setItem: () => assert.fail('unfinished trip saved') })
  return new Journey(seed, 'normal', journal, { say() {}, play() {} })
}

// Keep the real approach animation running while the player changes direction.
// Check every step, including the frame when the construction barriers appear.
function until(g, reached, input) {
  const w = g.world
  for (let frame = 0; frame < 60 / dt; frame++) {
    if (reached()) return
    const { x, z } = w.player
    const oldClosure = w.closedEast
    g.update(dt, input)
    const p = w.player
    assert.ok(Math.hypot(p.x - x, p.z - z) <= 3.65 * dt + 1e-8, 'sudden movement')
    assert.ok(networkClear({ x, z }, p, oldClosure))
    assert.ok(networkWalkable(p, w.closedEast))
    assert.equal(p.y, networkHeight(p.x, p.z))
  }
  assert.fail('No progress at ' + g.director.beat?.title)
}

for (const reply of ['correct', 'incorrect', 'timeout']) {
  test('Reisegruppe • ' + reply + ' reply leaves navigation and choices in the player’s hands', () => {
    const g = start('00000093')
    const d = g.director
    const initial = g.sim.delay
    g.interact()
    until(g, () => !!d.group.message)
    const message = d.group.message
    const right = message.answers.indexOf('Gleis 6')
    assert.notEqual(right, -1)
    // Take a manual step to interrupt the original walk. A reply or timeout
    // must not resume that walk, skip a decision, or reissue the same request.
    g.update(dt, { x: 1, z: 0, run: false })
    assert.equal(g.target, null)
    const distance = g.stats.distance
    const stage = d.revision
    if (reply === 'timeout') {
      until(g, () => g.elapsed > message.expires)
      assert.equal(g.phone, null)
    } else {
      d.group.answer(g, reply === 'correct' ? right : 1 - right)
      if (reply === 'correct') assert.match(g.phone.heading, /1 min gespart/)
      else assert.ok(g.phone.text.includes('Gleis 6'))
    }
    assert.equal(d.group.message, null)
    d.group.answer(g, right) // Duplicate and late taps cannot claim a credit.
    const resumeAt = g.elapsed + 6
    until(g, () => g.elapsed >= resumeAt)
    assert.equal(g.target, null)
    assert.equal(g.stats.distance, distance)
    assert.equal(d.revision, stage)
    assert.equal(d.group.message, null)
    assert.equal(g.sim.delay, initial)

    g.interact()
    until(g, () => {
      assert.equal(d.group.message, null)
      return d.beat.title === 'Der Zug ist weg'
    })
    g.interact()
    const credit = Number(reply === 'correct')
    assert.equal(d.group.saved, credit)
    assert.equal(d.log[0].delay, 7 - credit)
    assert.equal(g.sim.delay, initial + 7 - credit)
    // The following transfer has its own optional request. Ignore it.
    g.interact()
    until(g, () => !!d.group.message)
    assert.notEqual(d.group.message.text, message.text)
    until(g, () => d.beat.title === 'Dieser Zug bleibt stehen')
    g.interact()
    assert.equal(d.log[1].delay, 10)
    assert.equal(d.group.saved, credit)
    assert.equal(g.sim.delay, initial + 17 - credit)
  })
}

test('construction waits for a sprinter to clear the east stairs before closing the route', () => {
  const g = start('00000089')
  const { director: d, world: w } = g
  assert.equal(d.plan.escalation, 'works')
  g.interact()
  until(g, () => d.beat.title === 'Der Zug ist weg')
  g.interact()
  g.interact()
  until(g, () => d.beat.title === 'Einfahrt auf Gleis 4')
  until(g, () => d.beat.title === 'Die Treppe wird gesperrt', { x: 1, z: 0, run: true })
  assert.ok(w.player.x > 17 && w.player.x < 31 && w.player.y > 0)
  assert.equal(w.closedEast, 0)
  const hold = g.elapsed + 10
  until(g, () => g.elapsed >= hold)
  assert.equal(w.closedEast, 0)
  g.interact()
  until(g, () => w.closedEast === 4)
  assert.equal(trackAt(w.player), 4)
  assert.equal(d.beat.title, 'Die Osttreppe ist gesperrt')
  g.interact()
  until(g, () => d.close(d.goTo))
  g.interact()
  assert.equal(d.activeTrack, 7)
  g.interact()
  until(g, () => w.player.x < -34 && w.player.y === 6.8)
  until(g, () => d.beat.title === 'Einfahrt auf Gleis 7')
  assert.equal(trackAt(w.player), 7)
  assert.deepEqual(d.visited, [6, 4, 7])
})
