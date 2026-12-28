export type Reaction =
  'idle' | 'suspicious' | 'watch' | 'stare' | 'disbelief' | 'applause' | 'cheer' | 'help' | 'frozen'
export type Employee = 'idle' | 'coffee' | 'cake' | 'cancel' | 'help' | 'off'
export type Track = 4 | 6 | 7
export type LineState = {
  visible: boolean
  x: number
  door: number
  name: string
  destination: string
  status: string
  delay: number
}
const line = (name: string, destination: string): LineState => ({
  visible: false,
  x: 0,
  door: 0,
  name,
  destination,
  status: 'Bereitstellung',
  delay: 0,
})
export interface WorldFrame {
  network: boolean
  lines: Record<Track, LineState>
  crowdGoal: Track | 0
  staffPoint: { x: number; z: number } | null
  closedEast: Track | 0
  brokenLift: Track | 0
  split: Track | 0
  onboard?: {
    kind: 'reservation' | 'ticket' | 'signal' | 'coffee' | 'noise' | 'baggage' | 'bike'
    step: string
    seconds: number
    progress: number
    solved: boolean
  }
  prop: string
  inspector: number
  menu?: boolean
  reading?: boolean
  connection?: string
  extra?: 'pigeons' | 'luggage' | null
  time: number
  trainX: number
  door: number
  ghost: boolean
  trainVisible: boolean
  road: boolean
  elevator: number
  swiss: boolean
  renovation: number
  season: 'summer' | 'spring' | 'autumn' | 'winter'
  flicker: number
  punctual: boolean
  platform: number
  clock: string
  departure: string
  delay: number
  station: string
  destination: string
  cancelled: boolean
  trainName: string
  travel: boolean
  travelTime: number
  player: {
    x: number
    y: number
    z: number
    yaw: number
    speed: number
    seated: boolean
    seatBlend?: number
    age: number
    visible: boolean
  }
  crowd: 'normal' | 'empty' | 'forty' | 'sparse'
  reaction: Reaction
  reactionTime: number
  employee: Employee
  employeeTime: number
  vehicle: 'bus' | 'taxi' | 'none'
  vehicleX: number
  age: number
}
export function makeWorld(): WorldFrame {
  return {
    network: false,
    lines: { 4: line('RE 1', 'Köln Hbf'), 6: line('RE 6', 'Düsseldorf Hbf'), 7: line('IC 218', 'Hamm') },
    crowdGoal: 0,
    staffPoint: null,
    closedEast: 0,
    brokenLift: 0,
    split: 0,
    prop: '',
    inspector: 0,
    time: 0,
    trainX: 0,
    door: 1,
    ghost: false,
    trainVisible: true,
    road: false,
    elevator: 0,
    swiss: false,
    renovation: 0,
    season: 'summer',
    flicker: 0,
    punctual: false,
    platform: 4,
    clock: '15:42',
    departure: '15:45',
    delay: 12,
    station: 'Dortmund Hbf',
    destination: 'Köln Hbf',
    cancelled: false,
    trainName: 'RE 1',
    travel: false,
    travelTime: 0,
    player: { x: 1.75, y: 0, z: 3.85, yaw: 0.55, speed: 0, seated: false, age: 0, visible: true },
    crowd: 'normal',
    reaction: 'idle',
    reactionTime: 0,
    employee: 'idle',
    employeeTime: 0,
    vehicle: 'none',
    vehicleX: 0,
    age: 0,
  }
}
