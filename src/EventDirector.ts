import type { Journey, Voice } from './journey.ts'
import type { Track, Reaction } from './world.ts'
import type { Point } from './navigation.ts'
import { trackZ, trackAt, networkWalkable } from './navigation.ts'
import { planJourney, stationStories } from './scenarios.ts'
import type { Plan, ScenarioId, StationId } from './scenarios.ts'
import { Companions } from './companions.ts'
import { formatTime } from './systems.ts'
import { RideIncident, rides } from './onboard.ts'

export interface Goal extends Point {
  label: string
  place: string
  radius: number
  automatic: boolean
}
export interface Beat {
  title: string
  goals: Goal[]
  duration: number
  animate?: (progress: number) => void
}
type Sequence = Generator<Beat, void, number>
const here = (
  label: string,
  place: string,
  x: number,
  z: number,
  radius = 1.65,
  automatic = false,
): Goal => ({ label, place, x, z, radius, automatic })
export const platformGoal = (track: Track, label: string, x = 0, z = 1.3, automatic = false, radius = 1.5) =>
  here(label, 'Gleis ' + track, x, trackZ(track) + z, radius, automatic)
const desk = (label: string) => here(label, 'Reisezentrum', 40.75, -12)
const machine = (label: string) => here(label, 'Automat', 41, -42)
const busStop = (label: string) => here(label, 'Bussteig B', 37, 14.55, 1.1)
const step = (title: string, ...goals: Goal[]): Beat => ({ title, goals, duration: 0 })
const cue = (title: string, duration: number, animate?: (progress: number) => void): Beat => ({
  title,
  goals: [],
  duration,
  animate,
})
const ease = (t: number) => t * t * (3 - 2 * t)
const cap = (t: number) => Math.max(0, Math.min(1, t))
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const exampleSeed = '00000093'
export type Resolution = { id: ScenarioId; summary: string; delay: number; at: number }

/** The station story advances only from reached locations, explicit choices
 * and short, visible actions. A beat owns its triggers until the next yield.
 * No global timer can silently skip a choice or strand a slow player. */
