import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/journey.ts'
import { Journal, blankProfile, selectRare } from '../src/systems.ts'
import { stationStories, rideIds } from '../src/scenarios.ts'
import { networkClear, networkHeight, networkWalkable, trackAt } from '../src/navigation.ts'

const incidents = [...Object.keys(stationStories), ...rideIds]
const example = '00000093'
const fullBus = 'Der erste Bus ist voll'
const dt = 1 / 15

// Navigate using the same two steps as a goal button: walk there, then
// confirm. Never set coordinates, clocks, event flags or phases in the test.
function play(seed, { force, choices = {}, rideChoices = {}, observe } = {}) {
  const writes = [],
    speech = [],
    decisions = [],
    boarded = [],
    interactive = new Set()
  const journal = new Journal({ getItem: () => null, setItem: (...args) => writes.push(args) })
  const audio = { say: (line) => speech.push(line), play() {} }
  const mode = force ? 'practice' : 'normal'
  const g = new Journey(seed, mode, journal, audio, undefined, force)
  const d = g.director,
    w = g.world,
    p = w.player
  assert.equal(g.rare.id, null, seed)
  const initialDelay = g.sim.delay
  let distance = 0
  for (let frame = 0; frame < 600 / dt && g.phase !== 'done'; frame++) {
    observe?.(g)
    if (d.atStation && d.beat?.goals.length && !g.target) {
      const { title, goals } = d.beat
      // Take the rail connection from the packed bus by default so that the
      // remaining objectives (including forced carriage incidents) play out.
      const index = choices[title] ?? (title === fullBus ? 1 : 0)
      const goal = goals[index]
      assert.ok(goal, seed + ' missing choice ' + index + ' at ' + title)
      const close = d.close(goal)
      if (close && !goal.automatic) {
        interactive.add(d.current)
        decisions.push(goal.label)
      }
      d.choose(index)
      if (!close) assert.ok(g.target, seed + ' has no path to ' + goal.label)
      if (g.phase === 'board') boarded.push([trackAt(p), Math.round(p.x)])
    }
    const ride = d.ride,
      action = ride?.nextAction()
    if (action) {
      const before = ride.actions
      ride.act(ride.id === force ? (rideChoices[ride.state.step] ?? action) : action)
      assert.equal(ride.actions, before + 1, seed + ' ' + ride.id)
      interactive.add(ride.id)
    }

    const walking = d.atStation && !g.locked
    const { x, y, z } = p
    const clockBefore = g.sim.minute
    const closure = w.closedEast
    g.update(dt)
    assert.ok(g.sim.minute >= clockBefore, seed + ' clock moved backwards in ' + g.phase)
    if (walking && d.atStation && !g.locked && (x !== p.x || z !== p.z)) {
      const stride = Math.hypot(x - p.x, z - p.z)
      assert.ok(stride <= 3.65 * dt + 1e-8, seed + ' jumped between objectives')
      assert.ok(networkWalkable(p, closure) && networkClear({ x, z }, p, closure), seed + ' left the path')
      assert.equal(p.y, networkHeight(p.x, p.z))
      distance += Math.hypot(stride, y - p.y)
    }
  }
  assert.equal(g.phase, 'done', JSON.stringify({ seed, force, current: d.current, beat: d.beat?.title, p }))
  const ids = d.log.map((entry) => entry.id)
  assert.ok(interactive.size <= 5, seed + ' too many incidents')
  assert.ok(interactive.size >= 2, seed + ' insufficient player decisions')
  assert.deepEqual(ids, [...interactive], seed + ' repeated or passive event')
  assert.deepEqual([...d.cooldowns], ids)
  let delay = initialDelay
  for (const [i, entry] of d.log.entries()) {
    assert.ok(entry.summary.trim() && entry.at > (d.log[i - 1]?.at ?? 0) && entry.at <= g.elapsed)
    delay = Math.max(0, delay + entry.delay)
  }
  assert.ok(d.payoff && d.outcome)
  assert.equal(g.stats.delay, delay)
  assert.ok(Math.abs(g.stats.distance - distance) < 1e-6, seed + ' walking distance')
  assert.ok(g.stats.boarded)
  if (force) {
    assert.deepEqual(writes, [])
    assert.deepEqual(journal.profile, blankProfile())
    assert.ok(ids.includes(force), force)
  } else {
    assert.ok(writes.length > 0)
    assert.deepEqual(journal.profile, {
      journeys: 1,
      arrived: g.stats.result === 'diverted' ? 0 : 1,
      distance: Math.round(distance),
      minutes: delay,
      discoveries: {},
    })
  }
  return { g, d, ids, distance, speech, decisions, boarded }
}

