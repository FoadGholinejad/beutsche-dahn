import { trackZ } from './navigation.ts'
import type { Journey, Action } from './journey.ts'
import { clamp, smooth } from './journey.ts'
import { selectRare } from './systems.ts'
import type { EventId } from './systems.ts'

/** One roll at creation, then a single exclusive stage owner. Cues use simulation
 * seconds and threshold crossings, so pause, slow frames and replays agree. */
export class RareEventManager {
  readonly id: EventId | null
  private start = -1
  private originalDelay = 0
  private originalStation = ''
  get started() {
    return this.start >= 0
  }
  changeNumber = 0
  platformDestination(g: Journey) {
    return { x: 1.75, z: trackZ(g.world.platform) + 3.45 }
  }
  follow(g: Journey) {
    const dest = this.platformDestination(g)
    g.go(dest.x, dest.z)
  }
  constructor(seed: string, forced?: EventId | null) {
    this.id = forced === undefined ? selectRare(seed) : forced
  }
  setup(g: Journey) {
    const w = g.world,
      s = g.sim
    this.originalDelay = s.delay
    this.originalStation = w.station
    switch (this.id) {
      case 'perfect':
        s.reschedule(w, 0, 0)
        s.services = { wifi: true, toilets: true, seats: true, quiet: true, connections: true }
        w.crowd = 'sparse'
        break
      case 'early':
        s.setClock(w, s.scheduled - 8)
        s.reschedule(w, 1, 6)
        w.delay = -5
        g.wait = 2
        break
      case 'ghost':
        s.scheduled = 213
        s.setClock(w, 210)
        s.reschedule(w, 0, 0)
        g.wait = 3.1
        w.crowd = 'empty'
        w.employee = 'off'
        w.ghost = true
        w.reaction = 'frozen'
        g.fog = 0.28
        break
      case 'driver':
        g.wait = 0
        g.dwell = 10
        w.trainVisible = true
        w.trainX = 0
        w.door = 1
        Object.assign(w.player, { x: 10.85, z: 1.67, yaw: -Math.PI / 2 })
        s.setClock(w, s.approachAt)
        g.change('ready')
        break
      case 'birthday':
        g.wait = 20
        break
      case 'compensation':
        g.wait = 15
        s.reschedule(w, 283)
        break
      case 'swiss':
      case 'retirement':
        g.wait = 17
        break
      case 'apocalypse':
        g.wait = 14
        break
      case 'honest':
        g.wait = 13.8
        break
      case 'platforms':
        w.network = true
        w.crowdGoal = 4
        g.wait = 36
        break
      case 'bus':
        g.wait = 40
        break
      case 'luggage':
      case 'pigeons':
        w.extra = this.id
        g.wait = 10
        break
    }
  }
  interaction(g: Journey, action: Action) {
    if (this.started || g.phase !== 'wait') return
    if ((this.id === 'swiss' && action === 'lift') || (this.id === 'retirement' && action === 'sit')) {
      this.start = g.elapsed
      g.target = null
      g.locked = true
    }
  }
  hold(g: Journey) {
    if (this.id === 'bus' || this.id === 'platforms') return true
    return (this.id === 'swiss' || this.id === 'retirement') && this.started && !g.found
  }
  canBoard(g: Journey) {
    if (this.id === 'early') return g.phaseTime >= 12
    if (this.id === 'driver') return this.started && g.elapsed - this.start > 1.3
    return true
  }
  /** Recreate the original player triggers during a replay. Live journeys
   * require actual movement and interaction; previews never write saves. */
  choreograph(g: Journey) {
    if (!g.canWalk || g.target) return
    if (g.elapsed > 1.1 && !this.started && g.phase === 'wait') {
      if (this.id === 'swiss') g.seek('lift')
      if (this.id === 'retirement') g.seek('sit')
    }
    if (this.id === 'driver' && g.elapsed > 1 && !this.started) g.go(0, 0.84)
    if (g.world.vehicle === 'taxi' && g.world.vehicleX === 0 && g.elapsed > 22.4) g.seek('taxi')
    if (g.open && g.phaseTime > 3.9) g.seek('board')
  }

