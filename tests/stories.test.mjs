import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/journey.ts'
import { Journal, ids, secrets } from '../src/systems.ts'
import { networkClear, networkHeight, trackAt } from '../src/navigation.ts'

// Real journey seeds exercise the normal trigger paths without the automatic
// movement and boarding that the preview modes provide.
const seeds = {
  luggage: 0,
  pigeons: 47,
  honest: 266,
  apocalypse: 357,
  early: 442,
  bus: 533,
  birthday: 554,
  platforms: 862,
  compensation: 2726,
  driver: 3255,
  perfect: 3390,
  swiss: 12905,
  ghost: 14237,
  retirement: 17603,
}

function run(id, mode = 'normal', dt = 1 / 40) {
  const lines = [],
    effects = [],
    writes = []
  const journal = new Journal({ getItem: () => null, setItem: (...args) => writes.push(args) })
  const audio = {
    say: (text, voice) => lines.push({ text, voice, time: g.elapsed }),
    play: (name) => effects.push(name),
  }
  const seed = mode === 'test' || !id ? 'demo-0' : 'BD-' + seeds[id]
  const g = new Journey(seed, mode, journal, audio, mode === 'normal' ? undefined : id)
  assert.equal(g.rare.id, id)
  const until = (condition, seconds = 80) => {
    const end = g.elapsed + seconds
    while (!condition() && g.elapsed < end && g.phase !== 'done') g.update(dt)
    assert.ok(condition(), `${id} timed out in ${g.phase} at t=${g.elapsed.toFixed(2)}`)
  }
  const at = (time) => until(() => g.elapsed >= time)
  const phase = (name) => until(() => g.phase === name, id === 'platforms' ? 240 : 80)
  return { g, w: g.world, lines, effects, writes, until, at, phase }
}

test('all stories finish in developer previews and replays without save writes or ordinary interruptions', () => {
  const ordinary = run(null)
  ordinary.at(1.6)
  assert.equal(ordinary.lines.length, 1)
  for (const id of ids) {
    for (const [mode, dt] of [
      ['test', 0.083],
      ['replay', 1 / 60],
    ]) {
      const { g, lines, writes, phase } = run(id, mode, dt)
      phase('done')
      assert.equal(g.found, id)
      assert.equal(g.stats.result, id === 'bus' ? 'taxi' : id === 'platforms' ? 'cancelled' : 'arrived')
      assert.ok(
        lines.every((line) => line.text !== ordinary.lines[0].text),
        id,
      )
      assert.deepEqual(writes, [])
      assert.deepEqual(g.journal.profile.discoveries, {})
      assert.equal(g.journal.profile.journeys, 0)
    }
  }
})

test('a flawless journey becomes suspicious and unlocks only upon punctual arrival', () => {
  const { g, w, lines, phase, until } = run('perfect')
  assert.deepEqual(g.sim.services, { wifi: true, toilets: true, seats: true, quiet: true, connections: true })
  assert.equal(w.crowd, 'sparse')
  phase('ready')
  assert.equal(w.delay, 0)
  assert.equal(w.clock, w.departure)
  until(() => lines.length === 1)
  assert.equal(lines[0].voice, 'driver')
  assert.equal(w.reaction, 'suspicious')
  g.seek('board')
  phase('ride')
  until(() => lines.length === 2)
  assert.equal(lines[1].text, 'Das ist doch nicht normal.')
  assert.equal(lines[1].voice, 'passenger')
  until(() => w.reaction === 'watch')
  g.checkConnections()
  assert.match(g.phone.text, /Umstieg gesichert/)
  const expected = g.connection
  phase('alight')
  assert.equal(w.connection, expected)
  assert.equal(g.found, null)
  phase('done')
  assert.equal(g.sim.minute, g.sim.arrival)
  assert.equal(g.stats.result, 'arrived')
  assert.equal(g.found, 'perfect')
  assert.equal(g.journal.profile.discoveries.perfect.delay, 0)
  assert.equal(secrets.perfect.achievement, 'Das achte Weltwunder')
})

test('five minutes early becomes officially late before departure', () => {
  const { g, w, lines, phase, until } = run('early')
  phase('ready')
  assert.equal(g.sim.minute, g.sim.scheduled - 5)
  assert.equal(w.delay, -5)
  until(() => w.delay === 0)
  assert.match(lines[0].text, /leider zu früh/)
  assert.equal(g.open, false)
  until(() => g.open)
  assert.equal(g.found, 'early')
  assert.ok(w.delay > 0)
  g.seek('board')
  phase('depart')
  assert.ok(g.sim.minute > g.sim.scheduled)
})

test('the confession includes a silent beat, still passengers and a second line', () => {
  const { g, w, lines, effects, at } = run('honest')
  at(3)
  assert.equal(g.shot, 'speaker')
  assert.equal(w.reaction, 'stare')
  assert.deepEqual(effects, ['ding'])
  assert.match(lines[0].text, /ganz ehrlich/)
  at(9)
  assert.equal(g.caption, null)
  assert.equal(lines.length, 1)
  at(14)
  assert.equal(lines[1].text, 'Wir bitten trotzdem um Verständnis.')
  assert.equal(w.reaction, 'idle')
  assert.equal(g.canWalk, true)
  assert.equal(g.found, 'honest')
})