test('128 complete ordinary journeys require player action for every incident', (t) => {
  const orders = new Set(),
    stories = new Set(),
    seen = new Set(),
    seconds = []
  for (let i = 1; seconds.length < 128; i++) {
    const seed = i.toString(16).toUpperCase().padStart(8, '0')
    if (selectRare(seed)) continue
    const { d, g, ids, distance } = play(seed)
    const { setup, escalation, boarding, ride, detour, route } = d.plan
    assert.deepEqual(ids, [setup, escalation, boarding, ...ride, ...(detour ? ['detour'] : [])], seed)
    assert.deepEqual(
      d.visited,
      [...route, ...(detour ? [4, 6] : [])].filter((v, i, a) => !i || a[i - 1] !== v),
      seed,
    )
    assert.equal(g.stats.result, 'arrived')
    assert.equal(g.world.station, 'Köln Hbf')
    assert.ok(distance > 180, seed)
    ids.forEach((id) => seen.add(id))
    orders.add(route.join())
    stories.add([route, ...ids].join())
    seconds.push(g.elapsed)
  }
  assert.equal(orders.size, 6)
  assert.ok(stories.size >= 100)
  assert.deepEqual(seen, new Set(incidents))
  seconds.sort((a, b) => a - b)
  t.diagnostic(
    `${stories.size} distinct stories, min/median/max seconds with immediate decisions: ${[seconds[0], seconds[64], seconds.at(-1)].map(Math.round).join('/')}`,
  )
})

test('00000093 physically follows Gleis 6 → 4 (sick driver) → 7 with visible departure and arrival', () => {
  const objectives = [],
    stops = [],
    leaving = [],
    arriving = []
  let crossedDeck = false
  const { g, d, speech, ids, boarded } = play(example, {
    observe(g) {
      const { player: p, lines } = g.world
      const title = g.director.beat?.title
      if (!g.director.atStation) return
      if (title !== objectives.at(-1)) objectives.push(title)
      if (p.y === 6.8) crossedDeck = true
      const track = trackAt(p)
      if (track && stops.at(-1)?.track !== track) {
        assert.ok(crossedDeck)
        stops.push({ track, distance: g.stats.distance })
        crossedDeck = false
      }
      if (lines[6].visible && lines[6].status === 'Abfahrt') {
        assert.equal(track, 6)
        leaving.push({ ...lines[6] })
      }
      if (lines[4].visible && lines[4].status === 'Einfahrt') {
        assert.equal(track, 4)
        arriving.push(lines[4].x)
      }
      if (title === 'Dieser Zug bleibt stehen') {
        assert.equal(lines[4].status, 'Fahrer fehlt')
        assert.equal(lines[4].door, 0)
        assert.equal(lines[4].x, 0)
        assert.equal(lines[6].visible, false)
        assert.equal(lines[6].status, 'Abgefahren')
        assert.equal(g.director.beat.goals.length, 3)
      }
    },
  })
  assert.deepEqual(
    stops.map((s) => s.track),
    [6, 4, 7],
  )
  assert.ok(stops[0].distance > 50)
  assert.ok(stops[1].distance - stops[0].distance > 70)
  assert.ok(stops[2].distance - stops[1].distance > 95)
  assert.deepEqual(objectives.slice(0, 8), [
    'Erreiche deinen RE 1',
    'Der Zug fährt ab …',
    'Der Zug ist weg',
    'Ersatzverbindung auf Gleis 4',
    'Einfahrt auf Gleis 4',
    'Kein Lokführer · Türen verriegelt',
    'Dieser Zug bleibt stehen',
    'Erreiche ICE 612 auf Gleis 7',
  ])
  assert.ok(leaving.some((l) => l.door > 0 && l.door < 1))
  assert.ok(leaving.some((l) => l.x > 30 && l.door === 0))
  assert.ok(leaving.every((l, i) => !i || l.x >= leaving[i - 1].x))
  assert.ok(arriving[0] < -30 && arriving.at(-1) > -0.1)
  assert.ok(arriving.every((x, i) => !i || x > arriving[i - 1]))
  assert.ok(speech.includes('Aufgrund einer Verspätung fährt dieser Zug heute früher ab.'))
  assert.ok(speech.includes('Unser Lokführer hat sich leider krankgemeldet.'))
  assert.deepEqual(ids, ['earlyExit', 'sick', 'upgrade', 'ticket', 'signal'])
  assert.deepEqual(boarded, [[7, 0]])
  assert.equal(g.stats.result, 'arrived')
})

