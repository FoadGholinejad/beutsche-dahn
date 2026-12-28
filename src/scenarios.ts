import type { Track } from './world.ts'
import type { RideId } from './onboard.ts'
import { draw } from './systems.ts'

export const stationStories = {
  earlyExit: 'Abfahrt vor der Abfahrt',
  wrongSign: 'Hamm oder Köln?',
  liftOut: 'Aufzug außer Betrieb',
  paper: 'Ein Ticket für das Ticket',
  sick: 'Lokführer krank',
  works: 'Bauarbeiten am Aufgang',
  busFull: 'Ersatzverkehr voll besetzt',
  shortTrain: 'Vier Wagen zu wenig',
  split: 'Zugteilung in Hamm',
  upgrade: 'Ein ICE fürs Nahverkehrsticket',
  shut: 'Einstieg geschlossen',
  detour: 'Umstieg wider Willen',
}
export type StationId = keyof typeof stationStories
export type ScenarioId = StationId | RideId
const setup = ['earlyExit', 'wrongSign', 'liftOut', 'paper'] as const
const escalation = ['sick', 'works', 'busFull', 'shortTrain'] as const
const boarding = ['split', 'upgrade', 'shut'] as const
export const rideIds: RideId[] = ['ticket', 'reservation', 'noise', 'coffee', 'signal', 'baggage', 'bike']
export const tracks: Track[] = [4, 6, 7]
export interface Plan {
  route: Track[]
  setup: (typeof setup)[number]
  escalation: (typeof escalation)[number]
  boarding: (typeof boarding)[number]
  ride: RideId[]
  detour: boolean
}
export function planJourney(seed: string, force?: ScenarioId): Plan {
  function pick<T>(name: string, list: readonly T[]): T {
    const override = list.find((i) => i === force)
    return override ?? list[Math.floor(draw(seed, 'scenario/' + name) * list.length)]
  }
  const route = tracks.slice().sort((a, b) => draw(seed, 'track/' + a) - draw(seed, 'track/' + b))
  const first = pick('carriage', rideIds)
  const detour = force === 'detour' || (!force && draw(seed, 'detour') < 0.23)
  return {
    route,
    setup: pick('setup', setup),
    escalation: pick('escalation', escalation),
    boarding: pick('boarding', boarding),
    ride: detour
      ? [first]
      : [
          first,
          pick(
            'later',
            rideIds.filter((id) => id !== first),
          ),
        ],
    detour,
  }
}