export class EventDirector {
  readonly plan: Plan
  readonly group = new Companions()
  readonly log: Resolution[] = []
  readonly visited: Track[] = []
  readonly cooldowns = new Set<ScenarioId>()
  private readonly g: Journey
  private sequence: Sequence
  private since = 0
  private rideStarted = 0
  private rideIndex = 0
  private rideEnd = -1
  private rolling = 0
  private connectionAt = 0
  private handoff = false
  private misrouted = false
  private started = false
  private firstPA = false
  private rideBase = 0
  private waitingForDeparture = false
  private secondLeg = false
  private lastArrival = ''
  private doorFailure = false
  private admitted = false
  ride: RideIncident | null = null
  current: ScenarioId
  beat: Beat | null = null
  selected = 0
  revision = 0
  outcome = 'Köln Hbf'
  payoff = ''
  constructor(g: Journey, force?: ScenarioId) {
    this.g = g
    this.plan = planJourney(g.seed, force)
    this.current = this.plan.setup
    this.sequence = this.story()
    const w = g.world
    w.network = true
    Object.assign(w.player, { x: 37, y: 6.8, z: 11, yaw: Math.PI })
    w.trainVisible = false
    w.staffPoint = { x: 42, z: -12 }
    this.assign(0, 'RE 1')
    this.advance()
  }
  get activeTrack() {
    return this.g.world.platform as Track
  }
  get storyCount() {
    return this.log.length
  }
  get atStation() {
    return this.g.phase === 'wait' && this.g.world.network
  }
  get goTo() {
    return this.beat?.goals[this.selected] ?? null
  }
  get detour() {
    return !this.secondLeg && (this.plan.detour || this.misrouted)
  }
  private get rideCount() {
    return this.secondLeg ? 0 : this.detour ? 1 : this.plan.ride.length
  }
  get departureMinute() {
    return this.secondLeg || this.current === 'detour' ? this.connectionAt : this.g.sim.leaveAt
  }
  get rideProgress() {
    if (this.rideEnd >= 0 && !this.secondLeg) return 1
    const n = this.rideCount
    if (!n) return cap(this.g.phaseTime / 4)
    return cap((this.rideIndex + Math.min(0.92, (this.g.elapsed - this.rideStarted) / 32)) / n)
  }
  private assign(index: number, name: string) {
    this.group.begin(this.g.stats.distance)
    const track = this.plan.route[index]
    const w = this.g.world
    w.platform = track
    w.crowdGoal = track
    w.trainName = name
    w.cancelled = false
    w.reaction = 'idle'
    w.staffPoint = { x: 42, z: -12 }
    w.brokenLift = 0
    w.closedEast = 0
    w.prop = ''
    Object.assign(w.lines[track], {
      name,
      destination: 'Köln Hbf',
      visible: false,
      x: 0,
      door: 0,
      status: 'Einfahrt',
      delay: w.delay,
    })
    this.g.audio.play('ding')
  }
  private say(line: string, who: Voice = 'pa', mood: Reaction = 'disbelief', len = 4.8) {
    this.g.world.reaction = mood
    this.g.say(line, who, len)
  }
  private resolve(summary: string, delay: number) {
    if (this.cooldowns.has(this.current)) return
    const g = this.g
    this.cooldowns.add(this.current)
    delay -= this.group.redeem()
    this.log.push({ id: this.current, summary, delay, at: g.elapsed })
    g.sim.reschedule(g.world, Math.max(0, g.sim.delay + delay))
    g.world.lines[this.activeTrack].delay = g.sim.delay
  }
  private advance(index = 0) {
    const g = this.g
    this.group.message = null
    this.beat = null
    this.selected = 0
    this.since = g.elapsed
    this.revision++
    g.target = null
    const next = this.sequence.next(index)
    this.beat = next.done ? null : next.value
  }
  close(goal: Goal) {
    return range(this.g.world.player, goal) <= goal.radius
  }
  choose(index: number) {
    const goal = this.beat?.goals[index]
    if (!this.atStation || !goal) return
    this.selected = index
    if (!this.close(goal)) {
      this.g.go(goal.x, goal.z)
      return
    }
    this.advance(index)
  }
  private staff(x = 3, z = 2.1) {
    this.g.world.staffPoint = { x, z: trackZ(this.activeTrack) + z }
  }
  private *incoming(t: Track): Sequence {
    const g = this.g,
      w = g.world,
      line = w.lines[t]
    line.visible = true
    line.x = -34
    line.door = 0
    line.status = 'Einfahrt'
    w.reaction = 'watch'
    g.audio.play('brake')
    yield cue('Einfahrt auf Gleis ' + t, 3.8, (v) => {
      line.x = -34 * (1 - v) ** 2
      g.motion = 1 - v
    })
    line.x = 0
    line.status = 'Bereit'
  }
  private *open(t: Track): Sequence {
    this.g.audio.play('door')
    const line = this.g.world.lines[t]
    line.status = 'Bereit'
    yield cue('Türen öffnen', 0.8, (v) => (line.door = ease(v)))
    line.door = 1
  }
  private *gone(t: Track): Sequence {
    const g = this.g,
      w = g.world,
      line = w.lines[t],
      from = line.x
    line.status = 'Abfahrt'
    g.audio.play('whistle')
    const open = line.door
    yield cue('Der Zug fährt ab …', 4.9, (v) => {
      line.door = open * (1 - ease(cap(v * 6)))
      const a = cap((v - 0.18) / 0.82)
      line.x = from + 38 * a * a
      g.motion = a
    })
    line.visible = false
    line.status = 'Abgefahren'
    line.door = 0
  }
  private *opening(t: Track): Sequence {
    const w = this.g.world,
      line = w.lines[t],
      id = this.plan.setup
    this.current = id
    Object.assign(line, { visible: true, door: 1, status: 'Bereit' })
    if (id === 'wrongSign') line.destination = 'Hamm (Westf.)'
    if (id === 'liftOut') w.brokenLift = t
    if (id === 'paper') w.prop = 'pass'
    yield step('Erreiche deinen RE 1', platformGoal(t, 'Zum Zug', id === 'liftOut' ? 8 : 2, 2.1, true, 2.45))
    if (id === 'earlyExit') {
      this.say('Aufgrund einer Verspätung fährt dieser Zug heute früher ab.')
      yield* this.gone(t)
      this.g.notify('Anschluss geändert', 'Bitte wechseln Sie auf Gleis ' + this.plan.route[1] + '.', 5)
      const n = yield step(
        'Der Zug ist weg',
        platformGoal(t, 'Ersatzverbindung wählen', 2, 2.1, false, 3),
        desk('Zugbindung aufheben'),
      )
      this.admitted = n === 1
      this.resolve(n ? 'Zugbindung aufgehoben' : 'Abfahrt vor der eigenen Ankunft', n ? 3 : 7)
    } else if (id === 'wrongSign') {
      this.say('Der Zug mit der Aufschrift Hamm fährt nach Köln. Der Zug nach Köln leider nach Hamm.')
      this.staff(4.65, 2.16)
      const answer = yield step(
        'Anzeige und Ansage widersprechen sich',
        platformGoal(t, 'Zugnummer hinten prüfen', -12, 1.08),
        platformGoal(t, 'Schaffner fragen', 3.75, 2.55),
      )
      if (answer === 0) {
        this.g.notify('Wagen 82 · RE 3', 'Ziel Hamm bestätigt. Der RE 1 hält nebenan.')
        this.resolve('Falschen Zug am Wagen erkannt', 2)
      } else {
        this.say('Das Schild stimmt. Ausgerechnet heute. Ich schreibe Ihren Fahrschein um.', 'staff', 'help')
        this.admitted = true
        this.resolve('Fahrschein umgeschrieben', 4)
      }
      line.name = 'RE 3'
    } else if (id === 'liftOut') {
      w.prop = 'broken'
      line.door = 0
      line.status = 'Gesperrt'
      this.say('Der Aufzug ist außer Betrieb. Die Treppe zum Aufzug funktioniert einwandfrei.')
      const n = yield step(
        'Finde einen Weg zum Ersatzgleis',
        platformGoal(t, 'Osttreppe nehmen', 16.4, 3.1),
        platformGoal(t, 'Zur Westrampe', -16, 3.1),
      )
      this.resolve(n ? 'Über die Westrampe' : 'Treppe statt Aufzug', n ? 1 : 4)
    } else {
      line.door = 0
      this.say('Ihr digitales Ticket gilt nur in ausgedruckter Form. Der Ausdruck gilt nur digital.', 'staff')
      const pick = yield step(
        'Der Scanner erkennt dein Ticket nicht',
        machine('Ticket nachdrucken'),
        desk('Ersatzbeleg aushandeln'),
      )
      this.g.world.reading = true
      this.g.audio.play('phone')
      if (pick === 0) {
        const type = yield step(
          'Automat · Was möchtest du drucken?',
          machine('Fahrkarte als QR-Code'),
          machine('Quittung über 0,00 €'),
        )
        if (type === 1) {
          this.say(
            'Die Quittung ist leider kein Fahrschein. Am Schalter können Sie sie eintauschen.',
            'staff',
            'watch',
          )
          yield step('Tausche die Quittung ein', desk('Ersatzbeleg abholen'))
        }
        this.resolve(type ? 'Quittung eingetauscht' : 'QR-Code auf Papier', type ? 9 : 2)
      } else {
        this.admitted = true
        this.resolve('Papier ist geduldiger als die App', 5)
      }
      this.g.world.reading = false
    }
  }
  private *bus(): Sequence {
    const g = this.g,
      w = g.world
    w.crowdGoal = 0
    w.staffPoint = { x: 39, z: 15.9 }
    w.vehicle = 'bus'
    w.vehicleX = 37
    w.prop = 'packed'
    w.cancelled = true
    this.say('Der Ersatzbus steht am Bussteig B. Die Sitzplätze sind bereits unterwegs.')
    yield step('Zum Bussteig am Südausgang', busStop('Anstellen'))
    w.prop = 'queue'
    this.say('Wir sind voll. Außer Sie zählen als Handgepäck.', 'staff', 'disbelief')
    const n = yield step('Der erste Bus ist voll', busStop('Zusatzbus anfordern'), desk('Zurück zur Bahn'))
    if (n === 0) {
      g.audio.play('horn')
      yield cue('Der volle Bus fährt davon', 3.3, (v) => (w.vehicleX = 37 + 22 * v * v))
      w.prop = 'lastSeat'
      w.reaction = 'cheer'
      this.say('Die Ersatzlinie für die Ersatzlinie. Diesmal sogar mit Platz.', 'driver', 'cheer')
      yield cue('Zusatzbus fährt vor', 3.1, (v) => (w.vehicleX = 37 - 26 * (1 - v) ** 2))
      yield step('Ein Platz ist noch frei', busStop('Nach Köln einsteigen'))
      this.resolve('Im zweiten Ersatzbus nach Köln', 42)
      this.outcome = 'Köln · Breslauer Platz'
      this.payoff = 'Ziel erreicht. Nur der Bahnhof kam auf dem Straßenweg.'
      const from = { ...w.player }
      g.locked = true
      g.audio.play('door')
      yield cue('Ersatzbus nach Köln', 5, (v) => {
        const walk = ease(cap(v * 3))
        w.player.x = from.x + (38.4 - from.x) * walk
        w.player.z = from.z + (17.54 - from.z) * walk
        w.player.yaw = 0
        w.player.speed = v < 0.31 ? 1.35 : 0
        w.player.visible = v < 0.31
        w.vehicleX = 37 + 29 * cap((v - 0.4) / 0.6) ** 2
        g.fade = ease(cap((v - 0.86) / 0.14))
      })
      g.stats.boarded = true
      g.sim.setClock(w, g.sim.actualArrival)
      g.finish('bus')
    } else {
      this.resolve('Lieber Zug als Handgepäck', 13)
      this.admitted = true
      w.vehicle = 'none'
    }
  }
  private *escalate(t: Track): Sequence {
    const g = this.g,
      w = g.world,
      line = w.lines[t],
      id = this.plan.escalation
    this.current = id
    if (id === 'busFull') {
      Object.assign(line, { visible: false, status: 'Fällt aus' })
    }
    yield step('Ersatzverbindung auf Gleis ' + t, platformGoal(t, 'Zum Bahnsteig', 3, 2.3, true, 2.6))
    this.staff(4.55)
    if (id !== 'busFull') yield* this.incoming(t)
    switch (id) {
      case 'sick': {
        w.prop = 'depart'
        line.status = 'Fahrer fehlt'
        this.say('Unser Lokführer hat sich leider krankgemeldet.')
        yield cue('Kein Lokführer · Türen verriegelt', 3.5)
        const n = yield step(
          'Dieser Zug bleibt stehen',
          platformGoal(t, 'Ersatz auf Gleis ' + this.plan.route[2], 3, 2.3, false, 3),
          platformGoal(t, 'Personal um Hilfe bitten', 4.09, 2.64, false, 1.25),
          busStop('Zum Ersatzbus'),
        )
        if (n === 2) {
          yield* this.bus()
          break
        }
        if (n === 1) {
          this.say(
            'Ich kann Ihnen die Zugbindung aufheben. Das Fahren habe ich leider auch nicht gelernt.',
            'staff',
            'help',
          )
          const choice = yield step(
            'Das Personal kann umbuchen',
            platformGoal(t, 'Freigabe mitnehmen', 4.09, 2.64),
            desk('Einen Fahrer organisieren'),
          )
          this.admitted = true
          if (choice === 1) {
            this.say('Wir hätten noch den Kollegen aus der Modellbahnabteilung.', 'staff', 'cheer')
            line.status = 'Bereit'
            this.resolve('Ablösung aus der Modellbahnabteilung', 12)
            this.handoff = true
            break
          }
        }
        this.resolve(n ? 'Schriftliche Freigabe vom Personal' : 'Lokführer im Krankenstand', n ? 5 : 10)
        break
      }
      case 'busFull':
        yield* this.bus()
        break
      case 'works': {
        // A sprinter can already be leaving during the train's approach.
        // Never install a barrier while the player is still on the stairs.
        if (!networkWalkable(w.player, t)) {
          yield step('Die Treppe wird gesperrt', platformGoal(t, 'Zurück zum Bahnsteig', 15, 3.1, true, 1.3))
        }
        w.closedEast = t
        w.prop = 'broken'
        line.status = 'Gesperrt'
        this.say('Wegen Bauarbeiten ist der Aufgang gesperrt. Der Abgang leider auch.')
        const pick = yield step(
          'Die Osttreppe ist gesperrt',
          platformGoal(t, 'Westpassage nehmen', -16.15, 3.1),
          platformGoal(t, 'Bauaufsicht fragen', 4.42, 3.12),
        )
        if (pick === 1) {
          const act = yield step(
            'Wer darf durch?',
            platformGoal(t, 'Gruppendurchgang erbitten', 4.42, 3.12),
            platformGoal(t, 'Selbst den Umweg gehen', -16.15, 3.1),
          )
          if (!act) {
            w.closedEast = 0
            this.admitted = true
            this.say('Für Gruppen ab einer Person ist ausnahmsweise geöffnet.', 'staff', 'cheer')
          }
        }
        this.resolve(
          w.closedEast ? 'Baustelle über die Westrampe umgangen' : 'Sonderöffnung der Treppe',
          w.closedEast ? 5 : 2,
        )
        break
      }
      case 'shortTrain': {
        w.prop = 'depart'
        line.status = 'Kurzzug'
        this.say('Die Wagen 11 bis 14 fehlen. Die Reservierungen sind aber alle da.')
        const pick = yield step(
          'Dein Wagen 14 fehlt',
          platformGoal(t, 'Am Zugende nachsehen', -12, 1.4),
          platformGoal(t, 'Beim Personal tauschen', 4.2, 2.8),
        )
        if (pick === 0) {
          line.door = 1
          this.say(
            'Hier ist heute die erste Klasse. Die zweite beginnt hinter dem Zug.',
            'staff',
            'suspicious',
          )
          yield step(
            'Wähle die Umleitung',
            platformGoal(t, 'Ersatzreservierung scannen', -12, 1.4),
            desk('Erstattung beantragen'),
          )
        } else this.admitted = true
        this.resolve(pick ? 'Sitzplatz am Schalter getauscht' : 'Eine Reservierung ohne Wagen', pick ? 2 : 6)
        break
      }
    }
  }
  private *finale(t: Track): Sequence {
    const g = this.g,
      w = g.world,
      line = w.lines[t],
      id = this.plan.boarding
    this.current = id
    this.staff(4.55)
    if (id === 'split') {
      w.split = t
      w.prop = 'split'
      line.status = 'Zugteilung'
      line.visible = true
      line.x = 0
      line.door = 1
    } else if (!this.handoff) line.visible = false
    yield step('Erreiche ' + line.name + ' auf Gleis ' + t, platformGoal(t, 'Zum Ersatzzug', 2, 2, true, 2.6))
    if (!line.visible) yield* this.incoming(t)
    if (id === 'split') {
      this.say('Der vordere Zugteil fährt nach Köln. Der hintere hat andere Pläne.', 'pa', 'suspicious')
      const end = yield step(
        'Der Zug wird geteilt',
        platformGoal(t, 'Vorne · Köln', 0, 0.87, false, 1.12),
        platformGoal(t, 'Hinten · Hamm', -12, 0.87, false, 1.12),
      )
      let back = !!end
      if (end) {
        this.say('Sie steigen in den Zugteil nach Hamm. Sicher?', 'staff', 'watch')
        back =
          (yield step(
            'Letzter Hinweis vor der Teilung',
            platformGoal(t, 'Vorne einsteigen', 0, 0.87, false, 1.12),
            platformGoal(t, 'Über Hamm fahren', -12, 0.87, false, 1.12),
          )) === 1
      }
      this.misrouted = back
      this.resolve(back ? 'Im hinteren Teil nach Hamm' : 'Richtigen Zugteil erwischt', back ? 19 : 0)
      g.enterService(t, back ? -12 : 0)
      return
    }
    if (id === 'shut') {
      line.status = 'Tür defekt'
      line.door = 0
      w.prop = 'depart'
      this.say('Die Türen schließen heute vor dem Einsteigen. Bitte versuchen Sie es am Zugende.')
      const answer = yield step(
        'Keine Tür öffnet sich',
        platformGoal(t, 'Beim Schaffner klopfen', 4.14, 2.8),
        platformGoal(t, 'Ruftaste am Zugende', -12, 1.16),
      )
      if (answer === 0) {
        this.say('Haben Sie es schon mit Bitte versucht?', 'staff', 'suspicious')
        const polite = yield step(
          'Wie öffnet man eine Tür?',
          platformGoal(t, '„Bitte!“', 4.14, 2.8),
          platformGoal(t, 'Nochmal klopfen', 4.14, 2.8),
        )
        this.doorFailure = !!polite
        if (polite)
          yield step('Der Schaffner zeigt nach hinten', platformGoal(t, 'Ruftaste drücken', -12, 1.16))
      }
      this.resolve(
        answer || this.doorFailure ? 'Notruf für die Tür' : 'Zauberwort an der Tür',
        answer || this.doorFailure ? 4 : 1,
      )
      this.say('Ausnahmsweise dürfen Sie heute mitfahren.', 'staff', 'applause', 3.3)
    } else {
      this.say(
        'Der Regionalexpress ist jetzt ein ICE. Die Sitze haben davon noch nichts erfahren.',
        'pa',
        'disbelief',
      )
      const n = yield step(
        'Dein Nahverkehrsticket im ICE',
        platformGoal(t, this.admitted ? 'Freigabe vorzeigen' : 'Kulanz erbitten', 4.1, 2.8),
        machine('Aufpreis prüfen'),
      )
      if (n === 1) {
        this.g.notify('Tarifauskunft', 'Aufpreis 19,90 € · Einzelfahrt ohne Sitzplatz')
        const ticket = yield step(
          'Der Automat hat ein Angebot',
          machine('Aufpreis akzeptieren'),
          desk('Kostenlos umschreiben'),
        )
        this.resolve(ticket ? 'Kostenlose Umschreibung' : 'ICE-Aufpreis von 19,90 €', ticket ? 8 : 1)
      } else {
        if (!this.admitted) {
          this.say('Ein Nachweis für die Verspätung genügt. Die Anzeigetafel zählt auch.', 'staff', 'help')
          const proof = yield step(
            'Besorge einen Nachweis',
            platformGoal(t, 'Anzeigetafel fotografieren', -4.45, 3.42),
            desk('Verspätung bestätigen lassen'),
          )
          if (!proof) g.audio.play('shutter')
          this.resolve(proof ? 'Verspätung bestätigt' : 'Beweisfoto statt Aufpreis', proof ? 6 : 2)
        } else this.resolve('Freigabe ohne Aufpreis', 0)
      }
    }
    yield* this.open(t)
    const door = yield step(
      'Jetzt einsteigen',
      platformGoal(t, 'Vordere Tür', 0, 0.89, false, 1.1),
      platformGoal(t, 'Hintere Tür', -12, 0.89, false, 1.1),
    )
    g.enterService(t, door === 0 ? 0 : -12)
  }