const sick = 'Dieser Zug bleibt stehen',
  staff = 'Das Personal kann umbuchen'
const upgrade = 'Dein Nahverkehrsticket im ICE'
for (const [description, choices, expected, track = 7, door = 0] of [
  ['waiver before changing trains', { 'Der Zug ist weg': 1 }, 'Freigabe ohne Aufpreis'],
  ['photograph the board', {}, 'Beweisfoto statt Aufpreis'],
  ['get delay confirmation', { 'Besorge einen Nachweis': 1 }, 'Verspätung bestätigt'],
  ['pay the supplement', { [upgrade]: 1 }, 'ICE-Aufpreis von 19,90 €'],
  [
    'exchange the ticket for free',
    { [upgrade]: 1, 'Der Automat hat ein Angebot': 1 },
    'Kostenlose Umschreibung',
  ],
  [
    'accept a staff waiver and board at the back',
    { [sick]: 1, 'Jetzt einsteigen': 1 },
    'Schriftliche Freigabe vom Personal',
    7,
    -12,
  ],
  [
    'find a replacement driver on track 4',
    { [sick]: 1, [staff]: 1 },
    'Ablösung aus der Modellbahnabteilung',
    4,
  ],
  ['leave the crowded bus queue and take the train', { [sick]: 2 }, 'Lieber Zug als Handgepäck'],
]) {
  test('00000093 • ' + description, () => {
    const { d, g, boarded } = play(example, { choices })
    assert.deepEqual(d.visited, track === 4 ? [6, 4] : [6, 4, 7])
    assert.ok(d.log.some((entry) => entry.summary === expected))
    assert.deepEqual(boarded, [[track, door]])
    assert.equal(g.stats.result, 'arrived')
  })
}

test('00000093 • a full bus leaves, a replacement arrives and takes the player to Köln', () => {
  const bus = []
  const { d, g, ids, decisions, boarded } = play(example, {
    choices: { [sick]: 2, [fullBus]: 0 },
    observe(g) {
      if (g.world.vehicle === 'bus') bus.push(g.world.vehicleX)
    },
  })
  assert.ok(bus[0] === 37 && Math.max(...bus) > 55 && Math.min(...bus) < 15 && bus.at(-1) > 60)
  assert.deepEqual(d.visited, [6, 4])
  assert.deepEqual(ids, ['earlyExit', 'sick'])
  assert.deepEqual(boarded, [])
  assert.ok(decisions.includes('Nach Köln einsteigen'))
  assert.equal(g.stats.result, 'bus')
  assert.equal(d.outcome, 'Köln · Breslauer Platz')
})

test('all 19 practice overrides are reachable and leave the journal untouched', () => {
  assert.equal(incidents.length, 19)
  for (const force of incidents) {
    const { g } = play(example, { force })
    assert.equal(g.stats.result, 'arrived', force)
  }
})

