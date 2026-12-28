import type { Journey, Voice } from './journey.ts'
import type { Reaction, WorldFrame } from './world.ts'
import { draw } from './systems.ts'

export const rides = {
  reservation: 'Platz mit Rucksack',
  ticket: 'Kontrolle im Funkloch',
  signal: 'Halt auf freier Strecke',
  coffee: 'Kaffee von Hand',
  noise: 'Ruhebereich live',
  baggage: 'Koffertausch',
  bike: 'Drei Räder zu viel',
} as const
export type RideId = keyof typeof rides

type Option = [action: string, label: string]
type Display = 'seat' | 'code' | 'items' | 'list'
export interface Challenge {
  step: string
  question: string
  options: Option[]
  // A solution is used by simulation tests. The UI only exposes clues and legal moves.
  solution: string
  clue?: string
  layout?: Display
  gauge?: { low: number; high: number; label: string }
  speaker?: Voice
  line?: string
  reaction?: Reaction
  progress?: number
}
interface Resolution {
  summary: string
  line: string
  delay: number
  voice?: Voice
  seat?: boolean
  reaction?: Reaction
}
type Sequence = Generator<Challenge, Resolution, string>

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const byId = (prefix: string, n: number) => prefix + '-' + n

/** Each yield hands control back to the passenger. The sequence resumes only
 * after a legal action, or when an open coffee valve spills over the rim.
 * All timing uses simulation time so pausing also freezes moving targets. */
export class RideIncident {
  readonly id: RideId
  private readonly game: Journey
  private readonly script: Sequence
  private readonly state: NonNullable<WorldFrame['onboard']>
  private elapsed = 0
  private since = 0
  private initialSeat: number
  private result?: Resolution
  private toldSecond = false
  private missed = 0
  page: Challenge | null = null
  done = false
  delay = 0
  summary = ''
  actions = 0
  // The coffee fill level and the changing volume are shared with the 3D props.
  get meter() {
    return this.state.progress
  }

  constructor(g: Journey, id: RideId) {
    this.game = g
    this.id = id
    this.initialSeat = g.world.player.seated ? 1 : (g.world.player.seatBlend ?? 0)
    this.state = g.world.onboard = { kind: id, step: '', seconds: 0, progress: 0, solved: false }
    this.script = this[id]()
    this.advance('')
    this.animate()
  }

  private value(key: string, n: number) {
    return Math.floor(draw(this.game.seed, 'ride/' + this.id + '/' + key) * n)
  }
  private shuffled<T>(a: T[], key: string) {
    const copy = a.slice()
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.value(key + '/' + i, i + 1)
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
  }
  private advance(action: string) {
    const outcome = this.script.next(action)
    const g = this.game
    this.since = 0
    if (outcome.done) {
      const r = (this.result = outcome.value)
      this.summary = r.summary
      this.delay = r.delay
      this.page = null
      this.state.step = 'resolution'
      this.state.solved = true
      this.state.progress = 1
      g.world.reaction = r.reaction ?? 'cheer'
      g.say(r.line, r.voice ?? 'passenger', 3.65)
      return
    }
    const p = (this.page = outcome.value)
    this.state.step = p.step
    this.state.progress = p.progress ?? 0
    g.world.reaction = p.reaction ?? 'suspicious'
    if (p.line) g.say(p.line, p.speaker ?? 'passenger', 3.9)
  }
  nextAction(): string | null {
    const p = this.page
    if (!p || this.done || this.since < 0.24) return null
    if (p.gauge && (this.meter < p.gauge.low || this.meter > p.gauge.high)) return null
    return p.solution
  }
  act(action: string) {
    if (this.done || !this.page || !this.page.options.some((o) => o[0] === action)) return
    this.actions++
    this.advance(action)
    this.animate()
  }
  update(dt: number) {
    if (this.done || dt <= 0) return
    this.since += dt
    this.elapsed += dt
    this.state.seconds = this.elapsed
    if (this.page?.step === 'pour') {
      this.state.progress = clamp(this.since / 5)
      if (this.meter >= 1) this.advance('overflow')
    }
    if (this.page?.step === 'beat') {
      this.state.progress = 0.5 + 0.5 * Math.cos(this.since * 2.15)
    }
    if (this.id === 'signal' && !this.toldSecond && !this.result && this.elapsed >= 3.7) {
      this.toldSecond = true
      this.game.say('Korrektur. Alle Türen bleiben zu. Bitte steigen Sie nicht aus.', 'driver', 4)
    }
    this.animate()
    if (this.result && this.since >= 3.8) {
      this.done = true
      const w = this.game.world
      if (w.onboard === this.state) w.onboard = undefined
      w.reading = false
      w.reaction = 'idle'
      this.game.motion = 1
    }
  }