  private *story(): Sequence {
    const g = this.g,
      w = g.world,
      [first, second, last] = this.plan.route
    yield* this.opening(first)
    if (this.plan.setup === 'wrongSign' && this.admitted) yield cue('Fahrschein wird umgeschrieben', 2.4)
    this.assign(1, 'RE 6')
    if (this.plan.setup === 'earlyExit')
      this.say(
        'Achtung, Gleisänderung. Der Ersatzzug nach Köln fährt heute von Gleis ' + second + '.',
        'pa',
        'disbelief',
      )
    yield* this.escalate(second)
    if (g.phase === 'done') return
    const closure = w.closedEast
    if (g.caption?.voice === 'staff' && g.caption.until > g.elapsed + 2.5)
      yield cue('Umbuchung wird bestätigt', 2.5)
    if (!this.handoff) {
      this.assign(2, this.plan.boarding === 'upgrade' ? 'ICE 612' : 'RE 7')
      w.closedEast = closure
      this.say('Weiterfahrt nach Köln heute von Gleis ' + last + '.', 'pa', 'idle')
    } else {
      w.lines[second].name = w.trainName = this.plan.boarding === 'upgrade' ? 'ICE 612' : 'RE 6'
    }
    yield* this.finale(this.handoff ? second : last)
  }
  private *returnTrip(): Sequence {
    const g = this.g,
      w = g.world
    this.current = 'detour'
    w.network = true
    // Keep the original journey's scheduled arrival for delay accounting.
    // The local train has its own departure after the unscheduled stop.
    this.connectionAt = g.sim.minute + 6
    w.departure = formatTime(this.connectionAt)
    w.platform = 4
    w.staffPoint = { x: 3, z: 2.1 }
    w.crowdGoal = 4
    w.lines[4] = {
      name: w.trainName,
      destination: w.station,
      x: 0,
      door: 1,
      visible: true,
      status: 'Endstation',
      delay: 0,
    }
    w.lines[6] = {
      name: 'RE 7',
      destination: 'Köln Hbf',
      x: 0,
      door: 1,
      visible: true,
      status: 'Bereit',
      delay: 0,
    }
    w.lines[7] = {
      name: 'S 8',
      destination: 'Düsseldorf Hbf',
      visible: false,
      x: 0,
      door: 0,
      status: 'Bereitstellung',
      delay: 0,
    }
    w.split = 0
    w.brokenLift = 0
    w.closedEast = 0
    w.prop = ''
    this.say(
      'Endstation ' + w.station + '. Reisende nach Köln benutzen bitte den Zug gegenüber.',
      'pa',
      'disbelief',
    )
    const choice = yield step(
      'Du bist in ' + w.station,
      platformGoal(4, 'Rückfahrt nach Köln', 1, 2.5),
      platformGoal(4, 'Hier aussteigen und bleiben', 2.4, 2.7),
    )
    if (choice) {
      this.outcome = w.station
      this.payoff = 'Der Zug hat sein Ziel erreicht. Du hast deins geändert.'
      this.resolve('Spontaner Städtetrip', 0)
      g.finish('diverted')
      return
    }
    w.platform = 6
    w.trainName = 'RE 7'
    w.crowdGoal = 6
    yield step('Nimm die Verbindung zurück nach Köln', platformGoal(6, 'RE 7 nach Köln', 0, 0.86, false, 1.2))
    this.resolve('Anschluss zurück nach Köln', 16)
    w.lines[6].delay = 0
    w.departure = formatTime(this.connectionAt)
    this.secondLeg = true
    g.enterService(6, 0)
  }
  /** Arrival at a diversion is a real stop. The character is already on the
   * platform from the alighting animation, and must walk to the new train. */
  afterArrival() {
    if (this.detour) {
      this.lastArrival = this.g.world.station
      this.g.change('wait')
      this.sequence = this.returnTrip()
      this.advance()
      return
    }
    this.payoff = this.secondLeg
      ? 'Über ' + this.lastArrival + ' nach Köln. Fast die kürzeste Strecke.'
      : this.admitted
        ? 'Die Zugbindung ist aufgehoben. Die Bindung zur Bahn auch.'
        : this.g.sim.delay >= 35
          ? 'Die Fahrt war kurz. Der Bahnsteig war länger.'
          : 'Köln erreicht. Dein Zug hat es ebenfalls geschafft.'
    this.g.finish('arrived')
  }
  updateStation(dt: number) {
    if (!this.atStation || !this.beat) return
    const g = this.g,
      w = g.world,
      b = this.beat
    this.group.update(g, this.activeTrack, !!this.goTo?.automatic && range(w.player, this.goTo) > 9)
    const track = trackAt(w.player)
    if (track && this.visited.at(-1) !== track) this.visited.push(track)
    if (!this.firstPA && g.elapsed > 1.1) {
      this.firstPA = true
      this.say(
        'Regionalexpress eins nach Köln Hauptbahnhof. Heute von Gleis ' + w.platform + '.',
        'pa',
        'idle',
      )
    }
    const until = this.departureMinute - 0.18
    g.sim.setClock(w, Math.min(until, g.sim.minute + dt / 12))
    if (b.duration) {
      const v = cap((g.elapsed - this.since) / b.duration)
      b.animate?.(v)
      if (v >= 1) this.advance()
      return
    }
    const i = b.goals.findIndex((o) => o.automatic && this.close(o))
    if (i >= 0) this.advance(i)
  }
  updateRide(dt: number) {
    const g = this.g,
      w = g.world,
      t = g.phaseTime
    if (!this.started) {
      this.started = true
      this.rideBase = this.departureMinute
      this.rideStarted = g.elapsed
      this.rideEnd = -1
      this.rolling = 0
      if (this.secondLeg) this.rideEnd = g.elapsed + 4
    }
    if (this.rideEnd < 0 && t > 1.5) {
      if (!this.ride) {
        const id = this.plan.ride[this.rideIndex]
        this.current = id
        this.ride = new RideIncident(g, id)
        this.rideStarted = g.elapsed
      }
      this.ride.update(dt)
      if (this.ride.done) {
        this.resolve(this.ride.summary, this.ride.delay)
        w.onboard = undefined
        w.inspector = 0
        w.reading = false
        w.prop = ''
        w.reaction = 'idle'
        this.ride = null
        if (++this.rideIndex >= this.rideCount) this.rideEnd = g.elapsed
      }
    }
    w.travelTime = this.rolling += dt * g.motion
    const from = this.rideBase
    const minute = from + Math.max(0, g.sim.actualArrival - 1 - from) * this.rideProgress
    g.sim.setClock(w, Math.max(g.sim.minute, minute))
    if (this.rideEnd >= 0 && g.elapsed >= this.rideEnd) {
      const v = cap((g.elapsed - this.rideEnd) / 3.7)
      if (!this.waitingForDeparture) {
        this.waitingForDeparture = true
        this.say(
          this.detour
            ? 'Nächster Halt: ' + (this.misrouted ? 'Hamm.' : 'Wuppertal.')
            : 'Nächster Halt Köln Hauptbahnhof. Wir danken für Ihre Geduld.',
          'pa',
          'idle',
          3.6,
        )
      }
      g.fade = ease(cap((v - 0.8) / 0.2))
      if (v === 1) {
        this.started = false
        this.waitingForDeparture = false
        g.change('arrive')
        if (this.detour) w.station = this.misrouted ? 'Hamm (Westf.)' : 'Wuppertal Hbf'
      }
    }
  }
}
export function scenarioName(id: ScenarioId) {
  return id in stationStories ? stationStories[id as StationId] : rides[id as keyof typeof rides]
}