test('waiting at a decision cannot silently trigger a choice or miss the replacement', () => {
  const journal = new Journal({ getItem: () => null, setItem: () => assert.fail('unfinished journey saved') })
  const g = new Journey(example, 'normal', journal, { say() {}, play() {} })
  const d = g.director
  const wait = (seconds) => {
    for (let i = 0; i < seconds / dt; i++) g.update(dt)
  }
  wait(60)
  assert.equal(d.storyCount, 0)
  assert.deepEqual(d.visited, [])
  g.interact()
  wait(90)
  assert.equal(d.beat.title, 'Der Zug ist weg')
  assert.equal(d.storyCount, 0)
  d.choose(1)
  wait(90)
  assert.ok(d.close(d.goTo))
  assert.equal(d.goTo.place, 'Reisezentrum')
  assert.equal(d.storyCount, 0)
  g.interact()
  assert.equal(d.storyCount, 1)
  assert.equal(d.activeTrack, 4)
  assert.equal(d.beat.title, 'Ersatzverbindung auf Gleis 4')
})

test('alternate station choices still lead to a usable door and the correct train', () => {
  for (const [force, choices, expected] of [
    ['wrongSign', { 'Anzeige und Ansage widersprechen sich': 1 }, 'Fahrschein umgeschrieben'],
    ['liftOut', { 'Finde einen Weg zum Ersatzgleis': 1 }, 'Über die Westrampe'],
    ['paper', { 'Automat · Was möchtest du drucken?': 1 }, 'Quittung eingetauscht'],
    ['paper', { 'Der Scanner erkennt dein Ticket nicht': 1 }, 'Papier ist geduldiger als die App'],
    ['works', { 'Die Osttreppe ist gesperrt': 1 }, 'Sonderöffnung der Treppe'],
    [
      'works',
      { 'Die Osttreppe ist gesperrt': 1, 'Wer darf durch?': 1 },
      'Baustelle über die Westrampe umgangen',
    ],
    ['shortTrain', { 'Dein Wagen 14 fehlt': 1 }, 'Sitzplatz am Schalter getauscht'],
    ['shortTrain', { 'Wähle die Umleitung': 1 }, 'Eine Reservierung ohne Wagen'],
    ['shut', { 'Keine Tür öffnet sich': 1 }, 'Notruf für die Tür'],
    ['shut', { 'Wie öffnet man eine Tür?': 1 }, 'Notruf für die Tür'],
    ['split', { 'Der Zug wird geteilt': 1 }, 'Richtigen Zugteil erwischt'],
  ]) {
    const { d, g, boarded } = play(example, { force, choices })
    assert.equal(d.log.find((e) => e.id === force).summary, expected, force)
    assert.deepEqual(boarded, [[7, 0]], force)
    assert.equal(g.stats.result, 'arrived', force)
  }
})

test('alternative carriage decisions and mistakes incur delay without stranding the player', () => {
  for (const [force, rideChoices, delay] of [
    ['ticket', { offline: 'paper', files: 'return', retry: 'staff' }, 6],
    ['ticket', { offline: 'name', receipt: 'receipt' }, 3],
    ['reservation', { bag: 'stand', standing: 'door' }, 3],
    ['noise', { speaker: 'pair', pair: 'train' }, 3],
    ['coffee', { pump: 'refund' }, 2],
    ['signal', { stop: 'map', source: 'display' }, 10],
    ['baggage', { cases: 'lost', lost: 'name' }, 8],
    ['bike', { rack: 'crew', forms: 'three' }, 7],
  ]) {
    const { d, g } = play(example, { force, rideChoices })
    assert.equal(d.log.find((e) => e.id === force).delay, delay, force)
    assert.equal(g.stats.result, 'arrived', force)
  }
})

test('splitting the train permits both a real transfer at Hamm and an early ending', () => {
  const choices = { 'Der Zug wird geteilt': 1, 'Letzter Hinweis vor der Teilung': 1 }
  const back = play(example, { force: 'split', choices })
  assert.deepEqual(back.boarded, [
    [7, -12],
    [6, 0],
  ])
  assert.deepEqual(back.d.visited, [6, 4, 7, 4, 6])
  assert.equal(back.g.stats.result, 'arrived')
  const stay = play(example, { force: 'split', choices: { ...choices, 'Du bist in Hamm (Westf.)': 1 } })
  assert.equal(stay.d.outcome, 'Hamm (Westf.)')
  assert.equal(stay.g.stats.result, 'diverted')
  assert.deepEqual(stay.boarded, [[7, -12]])
  assert.ok(back.distance - stay.distance > 85)
})