  private animate() {
    const g = this.game,
      w = g.world,
      p = w.player
    // Restore the aisle position when the next incident calls the player over.
    const transition = this.result?.seat ? this.since / 1.94 : this.initialSeat * (1 - this.elapsed / 1.94)
    const t = clamp(transition)
    p.x = -0.45 - 2.16 * ease(t / 0.65)
    p.z = -1.85 + 1.04 * ease((t - 0.55) / 0.43)
    p.yaw = t === 0 || t === 1 ? Math.PI / 2 : -Math.PI / 2 + Math.PI * ease((t - 0.43) / 0.48)
    p.speed = t > 0 && t < 0.85 ? 1.84 * (1 - ease((t - 0.54) / 0.31)) : 0
    p.seatBlend = ease((t - 0.63) / 0.35)
    p.seated = t >= 0.98
    w.reading = (this.id === 'ticket' && !this.state.solved) || this.page?.step === 'pair'
    g.shot = t > 0 || this.id === 'reservation' ? 'seat' : this.id === 'noise' ? 'window' : 'interior'
    if (this.id === 'signal') g.motion = this.result ? ease(this.since / 2) : 1 - ease(this.elapsed / 1.6)
  }

  private *reservation(): Sequence {
    const g = this.game
    g.sim.services.seats = false
    const seat = 21 + this.value('seat', 4)
    const inspect = yield {
      step: 'seat',
      question: 'Die Anzeigen sind aus. Wo ist dein Fensterplatz?',
      clue: 'Reservierung   ·   Wagen 2   ·   Platz ' + seat,
      line: 'Unsere Reservierungen gelten heute auf Vertrauensbasis.',
      speaker: 'pa',
      reaction: 'watch',
      options: [21, 22, 23, 24].map((n): Option => [byId('seat', n), 'Platz ' + n]),
      layout: 'seat',
      solution: byId('seat', seat),
    }
    if (inspect !== byId('seat', seat)) {
      const answer = yield {
        step: 'check',
        question: 'Hier sitzt schon jemand. Auf der Karte steht Platz ' + seat + '.',
        line: 'Das ist meine Nummer. Ich hab sie mir extra gemerkt.',
        options: [
          ['look', 'Zum gebuchten Platz'],
          ['stand', 'Im Gang bleiben'],
        ],
        solution: 'look',
        reaction: 'disbelief',
      }
      if (answer === 'stand') return yield* this.stand()
    }
    const talk = yield {
      step: 'bag',
      question: 'Ein Rucksack belegt deinen Sitz. Wem gehört er?',
      line: 'Der ist seit Essen hier. Der hat sogar eine Monatskarte.',
      reaction: 'suspicious',
      options: [
        ['ask', 'Die Sitznachbarin fragen'],
        ['call', 'Zugpersonal holen'],
        ['stand', 'Lieber stehen'],
      ],
      solution: 'ask',
    }
    if (talk === 'stand') return yield* this.stand()
    if (talk === 'call') {
      const claim = yield {
        step: 'claim',
        question: 'Die Zugbegleiterin braucht einen Beleg. Was zeigst du?',
        speaker: 'staff',
        line: 'Hat der Rucksack denn auch eine Reservierung?',
        options: [
          ['ticket', 'Die Fahrkarte'],
          ['seat', 'Die Platzbestätigung'],
        ],
        solution: 'seat',
        reaction: 'help',
      }
      if (claim !== 'seat') return yield* this.stand()
      g.sim.services.seats = true
      return {
        summary: 'Platz mit Hilfe der Zugbegleitung bekommen',
        line: 'Der Rucksack reist ab jetzt als Handgepäck.',
        delay: 3,
        voice: 'staff',
        seat: true,
      }
    }
    const offer = yield {
      step: 'offer',
      question: 'Über dir ist noch Platz im Gepäckfach. Sie kommt allein nicht ran.',
      line: 'Ich würde ihn ja hochheben. Aber dann muss ich ihn auch wieder runterholen.',
      options: [
        ['shelf', 'Hochheben und später helfen'],
        ['lap', 'Auf den Schoß nehmen'],
        ['stand', 'Platz überlassen'],
      ],
      solution: 'shelf',
      reaction: 'help',
      progress: 0.55,
    }
    if (offer === 'stand') return yield* this.stand()
    g.sim.services.seats = true
    return offer === 'shelf'
      ? {
          summary: 'Rucksack verstaut und Platz gesichert',
          line: 'Danke! In Köln sehen wir uns dann noch mal.',
          delay: 0,
          seat: true,
        }
      : {
          summary: 'Fensterplatz mit 14 kg Handgepäck',
          line: 'Vorsicht, da ist meine ganze Küche drin.',
          delay: 1,
          seat: true,
        }
  }