test('the board, employee and ambience recover after exactly ten punctual seconds', () => {
  const { g, w, lines, effects, at, until } = run('apocalypse')
  const original = w.delay
  until(() => w.punctual)
  const start = g.elapsed
  assert.equal(g.silent, true)
  assert.equal(w.delay, 0)
  assert.equal(w.reaction, 'disbelief')
  at(5.5)
  assert.equal(w.employee, 'coffee')
  assert.deepEqual(effects, ['coffee'])
  assert.match(lines[0].text, /Achtung, Achtung/)
  at(7)
  assert.ok(w.flicker)
  until(() => !w.punctual)
  assert.ok(Math.abs(g.elapsed - start - 10) < 0.03)
  assert.equal(g.silent, false)
  assert.equal(w.employee, 'idle')
  assert.equal(w.delay, original)
  assert.equal(g.found, 'apocalypse')
})

test('the first person waiting at the curb can board the taxi without losing the discovery', () => {
  const { g, w, lines, effects, at, until, phase } = run('bus', 'normal', 1 / 60)
  const initialDelay = w.delay
  g.go(0, 0.8)
  at(2)
  assert.equal(w.cancelled, true)
  at(9)
  assert.equal(w.vehicle, 'bus')
  assert.equal(w.crowd, 'forty')
  assert.match(lines[1].text, /fällt auch der Ersatzbus aus/)
  at(14)
  assert.match(lines[2].text, /Ersatzbus für den Ersatzbus/)
  until(() => g.nearby === 'taxi')
  g.interact()
  phase('done')
  assert.equal(g.stats.result, 'taxi')
  assert.equal(g.found, 'bus')
  assert.ok(effects.includes('horn'))
  assert.ok(g.stats.delay > initialDelay)
})

test('a driver notices a runner, reopens the doors and earns applause once the runner boards', () => {
  const { g, w, lines, effects, at, until, phase } = run('driver')
  at(1.85)
  assert.equal(w.door, 0)
  assert.equal(g.open, false)
  g.go(0, 0.84)
  until(() => g.open)
  assert.equal(lines[0].text, 'Kein Stress, ich hab Sie gesehen.')
  assert.equal(lines[0].voice, 'driver')
  assert.equal(g.found, null)
  g.seek('board')
  phase('depart')
  assert.equal(w.reaction, 'applause')
  assert.equal(effects.filter((fx) => fx === 'applause').length, 1)
  assert.equal(g.found, 'driver')
})

test('a birthday greeting waits for the cake to arrive', () => {
  const { g, w, lines, effects, until } = run('birthday')
  assert.ok(w.delay < 60)
  until(() => w.employee === 'cake')
  const start = g.elapsed
  assert.equal(lines.length, 0)
  assert.equal(w.reaction, 'watch')
  until(() => effects.includes('party'))
  assert.ok(g.elapsed - start >= 3)
  assert.equal(w.reaction, 'cheer')
  until(() => lines.length > 0)
  assert.equal(g.sim.minute - g.sim.scheduled, 365 * 24 * 60)
  assert.equal(lines[0].text, 'Alles Gute zum ersten Jahr Ihrer Verspätung.')
  until(() => g.found === 'birthday')
  assert.equal(g.canWalk, true)
  assert.equal(w.delay, 365 * 24 * 60)
})

test('at 03:33 a silent ghost train can be boarded for a direct, punctual ride', () => {
  const { g, w, lines, until, phase } = run('ghost')
  phase('ready')
  assert.equal(w.clock, '03:33')
  assert.equal(w.ghost, true)
  assert.equal(w.employee, 'off')
  assert.equal(w.crowd, 'empty')
  assert.equal(w.reaction, 'frozen')
  until(() => g.open)
  g.seek('board')
  phase('alight')
  assert.equal(w.station, w.destination)
  const fog = g.fog
  phase('done')
  assert.equal(g.stats.delay, 0)
  assert.equal(g.found, 'ghost')
  assert.ok(g.fog > fog)
  assert.deepEqual(lines, [])
})

test('the fee is disclosed alongside the three-cent compensation', () => {
  const { g, w, effects, at } = run('compensation')
  at(8)
  assert.ok(w.delay > 120)
  assert.equal(g.phone, null)
  at(9)
  assert.match(g.phone.text, /0,03 €[\s\S]+1,50 €/)
  assert.deepEqual(effects, ['phone'])
  assert.equal(w.reaction, 'disbelief')
  at(14)
  assert.equal(g.found, 'compensation')
})

