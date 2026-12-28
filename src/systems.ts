import type { WorldFrame } from './world.ts'

export const tiers = {
  uncommon: { label: 'Ungewöhnlich', odds: 20, color: '#58d8ac' },
  rare: { label: 'Selten', odds: 100, color: '#7fc6ff' },
  epic: { label: 'Episch', odds: 500, color: '#cca8ff' },
  legendary: { label: 'Legendär', odds: 1000, color: '#ffce55' },
  mythical: { label: 'Mythisch', odds: 10000, color: '#ff9485' },
} as const
export type Tier = keyof typeof tiers
export type Secret = { name: string; tier: Tier; achievement: string; odds?: number }
export const secrets = {
  luggage: { name: 'Der Koffer auf Reisen', tier: 'uncommon', achievement: 'Freie Fahrt fürs Gepäck' },
  pigeons: { name: 'Die Bahnsteigaufsicht', tier: 'rare', achievement: 'Fliegendes Personal' },
  perfect: { name: 'Die unmögliche Reise', tier: 'legendary', achievement: 'Das achte Weltwunder' },
  early: { name: 'Fünf Minuten zu früh', tier: 'epic', achievement: 'Pünktlich verspätet' },
  honest: { name: 'Die ehrliche Durchsage', tier: 'legendary', achievement: 'Endlich Klartext' },
  apocalypse: { name: 'Die Apokalypse', tier: 'mythical', achievement: 'Das Ende ist nah' },
  bus: {
    name: 'Ersatzverkehr für den Ersatzverkehr',
    tier: 'epic',
    achievement: 'Vierzig auf einen Streich',
  },
  driver: { name: 'Der legendäre Lokführer', tier: 'legendary', achievement: 'Es gibt noch Hoffnung' },
  birthday: { name: 'Der Geburtstag', tier: 'legendary', achievement: 'Ein Jahr am Gleis' },
  ghost: { name: 'Der Geisterzug', tier: 'mythical', odds: 5000, achievement: 'Nächster Halt: Nirgendwo' },
  compensation: { name: 'Die Entschädigung', tier: 'legendary', achievement: 'Drei Cent fürs Warten' },
  swiss: { name: 'Das Paralleluniversum', tier: 'mythical', achievement: 'Einmal Schweiz und zurück' },
  platforms: { name: 'Der unendliche Gleiswechsel', tier: 'legendary', achievement: 'Hin und wieder zurück' },
  retirement: { name: 'Die Rente', tier: 'mythical', achievement: 'Endstation Ruhestand' },
} as const satisfies Record<string, Secret>
export type EventId = keyof typeof secrets
export const ids = Object.keys(secrets) as EventId[]
export function odds(id: EventId) {
  const event: Secret = secrets[id]
  return event.odds ?? tiers[event.tier].odds
}