  private *stand(): Sequence {
    const choice = yield {
      step: 'standing',
      question: 'Der Gang muss frei bleiben. Wo kannst du stehen?',
      line: 'Bitte halten Sie die Türen frei. Auch die kaputten.',
      speaker: 'staff',
      options: [
        ['rail', 'An die Haltestange'],
        ['door', 'Im Türbereich'],
      ],
      solution: 'rail',
      reaction: 'watch',
    }
    return choice === 'rail'
      ? {
          summary: 'Stehplatz an der Haltestange',
          line: 'Die Aussicht auf den Fahrplan ist hier am besten.',
          delay: 0,
          reaction: 'idle',
        }
      : {
          summary: 'Nach einer Türstörung umgestellt',
          line: 'Danke. Die Tür geht jetzt wieder. Manchmal.',
          delay: 3,
          voice: 'staff',
          reaction: 'disbelief',
        }
  }

  private *ticket(): Sequence {
    const g = this.game
    g.sim.services.wifi = false
    g.audio.play('phone')
    const ref = 100 + this.value('order', 890)
    const backup = yield {
      step: 'offline',
      question: 'Die App lädt seit Dortmund. Wo suchst du deine Fahrkarte?',
      clue: 'BD Navigator    ·    Offline    ·    1 % Akku',
      speaker: 'staff',
      line: 'Die Fahrkarten bitte. Der Ladekreis gilt erst ab der dritten Umdrehung.',
      options: [
        ['wallet', 'Downloads öffnen'],
        ['paper', 'Im Rucksack suchen'],
        ['name', 'Buchung prüfen lassen'],
      ],
      solution: 'wallet',
      reaction: 'watch',
    }
    if (backup === 'name') {
      const paper = yield {
        step: 'receipt',
        question: 'Auf dem Kontoauszug stehen drei Buchungen. Welche hilft bei der Kontrolle?',
        line: 'Die Buchung finde ich. Solange unser Gerät auch offline ist.',
        speaker: 'staff',
        reaction: 'help',
        options: [
          ['app', 'BD Plus · 1,99 €'],
          ['receipt', 'BD Fahrkarte · 29,00 €'],
          ['latte', 'BD Bistro · 5,60 €'],
        ],
        solution: 'receipt',
      }
      return paper === 'receipt'
        ? {
            summary: 'Fahrkarte im Zug nachgeschlagen',
            line: 'Sie stehen im System. Es liegt nur gerade unter dem Sitz.',
            delay: 3,
            voice: 'staff',
          }
        : {
            summary: 'Ersatzbeleg ausgestellt',
            line: 'Für den Kaffee sind Sie schon mal auf der sicheren Seite.',
            delay: 6,
            voice: 'staff',
          }
    }
    const files: Option[] = this.shuffled<Option>(
      [
        ['return', 'Köln → Dortmund   ·   ' + ref],
        ['today', 'Dortmund → Köln   ·   ' + ref],
        ['old', 'Dortmund → Köln   ·   ' + (ref + 1)],
      ],
      'files',
    )
    const file = yield {
      step: 'files',
      question:
        backup === 'paper'
          ? 'Drei zerknitterte Ausdrucke. Was zeigst du vor?'
          : 'Drei gespeicherte Tickets. Welches passt?',
      clue: 'Hinfahrt nach Köln   ·   Auftrag ' + ref,
      options: files,
      solution: 'today',
      reaction: 'suspicious',
      progress: 0.3,
    }
    if (file !== 'today') {
      this.missed++
      const retry = yield {
        step: 'retry',
        question: 'Die Zugbegleiterin schüttelt den Kopf. Noch einmal suchen?',
        line:
          file === 'return'
            ? 'Das ist die Rückfahrt. Wollen wir schon umdrehen?'
            : 'Heute ist leider nicht gestern.',
        speaker: 'staff',
        options: [
          ['again', 'Hinfahrt ' + ref + ' nehmen'],
          ['staff', 'Prüfbeleg mitnehmen'],
        ],
        solution: 'again',
        reaction: 'disbelief',
      }
      if (retry === 'staff')
        return {
          summary: 'Mit Prüfbeleg weitergefahren',
          line: 'Die Fahrkarte können Sie nachreichen. Papier geht immer.',
          delay: 6,
          voice: 'staff',
        }
    }
    const pins = this.shuffled(['2', '4', '7', '9'], 'pins')
    const order = this.shuffled(pins, 'order').slice(0, 3)
    const accepted: string[] = []
    for (const next of order) {
      const digit = yield {
        step: 'code',
        question: 'Der Scanner streikt. Tippe den dreistelligen Prüfcode ab.',
        clue:
          'BD  ' +
          order.join(' ') +
          '     →     ' +
          accepted.concat(Array(3 - accepted.length).fill('·')).join(' '),
        layout: 'code',
        options: pins.map((n): Option => [byId('pin', Number(n)), n]),
        solution: 'pin-' + next,
        progress: 0.4 + 0.18 * accepted.length,
        reaction: 'watch',
      }
      if (digit !== 'pin-' + next) this.missed++
      accepted.push(next)
    }
    g.audio.play('ding')
    return this.missed
      ? {
          summary: 'Ticket von Hand kontrolliert',
          line: 'Ich habe die Nummer korrigiert. Dafür haben wir ja den Bleistift.',
          delay: 2,
          voice: 'staff',
        }
      : {
          summary: backup === 'paper' ? 'Papierticket gerettet' : 'Offline-Ticket vorgezeigt',
          line: 'Gültig! Ihren Akku dürfen Sie jetzt ausschalten.',
          delay: 0,
          voice: 'staff',
        }
  }

