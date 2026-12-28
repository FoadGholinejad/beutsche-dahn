import type { Journey } from './journey.ts'
import type { Track } from './world.ts'
import { draw, formatTime } from './systems.ts'

interface Question {
  text: string
  answers: string[]
  right: number
  reply: string
  expires: number
}

// Travellers ask about the current transfer while everyone is on the move.
// They never block movement or change a selected route. Helping the group
// board faster is applied to the incident's delay when it resolves.
export class Companions {
  message: Question | null = null
  private asked = new Set<Track>()
  private start = 0
  private credit = 0
  saved = 0
  begin(distance: number) {
    this.message = null
    this.start = distance
  }
  update(g: Journey, track: Track, approach: boolean) {
    if (!approach || g.elapsed >= (this.message?.expires ?? Infinity)) this.message = null
    if (!approach || this.asked.has(track) || g.phone || g.stats.distance - this.start < 14) return
    this.asked.add(track)
    const w = g.world
    const stage = this.asked.size
    const seed = (key: string) => draw(g.seed, 'companions/' + stage + '/' + key)
    const other = [4, 6, 7].filter((n) => n !== track)[seed('other') < 0.5 ? 0 : 1]
    const options = [
      [
        'Unsere App zeigt nur „heute“. Wann fahren wir mit Verspätung?',
        formatTime(g.sim.leaveAt),
        formatTime(g.sim.leaveAt + 5),
        'Super. Die Uhr auf dem Bahnsteig geht noch von gestern.',
      ],
      [
        'Ich steh bei den Waffeln. Zu welchem Gleis muss ich jetzt?',
        'Gleis ' + track,
        'Gleis ' + other,
        'Danke! Ich bringe Waffeln für alle mit.',
      ],
      [
        'Der Schaffner fragt, zu welchem Zug wir gehören.',
        '' + w.trainName,
        w.trainName === 'RE 1' ? 'RE 6' : 'RE 1',
        'Er hat uns alle auf eine Liste gesetzt. Mit Bleistift.',
      ],
    ]
    const index = (stage - 1 + Math.floor(draw(g.seed, 'chat-order') * 3)) % 3
    const [text, answer, wrong, reply] = options[index]
    const right = seed('side') < 0.5 ? 0 : 1
    this.message = {
      text,
      answers: right ? [wrong, answer] : [answer, wrong],
      right,
      reply,
      expires: g.elapsed + 13,
    }
    g.audio.play('phone')
  }
  answer(g: Journey, choice: number) {
    const m = this.message
    if (!m || !m.answers[choice]) return
    this.message = null
    if (choice === m.right) {
      this.credit = 1
      g.notify('Reisegruppe · 1 min gespart', m.reply, 4)
    } else {
      g.notify(
        'Reisegruppe',
        'Der Schaffner sagt „' + m.answers[m.right] + '“. Wir fragen sicherheitshalber noch jemanden.',
        4,
      )
    }
  }
  redeem() {
    const n = this.credit
    this.saved += n
    this.credit = 0
    return n
  }
}