  update(g: Journey) {
    if (!this.id || g.phase === 'done') return
    const w = g.world,
      s = g.sim,
      p = w.player,
      t = g.elapsed,
      r = g.phaseTime
    let local = t - this.start
    switch (this.id) {
      case 'perfect':
        if (g.phase === 'ready') {
          g.once(
            'welcome',
            0.6,
            () => g.say('Herzlich willkommen! Schön, dass Sie mit uns fahren.', 'driver', 4),
            r,
          )
          w.reaction = 'suspicious'
        }
        if (g.phase === 'ride') {
          w.reaction = r > 7 ? 'watch' : 'suspicious'
          g.once('whisper', 4.5, () => g.say('Das ist doch nicht normal.', 'passenger', 3.3), r)
          if (r > 3.4 && r < 12.5) g.shot = 'window'
          g.once(
            'connection',
            12.5,
            () => g.say('Alle Anschlusszüge werden erreicht. Einen schönen Tag noch!', 'driver', 4.8),
            r,
          )
        }
        break
      case 'early':
        if (g.phase === 'ready') {
          g.once(
            'tooEarly',
            0.9,
            () =>
              g.say(
                'Liebe Fahrgäste, wir sind heute leider zu früh. Wir bitten um Verständnis.',
                'driver',
                6.2,
              ),
            r,
          )
          const delta = Math.min(1, -5 + Math.floor(r / 2))
          w.delay = delta
          s.setClock(w, s.scheduled + delta)
          if (r > 6.8 && r < 11.85) {
            w.reaction = 'watch'
            g.shot = 'watch'
          }
          if (r >= 12) g.discover()
        }
        break
      case 'honest':
        g.once('gong', 1.25, () => g.audio.play('ding'))
        g.once('truth', 2.4, () =>
          g.say('Liebe Fahrgäste, ganz ehrlich, wir wissen auch nicht, was hier gerade passiert.', 'pa', 5.7),
        )
        g.once('apology', 9.65, () => g.say('Wir bitten trotzdem um Verständnis.', 'pa', 3.4))
        if (t > 2 && t < 13.5) {
          g.locked = true
          w.reaction = 'stare'
          g.shot = t < 8.7 ? 'speaker' : 'watch'
        } else if (!g.found && t >= 13.5) {
          g.locked = false
          w.reaction = 'idle'
          g.discover()
        }
        break
      case 'apocalypse':
        if (t >= 2 && t < 12) {
          g.locked = true
          w.punctual = true
          w.delay = 0
          g.silent = true
          w.reaction = 'disbelief'
          if (t > 3.25) w.employee = 'coffee'
          g.shot = t < 3.6 ? 'board' : t < 6.65 ? 'worker' : 'board'
          g.once('drop', 5.32, () => g.audio.play('coffee'))
          w.flicker = (t > 6.5 && t < 7.75) || t > 11.6 ? 1 : 0
          g.once('emergency', 4.65, () =>
            g.say(
              'Achtung, Achtung. Aufgrund einer schwerwiegenden technischen Störung verkehren heute alle Züge planmäßig.',
              'pa',
              7.4,
            ),
          )
        } else if (t >= 12 && !g.found) {
          w.flicker = 0
          g.silent = false
          g.locked = false
          w.delay = this.originalDelay
          w.punctual = false
          w.employee = 'idle'
          w.reaction = 'idle'
          g.audio.play('ding')
          g.discover()
        }
        break
      case 'bus':
        if (g.phase !== 'wait') break
        g.once('cancelled', 1.8, () => {
          w.cancelled = true
          g.say('Ihr Zug fällt heute aus. Ein Schienenersatzverkehr ist eingerichtet.', 'pa', 5)
        })
        if (t > 1.8 && t < 5.4) g.shot = 'board'
        g.fade = smooth((t - 4.89) / 0.48) - smooth((t - 5.45) / 0.65)
        if (t > 5.4) {
          w.crowd = 'forty'
          w.road = true
          if (t < 22) g.shot = 'road'
        }
        if (t > 5.4 && t < 15.2) {
          w.vehicle = 'bus'
          w.vehicleX = -19 * (1 - smooth((t - 5.4) / 3.2)) + 22 * smooth((t - 11.6) / 3.6)
        }
        g.once('noBus', 8.55, () => g.say('Leider fällt auch der Ersatzbus aus.', 'pa', 3.3))
        g.once('extraBus', 13.35, () =>
          g.say('Ein Ersatzbus für den Ersatzbus ist bereits unterwegs.', 'pa', 4.2),
        )
        if (t >= 15.2) {
          w.vehicle = 'taxi'
          w.vehicleX = -19 * (1 - smooth((t - 16.5) / 4.3))
        }
        g.once('honk', 20.8, () => {
          g.audio.play('horn')
          w.reaction = 'disbelief'
          s.reschedule(w, s.delay + 47)
          g.discover()
        })
        break
      case 'driver':
        if (g.phase === 'ready') {
          if (!this.started) {
            w.door = 1 - smooth((t - 0.58) / 1.15)
            g.once('closing', 0.58, () => g.audio.play('whistle'))
            if (p.speed > 3.3 && p.x > 0 && p.x < 8.3 && Math.sin(p.yaw) < -0.4 && t > 1.1) {
              this.start = t
              g.dwell = Math.max(g.dwell, r + 14)
              g.audio.play('door')
            }
          } else {
            w.door = smooth(local / 1.26)
            if (local < 1.6) g.shot = 'driver'
            g.once('seen', 0.5, () => g.say('Kein Stress, ich hab Sie gesehen.', 'driver', 3.4), local)
          }
        }
        if ((g.phase === 'board' && r >= 1.15) || g.phase === 'depart' || (g.phase === 'ride' && r < 3.2)) {
          g.once('clap', 0, () => g.audio.play('applause'))
          w.reaction = 'applause'
          if (g.stats.boarded) g.discover()
        } else w.reaction = 'idle'
        break
      case 'birthday':
        // Compress a year of waiting into the lead-in to the celebration.
        // The first departure board is as unremarkable as any other journey.
        if (t > 1.5 && g.phase === 'wait') {
          const fraction = smooth((t - 1.5) / 5.25)
          const elapsed = Math.round(525600 * fraction)
          s.setClock(w, s.scheduled + elapsed)
          w.delay = Math.max(this.originalDelay, elapsed)
          w.season = (['summer', 'autumn', 'winter', 'spring', 'summer'] as const)[Math.floor(fraction * 4)]
          if (fraction === 1) g.once('anniversary', 0, () => s.reschedule(w, 525600, 0))
        }
        if (t > 3.6 && t < 18.7) {
          g.locked = true
          if (!this.started) {
            this.start = t
            local = 0
            g.target = null
          }
          w.employee = 'cake'
          p.yaw = p.x > 11 ? -0.84 : 0.84
          w.reaction = local > 3.23 ? 'cheer' : 'watch'
          g.shot = local < 3 ? 'platform' : 'cake'
          g.once('party', 3.25, () => g.audio.play('party'), local)
          g.once(
            'congrats',
            4.5,
            () => g.say('Alles Gute zum ersten Jahr Ihrer Verspätung.', 'staff', 4.7),
            local,
          )
        } else if (t >= 18.7 && !g.found) {
          g.locked = false
          w.employee = 'idle'
          w.reaction = 'idle'
          g.discover()
        }
        break
      case 'ghost':
        g.once('wind', 1.1, () => g.audio.play('wind'))
        if (g.phase === 'approach') g.fog = 0.25 + 0.22 * (1 - smooth(r / 4))
        if (g.phase === 'ride') g.fog = 0.1
        if (g.phase === 'arrive') g.fog = 0.32
        break
      case 'compensation':
        if (t > 2 && t < 8.4) {
          g.shot = 'watch'
          w.reaction = 'watch'
        }
        g.once('fee', 8.4, () => {
          g.notify(
            'Fahrgastrechte · Erstattung',
            'Gutschrift: 0,03 €\nFür die Auszahlung fällt eine zusätzliche Verwaltungsgebühr von 1,50 € an.',
            8,
          )
          w.reaction = 'disbelief'
        })
        if (t >= 13.5 && !g.found) {
          g.discover()
          w.reaction = 'idle'
        }
        break
      case 'swiss':
        if (!this.started || g.found) break
        if (local > 2.42 && local < 11.6) {
          w.swiss = true
          w.station = 'Zürich HB'
          w.delay = 0
          w.punctual = true
          w.employee = 'help'
          w.reaction = 'help'
          w.elevator = smooth((local - 2.52) / 0.8) - smooth((local - 10.4) / 1.15)
          p.z = 4.18 + 1.75 * smooth((local - 3.1) / 1.3) - 1.75 * smooth((local - 9.2) / 1.2)
          p.yaw = local < 9.2 ? 0 : Math.PI
          g.shot = local < 4.2 || local > 9.2 ? 'lift' : 'swiss'
          g.once('welcomeCH', 5, () => g.say('Grüezi! Wie kann ich Ihnen helfen?', 'staff', 3), local)
          g.once('ch', 6.32, () => g.notify('Mobilfunk', 'Willkommen in der Schweiz.', 4.5), local)
        }
        g.fade = smooth((local - 11) / 0.56) - smooth((local - 11.85) / 1.1)
        if (local >= 11.53) {
          w.swiss = false
          w.punctual = false
          w.station = this.originalStation
          w.delay = this.originalDelay
          w.employee = 'idle'
          w.reaction = 'idle'
          w.elevator = 0
          g.inLift = -1
          Object.assign(p, { x: -5, z: 5, yaw: 0, seated: true, speed: 0 })
          g.shot = 'bench'
        }
        if (local >= 14.1) {
          g.locked = false
          g.discover()
        }
        break
      case 'platforms': {
        const changes = [
          'Gleisänderung. Ihr Zug fährt heute von Gleis sieben.',
          'Entschuldigung, doch von Gleis vier.',
          'Es tut uns sehr leid. Bitte zurück zu Gleis sieben.',
          'Wir bitten vielmals um Verzeihung. Gleis vier.',
        ]
        if (t < 2) break
        const destination = this.platformDestination(g)
        if (
          this.changeNumber > 0 &&
          Math.hypot(p.x - destination.x, p.z - destination.z) > 2.35 &&
          this.start < 0
        )
          break
        if (this.changeNumber < changes.length) {
          g.target = null
          const old = w.crowdGoal || 4
          const next = this.changeNumber % 2 ? 4 : 7
          w.lines[old].status = 'Verlegt'
          w.platform = w.crowdGoal = next
          Object.assign(w.lines[next], {
            name: w.trainName,
            status: 'Gleiswechsel',
            destination: 'Köln Hbf',
            delay: w.delay,
          })
          w.reaction = 'disbelief'
          g.notify('Gleisänderung', w.trainName + ' nach Köln Hbf · Gleis ' + next, 4)
          g.say(changes[this.changeNumber++], 'pa', 4.4)
          if (g.preview) this.follow(g)
          break
        }
        if (this.start < 0) {
          this.start = t
          g.locked = true
          g.target = null
          g.say(
            'Liebe Fahrgäste, bleiben Sie einfach dort, wo Sie gerade sind. Wir kommen zu Ihnen.',
            'pa',
            6.1,
          )
        }
        const wait = t - this.start
        if (wait > 5) {
          w.employee = 'cancel'
          p.yaw = 0.84
          g.shot = 'cake'
        }
        g.once(
          'sorry',
          8.4,
          () => {
            w.cancelled = true
            w.lines[4].status = 'Fällt aus'
            g.say('Ihr Zug fällt heute leider aus.', 'staff', 3.8)
          },
          wait,
        )
        if (wait > 13) {
          g.discover()
          g.finish('cancelled')
        }
        break
      }
      case 'retirement':
        if (!this.started || g.found) break
        g.shot = 'bench'
        if (local < 14) {
          const year = clamp(local / 13.8)
          w.season = (['autumn', 'winter', 'spring', 'summer'] as const)[Math.floor(year * 12) % 4]
          w.renovation = smooth((local - 5) / 4)
          w.age = p.age = year
          s.setClock(w, s.scheduled + Math.floor(60 * 365.25 * 1440 * year))
          g.once('seasons', 1, () => g.audio.play('wind'), local)
        }
        g.once(
          'pension',
          13.8,
          () =>
            g.notify(
              'Deutsche Rentenversicherung',
              'Ihre Altersrente wurde bewilligt. Herzlichen Glückwunsch zum Ruhestand!',
              6,
            ),
          local,
        )
        g.once(
          'five',
          16.65,
          () => {
            s.reschedule(w, s.delay + 5)
            g.say('Ihr Zug verspätet sich um weitere fünf Minuten.', 'pa', 4.1)
          },
          local,
        )
        if (local > 21) {
          g.locked = false
          w.season = 'summer'
          g.discover()
        }
        break
      case 'luggage':
      case 'pigeons':
        if (t > 1.6 && t < 8.7) {
          g.shot = this.id === 'pigeons' ? (t > 6.56 ? 'platform' : 'birds') : 'bag'
          w.reaction = t < 6.4 ? 'suspicious' : 'cheer'
          g.once('odd', 3.45, () => g.audio.play(this.id === 'pigeons' ? 'whistle' : 'wind'))
          g.once('oddLine', 4.1, () =>
            g.say(
              this.id === 'pigeons'
                ? 'Die Aufsicht hat soeben die Abfahrt freigegeben.'
                : 'Der Koffer ist schon mal vorgefahren.',
              'staff',
              3.6,
            ),
          )
        } else if (t >= 8.7 && !g.found) {
          w.reaction = 'idle'
          s.reschedule(w, s.delay + (this.id === 'pigeons' ? -2 : 3))
          g.discover()
        }
        break
    }
  }
}