  private *signal(): Sequence {
    const g = this.game
    g.audio.play('brake')
    const verify = yield {
      step: 'stop',
      question: 'Die Anzeige meldet Köln. Draußen steht eine Kuh. Was prüfst du zuerst?',
      line: 'Endstation Köln. Bitte alle aussteigen.',
      speaker: 'pa',
      reaction: 'disbelief',
      options: [
        ['radio', 'Beim Personal nachfragen'],
        ['map', 'Streckenkarte öffnen'],
      ],
      solution: 'radio',
    }
    const size = 2 + this.value('group', 4)
    const dest = this.value('route', 2) ? 'Bonn' : 'Aachen'
    const second = yield {
      step: 'source',
      question: 'Der Zug steht vor einem Signal. Welche Meldung gilt jetzt?',
      clue:
        verify === 'map'
          ? 'GPS   ·   17 km bis Köln   ·   kein Bahnsteig'
          : 'Zugbegleitung   ·   Türen verriegelt',
      line: 'Wir stehen auf freier Strecke. Die Anzeige ist uns voraus.',
      speaker: 'driver',
      options: [
        ['display', 'Anzeige · Endstation'],
        ['driver', 'Lokführer · Hierbleiben'],
      ],
      solution: 'driver',
      reaction: 'stare',
    }
    if (second === 'display') this.missed++
    const arrange = yield {
      step: 'count',
      question:
        'Die Zugbegleitung sammelt Anschlusswünsche. Deine Gruppe zählt dich und ' +
        (size - 1) +
        ' weitere Personen.',
      clue: 'Weiterfahrt ab Köln   ·   ' + dest,
      line: 'Wer einen Anschluss hat, bitte die Hand heben. Pro Person nur eine.',
      speaker: 'staff',
      options: [size - 1, size, size + 1].map((n): Option => [String(n), String(n)]),
      layout: 'code',
      solution: String(size),
      progress: 0.38,
      reaction: 'help',
    }
    if (Number(arrange) !== size) this.missed++
    const train = yield {
      step: 'connection',
      question: 'Welchen Anschluss soll die Leitstelle für euch sichern?',
      clue: 'Gruppe   ·   ' + size + ' Personen   ·   ' + dest,
      options: this.shuffled<Option>(
        [
          ['Bonn', 'RE 5 · Bonn'],
          ['Aachen', 'RE 1 · Aachen'],
          ['none', 'Selbst umbuchen'],
        ],
        'service',
      ),
      solution: dest,
      progress: 0.7,
      reaction: 'watch',
    }
    g.sim.services.connections = train === dest && !this.missed
    g.audio.play('whistle')
    return g.sim.services.connections
      ? {
          summary: 'Anschluss für ' + size + ' Personen gesichert',
          line: 'Es geht weiter. Die Kuh hat uns durchgewinkt.',
          delay: 4,
          voice: 'driver',
        }
      : {
          summary: 'Gruppenticket auf den nächsten Zug umgebucht',
          line: 'Ihr Anschluss wartet am Gleis. Allerdings erst der nächste.',
          delay: 10,
          voice: 'staff',
          reaction: 'watch',
        }
  }