test('the elevator leads to Switzerland once, then restores Dortmund and its original delay', () => {
  const { g, w, until, phase } = run('swiss')
  const delay = w.delay
  g.seek('lift')
  until(() => w.swiss && g.phone !== null)
  assert.equal(w.station, 'Zürich HB')
  assert.equal(w.punctual, true)
  assert.equal(w.employee, 'help')
  assert.equal(g.phone.text, 'Willkommen in der Schweiz.')
  until(() => g.found === 'swiss')
  assert.equal(w.station, 'Dortmund Hbf')
  assert.equal(w.swiss, false)
  assert.equal(w.player.seated, true)
  assert.equal(w.delay, delay)
  phase('ready')
  g.seek('lift')
  until(() => g.inLift >= 0)
  until(() => g.inLift < 0, 5)
  assert.equal(w.swiss, false)
})

test('four platform changes advance only after walking to each platform, then end in a personal cancellation', () => {
  const dt = 1 / 40
  const { g, w, lines, effects, until, at, phase } = run('platforms', 'normal', dt)
  const p = w.player
  assert.ok(w.network)
  assert.equal(trackAt(p), 4)
  until(() => lines.length === 1)
  for (const [i, platform] of [7, 4, 7, 4].entries()) {
    const previous = trackAt(p)
    assert.notEqual(previous, platform)
    assert.equal(w.platform, platform)
    assert.equal(w.crowdGoal, platform)
    assert.equal(w.lines[previous].status, 'Verlegt')
    assert.equal(w.lines[platform].status, 'Gleiswechsel')
    assert.equal(g.phone.heading, 'Gleisänderung')
    assert.ok(g.phone.text.endsWith('Gleis ' + platform))
    assert.equal(lines[i].voice, 'pa')
    assert.match(lines[i].text, platform === 7 ? /Gleis sieben/ : /Gleis vier/)

    // Outlast the old timed sequence without moving. A new message may
    // arrive only after actually crossing the station.
    const before = g.stats.distance
    at(g.elapsed + 45)
    assert.equal(g.phone, null)
    assert.equal(g.stats.distance, before)
    assert.equal(w.platform, platform)
    assert.equal(lines.length, i + 1)
    assert.equal(g.rare.started, false)
    assert.equal(g.found, null)

    g.interact()
    assert.equal(trackAt(g.target), platform)
    let crossedDeck = false
    const deadline = g.elapsed + 75
    while (lines.length === i + 1 && g.elapsed < deadline) {
      const { x, z } = p
      g.update(dt)
      assert.ok(Math.hypot(p.x - x, p.z - z) <= 3.65 * dt + 1e-8)
      assert.ok(networkClear({ x, z }, p))
      assert.equal(p.y, networkHeight(p.x, p.z))
      if (p.y === 6.8) crossedDeck = true
    }
    assert.ok(crossedDeck && g.stats.distance - before > 100)
    assert.equal(trackAt(p), platform)
    assert.equal(lines.length, i + 2)
  }
  assert.equal(g.locked, true)
  assert.match(lines[4].text, /Wir kommen zu Ihnen/)
  until(() => w.employee === 'cancel')
  assert.equal(g.found, null)
  phase('done')
  assert.equal(effects.filter((fx) => fx === 'phone').length, 4)
  assert.equal(lines[5].voice, 'staff')
  assert.equal(w.cancelled, true)
  assert.equal(w.lines[4].status, 'Fällt aus')
  assert.equal(g.stats.result, 'cancelled')
  assert.equal(g.found, 'platforms')
  assert.equal(g.journal.profile.discoveries.platforms.result, 'cancelled')
  assert.equal(g.journal.profile.arrived, 0)
})

test('retirement changes the seasons and ages the crowd before adding five minutes', () => {
  const { g, w, lines, until } = run('retirement')
  const delay = w.delay
  g.seek('sit')
  until(() => g.rare.started)
  assert.ok(w.player.seated)
  const seasons = new Set()
  until(() => {
    seasons.add(w.season)
    return g.phone !== null
  })
  assert.equal(seasons.size, 4)
  assert.equal(w.renovation, 1)
  assert.equal(w.age, 1)
  assert.equal(w.player.age, 1)
  assert.match(g.phone.text, /Altersrente/)
  until(() => g.found === 'retirement')
  assert.equal(lines[0].text, 'Ihr Zug verspätet sich um weitere fünf Minuten.')
  assert.equal(w.delay, delay + 5)
  assert.equal(g.locked, false)
})

test('waiting passively never triggers a run, elevator, retirement or successful boarding', () => {
  for (const id of ['driver', 'swiss', 'retirement', 'perfect', 'ghost']) {
    const { g, phase } = run(id)
    phase('done')
    assert.equal(g.stats.result, 'missed', id)
    assert.equal(g.found, null, id)
    assert.deepEqual(g.journal.profile.discoveries, {})
  }
})

test('the less rare platform encounters affect the timetable once', () => {
  for (const id of ['luggage', 'pigeons']) {
    const { g, w, at } = run(id)
    const delay = w.delay
    at(5)
    assert.equal(w.extra, id)
    assert.equal(g.shot, id === 'luggage' ? 'bag' : 'birds')
    assert.equal(w.reaction, 'suspicious')
    at(10)
    assert.equal(g.found, id)
    assert.equal(w.delay, delay + (id === 'luggage' ? 3 : -2))
  }
})