// Independent deterministic streams. Adding a new passenger, cue or event cannot
// shift the draws for existing events. Never consult a render clock or Math.random.
export function draw(seed: string, stream: string) {
  let n = 2166136261
  for (const c of seed + '|' + stream) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function selectRare(seed: string, eligible: readonly EventId[] = ids) {
  const passed = eligible.filter((id) => draw(seed, 'roll/' + id) < 1 / odds(id))
  // Only a single event can own the stage. Weight collisions in favour of
  // the harder-to-find stories, without rerolling discarded candidates.
  let axis = draw(seed, 'priority') * passed.reduce((sum, id) => sum + odds(id), 0)
  return passed.find((id) => (axis -= odds(id)) < 0) ?? null
}

export type Services = {
  wifi: boolean
  toilets: boolean
  seats: boolean
  quiet: boolean
  connections: boolean
}
export function formatTime(mins: number) {
  const t = ((Math.floor(mins + 1e-6) % 1440) + 1440) % 1440
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
}
export class TrainSimulation {
  scheduled = 15 * 60 + 45
  duration = 74
  minute = this.scheduled - 3
  delay = 0
  approachAt = 0
  leaveAt = 0
  services: Services
  constructor(seed: string, w: WorldFrame) {
    this.delay = 3 + Math.floor(draw(seed, 'delay') * 18)
    this.services = {
      wifi: draw(seed, 'wifi') < 0.45,
      toilets: draw(seed, 'wc') < 0.6,
      seats: draw(seed, 'seats') < 0.6,
      quiet: draw(seed, 'quiet') < 0.65,
      connections: draw(seed, 'connections') < 0.4,
    }
    this.reschedule(w, this.delay)
  }
  reschedule(w: WorldFrame, delay: number, lead = 1) {
    this.delay = w.delay = delay
    this.leaveAt = this.scheduled + delay
    this.approachAt = this.leaveAt - lead
    w.departure = formatTime(this.scheduled)
    this.setClock(w, this.minute)
  }
  setClock(w: WorldFrame, at: number) {
    this.minute = at
    w.clock = formatTime(at)
  }
  get arrival() {
    return this.scheduled + this.duration
  }
  get actualArrival() {
    return this.arrival + this.delay
  }
}

export type Mode = 'normal' | 'replay' | 'test' | 'practice'
export interface JourneyStats {
  seed: string
  delay: number
  distance: number
  seconds: number
  boarded: boolean
  result: 'waiting' | 'arrived' | 'cancelled' | 'missed' | 'taxi' | 'bus' | 'diverted'
}
export type Memory = JourneyStats & { journey: number; date: string }
export interface Profile {
  journeys: number
  arrived: number
  minutes: number
  distance: number
  discoveries: Partial<Record<EventId, Memory>>
}
export const saveKey = 'beutsche-dahn:journeys:v1'
export const blankProfile = (): Profile => ({
  journeys: 0,
  arrived: 0,
  minutes: 0,
  distance: 0,
  discoveries: {},
})
const num = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e12 ? n : 0
function decode(raw: string | null): Profile | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw)
    if (!data || typeof data.discoveries !== 'object' || !data.discoveries) return null
    const safe = blankProfile()
    for (const key of ['journeys', 'arrived', 'minutes', 'distance'] as const) safe[key] = num(data[key])
    for (const id of ids) {
      const m = data.discoveries[id]
      if (m && typeof m.seed === 'string' && /^[a-zA-Z0-9-]{1,32}$/.test(m.seed)) {
        safe.discoveries[id] = {
          seed: m.seed,
          delay: num(m.delay),
          distance: num(m.distance),
          seconds: num(m.seconds),
          boarded: m.boarded === true,
          journey: num(m.journey),
          date: typeof m.date === 'string' ? m.date.slice(0, 10) : '',
          result: ['arrived', 'taxi', 'missed', 'cancelled'].includes(m.result) ? m.result : 'waiting',
        }
      }
    }
    return safe
  } catch {
    return null
  }
}

// Only durable results are written. No active scene, timers or event locks can
// survive leaving a journey. A failed write keeps play available in memory.
export class Journal {
  profile = blankProfile()
  persistent = true
  private storage?: Pick<Storage, 'getItem' | 'setItem'>
  constructor(store?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = store ?? window.localStorage
      this.profile =
        decode(this.storage.getItem(saveKey)) ??
        decode(this.storage.getItem(saveKey + ':backup')) ??
        blankProfile()
    } catch {
      this.persistent = false
    }
  }
  private persist() {
    try {
      if (!this.storage) return
      const json = JSON.stringify(this.profile)
      this.storage.setItem(saveKey, json)
      this.storage.setItem(saveKey + ':backup', json)
      this.persistent = true
    } catch {
      this.persistent = false
    }
  }
  discover(id: EventId, stats: JourneyStats, mode: Mode) {
    if (mode !== 'normal' || this.profile.discoveries[id]) return
    this.profile.discoveries[id] = {
      ...stats,
      journey: this.profile.journeys + 1,
      date: new Date().toISOString().slice(0, 10),
    }
    this.persist()
  }
  finish(stats: JourneyStats, id: EventId | null, mode: Mode) {
    if (mode !== 'normal') return
    const p = this.profile
    p.journeys++
    if (stats.result === 'arrived' || stats.result === 'taxi' || stats.result === 'bus') p.arrived++
    p.minutes += Math.max(0, stats.delay)
    p.distance += Math.round(stats.distance)
    const memory = id && p.discoveries[id]
    if (memory?.seed === stats.seed) Object.assign(memory, stats, { journey: p.journeys })
    this.persist()
  }
}