  private *coffee(): Sequence {
    const g = this.game
    const order = this.value('drink', 2) === 0 ? 'Café Crème' : 'Espresso'
    const small = order === 'Espresso'
    const prep = yield {
      step: 'brewer',
      question: 'Der Automat nimmt Geld, gibt aber nichts aus. Eine Mitreisende kennt den Trick.',
      line: 'Die Pumpe geht. Sie müssen nur rechtzeitig wieder aufhören.',
      reaction: 'help',
      options: [
        ['hand', 'Handbetrieb wählen'],
        ['trade', 'Im Abteil tauschen'],
      ],
      solution: 'hand',
    }
    if (prep === 'trade') {
      const milk = this.value('milk', 2) === 1
      const choice = yield {
        step: 'trade',
        question: 'Ein Fahrgast bietet dir seine Thermoskanne an. Was gibst du dafür her?',
        line: milk
          ? 'Ich hätte gern etwas für meinen schwarzen Kaffee.'
          : 'Ich brauche etwas Süßes. Die Durchsagen sind schon bitter genug.',
        clue: milk ? 'Gesucht   ·   Kaffeeweißer' : 'Gesucht   ·   etwas Süßes',
        options: [
          ['salt', 'Salzstange'],
          ['milk', 'Kondensmilch'],
          ['cookie', 'Butterkeks'],
        ],
        solution: milk ? 'milk' : 'cookie',
        reaction: 'help',
      }
      return choice === (milk ? 'milk' : 'cookie')
        ? {
            summary: 'Kaffee aus der Thermoskanne ertauscht',
            line: 'Prost. Der ist noch von Mittwoch.',
            delay: 0,
          }
        : {
            summary: 'Mit Leitungswasser weitergefahren',
            line: 'Den Kaffee behalte ich. Die Tasse können Sie haben.',
            delay: 1,
            reaction: 'disbelief',
          }
    }
    const low = small ? 0.245 : 0.58,
      high = small ? 0.48 : 0.83
    for (let attempt = 0; attempt < 2; attempt++) {
      const start = yield {
        step: 'pump',
        question: attempt
          ? 'Der erste Versuch ging daneben. Noch eine Tasse?'
          : 'Die grüne Zone zeigt die richtige Menge. Der Hebel klemmt.',
        clue: order + '   ·   ' + (small ? 'kleine' : 'große') + ' Tasse',
        options: [
          ['open', 'Ventil öffnen'],
          ['refund', 'Geld zurückfordern'],
        ],
        solution: 'open',
        reaction: attempt ? 'disbelief' : 'watch',
      }
      if (start === 'refund')
        return {
          summary: 'Gutschein statt Kaffee',
          line: 'Ihr Gutschein gilt an jedem funktionierenden Automaten.',
          voice: 'staff',
          delay: 2,
        }
      const valve = yield {
        step: 'pour',
        question: 'Schließe das Ventil im grünen Bereich.',
        gauge: { low, high, label: order },
        options: [['close', 'Ventil schließen']],
        solution: 'close',
        reaction: 'stare',
      }
      if (valve === 'close' && this.meter >= low && this.meter <= high) {
        g.audio.play('ding')
        return {
          summary: order + ' von Hand gezapft',
          line: 'Sie sind eingestellt. Die Frühschicht beginnt um vier.',
          delay: attempt,
        }
      }
      g.audio.play('coffee')
    }
    return {
      summary: 'Kaffee aufgewischt',
      line: 'Zum ersten Mal seit Wochen ist hier feucht gewischt worden.',
      voice: 'staff',
      delay: 3,
      reaction: 'disbelief',
    }
  }

  private *noise(): Sequence {
    const g = this.game
    g.sim.services.quiet = false
    const approach = yield {
      step: 'speaker',
      question: 'Im Ruhebereich läuft eine Sprachnachricht auf voller Lautstärke.',
      line: 'Ich bin jetzt im Ruhebereich! Ja, ich kann ganz schlecht reden!',
      reaction: 'stare',
      options: [
        ['ask', 'In einer Pause ansprechen'],
        ['pair', 'Kopfhörer anbieten'],
        ['move', 'Abteil wechseln'],
      ],
      solution: 'ask',
    }
    if (approach === 'move') {
      const spot = yield {
        step: 'move',
        question: 'Die Schilder zeigen verschiedene Bereiche. Wohin setzt du dich?',
        clue: 'Wagen 3   ·   Familien   /   Wagen 4   ·   Ruhe',
        options: [
          ['family', 'Wagen 3'],
          ['quiet', 'Wagen 4'],
        ],
        solution: 'quiet',
        reaction: 'watch',
      }
      g.sim.services.quiet = spot === 'quiet'
      return spot === 'quiet'
        ? {
            summary: 'Im nächsten Ruhebereich untergekommen',
            line: 'Pscht. Hier wird wirklich geschlafen.',
            delay: 1,
            seat: true,
            reaction: 'idle',
          }
        : {
            summary: 'Im Familienwagen gelandet',
            line: 'Papa, wann sind wir endlich da?',
            delay: 2,
            seat: true,
            reaction: 'disbelief',
          }
    }
    if (approach === 'ask') {
      for (let attempt = 0; attempt < 2; attempt++) {
        yield {
          step: 'beat',
          question: attempt
            ? 'Noch einmal. Sprich, wenn der Pegel links im Grün ist.'
            : 'Warte auf eine Sprechpause im grünen Bereich.',
          gauge: { low: 0, high: 0.27, label: 'Lautstärke' },
          options: [['psst', 'Leise „Psst!“ sagen']],
          solution: 'psst',
          reaction: 'stare',
          line: attempt ? 'Was? Sie müssen lauter sprechen!' : undefined,
        }
        if (this.meter <= 0.27) {
          g.sim.services.quiet = true
          return {
            summary: 'Ruhe mit einem „Psst!“ wiederhergestellt',
            line: 'Ach so. Ich dachte, hier ist das Funkloch.',
            delay: attempt,
            reaction: 'idle',
          }
        }
      }
    }
    const code = 10 + this.value('bluetooth', 80)
    const link = yield {
      step: 'pair',
      question: 'Verbinde die Leihkopfhörer mit dem richtigen Gerät.',
      clue: 'Aufkleber   ·   BD Sound ' + code,
      options: this.shuffled<Option>(
        [
          ['train', 'BD Bordfunk'],
          ['headset', 'BD Sound ' + code],
          ['wrong', 'BD Sound ' + (code + 1)],
        ],
        'pair',
      ),
      solution: 'headset',
      reaction: 'help',
    }
    g.audio.play('phone')
    g.sim.services.quiet = true
    return link === 'headset'
      ? {
          summary: 'Kopfhörer erfolgreich gekoppelt',
          line: 'Können Sie auch die Ansagen auf lautlos stellen?',
          delay: 0,
          reaction: 'idle',
        }
      : {
          summary: 'Die Zugbegleitung hat den Lautsprecher abgestellt',
          line: 'Danke für Ihren Beitrag zum Bordfunk.',
          voice: 'staff',
          delay: 3,
          reaction: 'disbelief',
        }
  }

  private *baggage(): Sequence {
    const luggage = this.shuffled(['Bonn', 'Essen', 'Köln'], 'cases')
    const tags = [23, 42, 61].map((n) => n + this.value('tag', 7))
    const method = yield {
      step: 'cases',
      question: 'Drei Koffer rollen durch den Gang. Auf allen steht „Müller“.',
      line: 'Der blaue gehört mir. Also, einer von den blauen.',
      reaction: 'disbelief',
      options: [
        ['sort', 'Gepäckscheine zuordnen'],
        ['lost', 'Zum Fundbüro bringen'],
      ],
      solution: 'sort',
    }
    if (method === 'lost') {
      const desk = yield {
        step: 'lost',
        question: 'Welchen Beleg braucht das Fundbüro für alle drei Koffer?',
        clue: 'Formular   ·   3 Fundstücke',
        options: [
          ['all', 'Alle drei Nummern notieren'],
          ['name', 'Nur „Müller“ eintragen'],
        ],
        solution: 'all',
        reaction: 'help',
      }
      return {
        summary: 'Koffer beim Fundbüro abgegeben',
        line:
          desk === 'all'
            ? 'Alles klar. Und wie heißt der vierte Koffer?'
            : 'Im System stehen schon 42 Müller.',
        delay: desk === 'all' ? 4 : 8,
        voice: 'staff',
      }
    }
    const remaining = this.shuffled([0, 1, 2], 'line')
    const tickets = this.shuffled([0, 1, 2], 'order')
    for (let i = 0; i < 3; i++) {
      const n = tickets[i]
      const picked = yield {
        step: 'match',
        question: 'Wem gehört Gepäckschein ' + tags[n] + '? Vergleiche das Reiseziel mit dem Anhänger.',
        clue: 'Nr. ' + tags[n] + '   →   ' + luggage[n] + '   ·   ' + (i + 1) + ' / 3',
        options: remaining.map((k): Option => [byId('case', k), 'Müller · ' + luggage[k]]),
        solution: byId('case', n),
        reaction: 'watch',
        progress: i / 3,
      }
      if (picked !== byId('case', n)) {
        this.missed++
        this.game.say('Das ist mein Koffer. Aber das ist nicht meine Unterwäsche.', 'passenger', 3)
      }
      remaining.splice(remaining.indexOf(n), 1)
    }
    return this.missed
      ? {
          summary: 'Koffertausch mit Nachsortierung',
          line: 'Wir haben das geklärt. Der Koffer fährt jetzt allein zurück.',
          delay: 3 * this.missed,
          voice: 'staff',
        }
      : {
          summary: 'Drei Koffer, drei glückliche Müllers',
          line: 'Vielen Dank. Meine Frau heißt übrigens auch Müller.',
          delay: 0,
        }
  }

  private *bike(): Sequence {
    const bikes = ['Rot · Korb', 'Gelb · Kindersitz', 'Grün · Rennrad']
    const order = this.shuffled([0, 1, 2], 'hooks')
    const colors = ['Rot', 'Gelb', 'Grün']
    const intro = yield {
      step: 'rack',
      question: 'Drei Fahrräder versperren den Gang. Jeder Haken hat seine eigene Vorschrift.',
      line: 'Die Räder haben alle eine Reservierung. Wir leider nicht.',
      reaction: 'disbelief',
      options: [
        ['rack', 'Räder selbst einhängen'],
        ['crew', 'Personal holen'],
      ],
      solution: 'rack',
    }
    if (intro === 'crew') {
      const paperwork = yield {
        step: 'forms',
        question: 'Die Zugbegleitung braucht die Zahl der Räder. Gezählt werden laut Formular alle Reifen.',
        line: 'Wir rechnen hier in rollenden Einheiten.',
        speaker: 'staff',
        options: [
          ['three', '3'],
          ['six', '6'],
          ['nine', '9'],
        ],
        solution: 'six',
        layout: 'code',
        reaction: 'help',
      }
      return {
        summary: 'Fahrräder vom Personal verstaut',
        line:
          paperwork === 'six'
            ? 'Sechs Reifen. Damit sind Sie jetzt eine Reisegruppe.'
            : 'Dann zählen wir lieber noch mal zusammen.',
        delay: paperwork === 'six' ? 3 : 7,
        voice: 'staff',
      }
    }
    const available = [0, 1, 2]
    for (let i = 0; i < 3; i++) {
      const n = order[i]
      const hook = yield {
        step: 'hook',
        question: 'Haken ' + (i + 1) + ' von 3. Welches Rad passt hierhin?',
        clue:
          i === 2
            ? 'Noch ein Platz frei.'
            : colors[order[1]] + ' in die Mitte. ' + colors[order[0]] + ' vor ' + colors[order[2]] + '.',
        options: available.map((k): Option => [byId('bike', k), bikes[k]]),
        layout: 'items',
        solution: byId('bike', n),
        reaction: 'watch',
        progress: i / 3,
      }
      if (hook !== byId('bike', n)) {
        this.missed++
        yield {
          step: 'unhook',
          question: 'Die Lenker stoßen zusammen. Welches Rad gehört auf Haken ' + (i + 1) + '?',
          clue: 'Hinweis   ·   ' + colors[n] + ' passt hier.',
          options: [[byId('bike', n), bikes[n]]],
          solution: byId('bike', n),
          reaction: 'disbelief',
          progress: i / 3,
        }
      }
      available.splice(available.indexOf(n), 1)
      this.game.audio.play('step')
    }
    return {
      summary: 'Fahrradabteil sortiert',
      line: 'Der Gang ist frei. Jetzt fehlt nur noch mein Schlüssel.',
      delay: this.missed * 2,
    }
  }
}
