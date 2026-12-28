import { makeWorld } from './world.ts'
import type { WorldFrame } from './world.ts'
import { draw, TrainSimulation, formatTime } from './systems.ts'
import { EventDirector } from './EventDirector.ts'
import type { ScenarioId } from './scenarios.ts'
import type { Track } from './world.ts'
import { networkHeight, networkWalkable, networkClear, networkRoute, trackZ } from './navigation.ts'
import type { EventId, Journal, JourneyStats, Mode } from './systems.ts'
import { RareEventManager } from './RareEventManager.ts'
import type { SoundEffect } from './audio.ts'
import { clearPath, walkable, walkRoute } from './walking.ts'

export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const smooth = (x: number) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export type Shot =
  | 'platform'
  | 'train'
  | 'speaker'
  | 'board'
  | 'worker'
  | 'cake'
  | 'driver'
  | 'bench'
  | 'lift'
  | 'swiss'
  | 'window'
  | 'interior'
  | 'seat'
  | 'wide'
  | 'road'
  | 'watch'
  | 'birds'
  | 'bag'
  | 'fog'
  | 'arrival'
export type Voice = 'pa' | 'driver' | 'passenger' | 'staff'
export type Phase =
  'wait' | 'approach' | 'ready' | 'board' | 'depart' | 'ride' | 'arrive' | 'alight' | 'exit' | 'taxi' | 'done'
export type Action = 'sit' | 'stand' | 'lift' | 'board' | 'taxi'
export type KeyInput = { x: number; z: number; run: boolean }
export const still = { x: 0, z: 0, run: false }
export interface Sound {
  say(text: string, voice: Voice): void
  play(sound: SoundEffect): void
}
const bench = { x: -5, z: 5 }
const lift = { x: 8, z: 6.25 }
const entry = { x: 0, z: 0.83 }
const rear = { x: -12, z: 0.83 }
const taxi = { x: 0, z: 0.77 }
type Point = { x: number; z: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const blankInput = () => ({ x: 0, z: 0, yaw: 0 })

export class Journey {
  world: WorldFrame = makeWorld()
  sim: TrainSimulation
  director: EventDirector | null = null
  private baseZ = 0
  rare: RareEventManager
  phase: Phase = 'wait'
  phaseTime = 0
  elapsed = 0
  wait = 6
  dwell = 35
  shot: Shot = 'platform'
  caption: { text: string; voice: Voice; until: number } | null = null
  phone: { heading: string; text: string; until: number } | null = null
  silent = false
  fade = 0
  fog = 0
  motion = 0
  locked = false
  inLift = -1
  stats: JourneyStats
  found: EventId | null = null
  target: (Point & { action?: Action }) | null = null
  private start = blankInput()
  private phaseStart = 0
  private doorX = 0
  private step = 0
  private lastPos = 0
  private exitDoor = 0
  private readyStart = 0
  private startMinute = 0
  private liftStart = blankInput()
  private completed = false
  private introAnnounced = false
  private used = new Set<string>()
  private seatStart = -1
  get connection() {
    return formatTime(this.sim.actualArrival + (this.sim.services.connections ? 9 : -3))
  }
  get rideDuration() {
    return this.rare.id === 'perfect' ? 19 : 12.5
  }
  get seatAvailable() {
    return (
      this.phase === 'ride' &&
      this.sim.services.seats &&
      this.seatStart < 0 &&
      this.phaseTime < this.rideDuration - 2.5
    )
  }
  takeSeat() {
    if (this.seatAvailable) this.seatStart = this.phaseTime
  }
  checkConnections() {
    if (this.phase !== 'ride') return
    const s = this.sim
    if (!s.services.wifi) {
      this.notify('BD-WLAN', 'Keine Verbindung. Die Live-Auskunft ist derzeit nicht verfügbar.', 3)
      return
    }
    this.notify(
      'BD-WLAN · Reiseplan',
      'Köln Hbf  ·  ' +
        this.world.clock +
        ' Uhr\nRE 5 nach Bonn  ·  ' +
        this.connection +
        '  ·  Gl. 8\n' +
        (s.services.connections ? 'Umstieg gesichert · 9 Minuten Zeit' : 'Anschluss wird nicht erreicht.'),
      4.5,
    )
  }
  readonly seed: string
  readonly mode: Mode
  readonly journal: Journal
  readonly audio: Sound
  constructor(
    seed: string,
    mode: Mode,
    journal: Journal,
    audio: Sound,
    forced?: EventId,
    scenario?: ScenarioId,
  ) {
    this.seed = seed
    this.mode = mode
    this.journal = journal
    this.audio = audio
    this.sim = new TrainSimulation(seed, this.world)
    this.stats = { seed, delay: 0, seconds: 0, boarded: false, result: 'waiting', distance: 0 }
    this.wait = 5.8 + draw(seed, 'wait') * 3.1
    this.world.trainVisible = false
    this.world.door = 0
    this.world.trainX = -34
    this.world.player.yaw = Math.PI * 0.85
    this.rare = new RareEventManager(
      seed,
      mode === 'practice' ? null : mode === 'normal' ? undefined : forced,
    )
    this.rare.setup(this)
    if (!this.rare.id) this.director = new EventDirector(this, mode === 'practice' ? scenario : undefined)
    this.startMinute = this.sim.minute
  }
  get preview() {
    return this.mode === 'replay' || this.mode === 'test'
  }
  get rushing() {
    return this.phase === 'ready' && this.rare.id === 'driver' && !this.rare.started && this.elapsed > 0.58
  }
  runForTrain() {
    if (this.rushing) this.go(entry.x, entry.z)
  }
  get open() {
    return this.phase === 'ready' && this.world.door > 0.94 && this.rare.canBoard(this)
  }
  get canWalk() {
    return !this.locked && this.inLift < 0 && ['wait', 'approach', 'ready'].includes(this.phase)
  }
  get door() {
    return Math.abs(this.world.player.x + 12) < Math.abs(this.world.player.x) ? rear : entry
  }
  get nearby(): Action | null {
    if (this.world.network) return null
    const p = this.world.player
    if (!this.canWalk) return null
    if (p.seated) return 'stand'
    if (this.open && distance(p, this.door) < 1.56) return 'board'
    if (this.world.vehicle === 'taxi' && this.world.vehicleX === 0 && distance(p, taxi) < 1.7) return 'taxi'
    if (distance(p, bench) < 1.85) return 'sit'
    if (distance(p, lift) < 1.9) return 'lift'
    return null
  }
  once(key: string, at: number, fn: () => void, time = this.elapsed) {
    if (time >= at && !this.used.has(key)) {
      this.used.add(key)
      fn()
    }
  }
  say(text: string, voice: Voice = 'pa', seconds = 4) {
    this.caption = { text, voice, until: this.elapsed + seconds }
    this.audio.say(text, voice)
  }
  notify(heading: string, text: string, seconds = 4) {
    this.phone = { heading, text, until: this.elapsed + seconds }
    this.audio.play('phone')
  }
  discover() {
    if (!this.rare.id || this.found) return
    this.found = this.rare.id
    this.stats.delay = this.sim.delay
    this.journal.discover(this.found, this.stats, this.mode)
  }
  finish(result: JourneyStats['result']) {
    if (this.completed) return
    this.completed = true
    this.phase = 'done'
    this.stats.result = result
    this.stats.delay = this.sim.delay
    this.stats.seconds = this.elapsed
    this.journal.finish(this.stats, this.found, this.mode)
  }
  private route: Point[] = []
  get waypoints() {
    return this.target ? this.route : []
  }
  go(x: number, z: number, action?: Action) {
    if (!this.canWalk) return
    if (this.world.player.seated) this.act('stand')
    this.route = this.world.network
      ? networkRoute(this.world.player, x, z, this.world.closedEast)
      : walkRoute(this.world.player, x, z)
    const end = this.route.at(-1)
    this.target = end ? { ...end, action } : null
  }
  seek(action: Action) {
    if (this.world.network) return
    if (action === 'stand' || (this.nearby === action && (action === 'board' || action === 'taxi'))) {
      this.act(action)
      return
    }
    const loc =
      action === 'sit' ? { x: -5, z: 5.86 } : action === 'lift' ? lift : action === 'taxi' ? taxi : this.door
    this.go(loc.x, loc.z, action)
  }
  interact() {
    if (this.director) {
      this.director.choose(this.director.selected)
      return
    }
    if (this.world.network) {
      this.rare.follow(this)
      return
    }
    if (this.rushing) this.runForTrain()
    else if (this.nearby) this.seek(this.nearby)
    else if (this.open) this.seek('board')
    else if (this.world.vehicle === 'taxi') this.seek('taxi')
  }
  private act(action: Action) {
    if (!this.canWalk) return
    this.target = null
    const p = this.world.player
    p.speed = 0
    if (action === 'stand' && p.seated) {
      Object.assign(p, { ...bench, z: 5.85, seated: false, yaw: 0 })
      return
    }
    if (action !== this.nearby) return
    if (action === 'sit') {
      Object.assign(p, { ...bench, yaw: 0, seated: true })
      this.rare.interaction(this, 'sit')
    }
    if (action === 'lift') {
      this.liftStart = { x: p.x, z: p.z, yaw: p.yaw }
      this.inLift = 0
      this.audio.play('lift')
      this.rare.interaction(this, 'lift')
    }
    if (action === 'board' || action === 'taxi') {
      this.start = { x: p.x, z: p.z, yaw: p.yaw }
      this.doorX = action === 'taxi' ? 0 : this.door.x
      this.change(action === 'board' ? 'board' : 'taxi')
    }
  }
  private move(dt: number, keys: KeyInput) {
    const p = this.world.player
    if (!this.canWalk) {
      p.speed = 0
      return
    }
    let dx = keys.x,
      dz = keys.z
    if (dx || dz) {
      this.target = null
      if (p.seated) this.act('stand')
    }
    if (p.seated) {
      p.speed = 0
      return
    }
    const target = this.target
    const speed = this.world.network
      ? keys.run
        ? 3.65
        : target
          ? this.director
            ? 2.85
            : 3.65
          : 2.13
      : keys.run || target
        ? 4.7
        : 2.55
    if (target) {
      if (!this.route.length) {
        this.target = null
        p.speed = 0
        if (target.action) this.act(target.action)
        return
      }
      dx = this.route[0].x - p.x
      dz = this.route[0].z - p.z
    }
    const length = Math.hypot(dx, dz)
    if (!length) {
      if (target) this.route.shift()
      p.speed = 0
      return
    }
    const yaw = Math.atan2(dx, dz)
    p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * clamp(16 * dt)
    const from = { x: p.x, z: p.z }
    const x = p.x + (speed * dt * dx) / length,
      z = p.z + (speed * dt * dz) / length
    if (target) {
      // Land exactly on each corner before turning onto the next clear segment.
      Object.assign(p, length <= speed * dt ? this.route.shift() : { x, z })
    } else {
      // Keyboard movement slides along the free axis at a wall.
      const valid = (q: Point) =>
        this.world.network
          ? networkWalkable(q, this.world.closedEast) && networkClear(p, q, this.world.closedEast)
          : walkable(q) && clearPath(p, q)
      if (valid({ x, z: p.z })) p.x = x
      if (valid({ x: p.x, z })) p.z = z
    }
    const oldY = p.y
    if (this.world.network) p.y = networkHeight(p.x, p.z)
    const moved = Math.hypot(distance(p, from), p.y - oldY)
    p.speed = moved / dt
    this.stats.distance += moved
    this.step += moved
    if (this.step > 0.96) {
      this.audio.play('step')
      this.step = 0
    }
  }
  enterService(track: Track, x: number) {
    const w = this.world
    this.baseZ = trackZ(track)
    this.start = { x: w.player.x, z: w.player.z, yaw: w.player.yaw }
    this.doorX = x
    w.trainVisible = true
    w.trainX = 0
    w.door = 1
    w.trainName = w.lines[track].name
    w.reaction = 'idle'
    w.staffPoint = null
    this.change('board')
  }
  change(phase: Phase) {
    this.phase = phase
    this.phaseTime = 0
    this.phaseStart = this.sim.minute
    this.lastPos = this.world.trainX
    if (phase === 'exit') this.exitDoor = this.world.door
    if (phase !== 'approach' && phase !== 'ready') this.target = null
    const w = this.world
    if (phase === 'approach') {
      w.trainVisible = true
      this.audio.play('brake')
    }
    if (phase === 'ready') {
      this.readyStart = this.elapsed
      w.trainX = 0
      this.audio.play('door')
    }
    if (phase === 'depart') {
      this.audio.play('whistle')
      this.stats.boarded = true
    }
    if (phase === 'ride') {
      w.network = false
      w.trainX = 0
      w.travel = true
      Object.assign(w.player, { x: -0.45, y: 0.08, z: -1.85, yaw: 1.55, speed: 0 })
    }
    if (phase === 'arrive') {
      w.travel = false
      Object.assign(w.player, {
        x: -0.45,
        y: 0.08,
        z: -1.85,
        seated: false,
        seatBlend: 0,
        yaw: 1.55,
        speed: 0,
      })
      this.phone = null
      w.station = w.destination
      w.connection = this.sim.services.connections ? this.connection : undefined
      w.trainX = -16
      this.audio.play('brake')
    }
    if (phase === 'alight') {
      this.audio.play('door')
      this.sim.setClock(w, this.sim.actualArrival)
    }
  }
  private elevator(dt: number) {
    const w = this.world,
      p = w.player
    if (this.inLift < 0) return
    this.inLift += dt
    const t = this.inLift
    const end = this.rare.id === 'swiss' && this.rare.started && !this.found ? 12 : 4
    this.shot = 'lift'
    w.elevator =
      smooth(t / 0.65) -
      smooth((t - 1.6) / 0.7) +
      smooth((t - end + 1.85) / 0.64) -
      smooth((t - end + 0.65) / 0.63)
    const enter = smooth((t - 0.45) / 1.1)
    p.x = mix(this.liftStart.x, 8, enter)
    p.z = mix(this.liftStart.z, 4.92, enter) + 1.4 * smooth((t - end + 1.28) / 0.68)
    p.speed = (t > 0.5 && t < 1.5) || (t > end - 1.32 && t < end - 0.65) ? 1.4 : 0
    p.yaw = t < 1.6 ? Math.PI : 0
    if (t > end) {
      w.elevator = 0
      this.inLift = -1
    }
  }
  private advance(dt: number) {
    const w = this.world,
      t = this.phaseTime,
      p = w.player,
      s = this.sim
    switch (this.phase) {
      case 'wait': {
        if (this.director) {
          this.director.updateStation(dt)
          break
        }
        s.setClock(w, mix(this.startMinute, s.approachAt, clamp(t / (this.wait + 4))))
        if (t >= this.wait && !this.rare.hold(this) && this.inLift < 0) this.change('approach')
        break
      }
      case 'approach': {
        const a = clamp(t / 4)
        this.shot = 'train'
        this.motion = 1 - a
        w.trainX = -34 * (1 - a) ** 2
        s.setClock(w, mix(this.phaseStart, s.approachAt, a))
        if (a === 1) this.change('ready')
        break
      }
      case 'ready': {
        const r = this.elapsed - this.readyStart
        if (this.rare.id !== 'driver') w.door = smooth(t / 0.85)
        s.setClock(w, mix(s.approachAt, s.leaveAt, clamp(r / this.dwell)))
        if (!this.introAnnounced && r > 0.85) {
          this.introAnnounced = true
          if (!this.rare.id) this.say('Bitte einsteigen. Dieser Zug fährt nach Köln Hauptbahnhof.', 'pa', 4.2)
        }
        if (r >= this.dwell && !this.rare.hold(this) && this.inLift < 0) {
          if (p.seated) this.act('stand')
          this.change('exit')
          this.audio.play('whistle')
        }
        break
      }
      case 'board': {
        const a = smooth(t / 0.84),
          b = smooth((t - 0.72) / 1.05)
        p.x = mix(this.start.x, this.doorX, a)
        p.z = mix(this.start.z, this.baseZ + 0.54, a) - 2.39 * b
        p.y = 0.08 * b
        p.speed = t < 1.78 ? 1.8 : 0
        p.yaw = Math.PI
        w.door = 1 - smooth((t - 1.88) / 0.85)
        if (w.network) w.lines[w.platform as Track].door = w.door
        this.once('close' + this.baseZ, 1.88, () => this.audio.play('door'), t)
        if (t >= 2.9) {
          s.setClock(w, this.director?.departureMinute ?? s.leaveAt)
          this.change('depart')
        }
        break
      }
      case 'depart': {
        this.shot = 'wide'
        this.motion = clamp(t / 3)
        w.trainX = 1.3 * t * t
        if (w.network) w.lines[w.platform as Track].x = w.trainX
        p.x = w.trainX + this.doorX
        this.fade = smooth((t - 2.55) / 0.6)
        if (t > 3.15) this.change('ride')
        break
      }
      case 'ride': {
        this.shot = 'interior'
        if (this.director) {
          this.motion = 1
          this.fade = 1 - smooth(t / 0.62)
          this.director.updateRide(dt)
          break
        }
        w.travelTime = t
        this.motion = 1
        const duration = this.rideDuration
        if (this.preview && this.seatAvailable && t > 1.3) this.takeSeat()
        if (this.seatStart >= 0) {
          // Walk along the aisle before turning into the unoccupied window seat.
          const a = t - this.seatStart
          p.x = mix(-0.45, -2.61, smooth(a / 1.26))
          p.z = mix(-1.85, -0.81, smooth((a - 1.09) / 0.91))
          p.yaw = -Math.PI * 0.5 + Math.PI * smooth((a - 0.86) / 0.96)
          p.speed = 1.82 * (1 - smooth((a - 1.16) / 0.42))
          p.seatBlend = smooth((a - 1.25) / 0.66)
          p.seated = a >= 1.91
          this.shot = 'seat'
        }
        s.setClock(w, mix(s.leaveAt, s.actualArrival - 1, clamp(t / duration)))
        this.fade = 1 - smooth(t / 0.62) + smooth((t - duration + 0.6) / 0.6)
        if (t > duration) this.change('arrive')
        break
      }
      case 'arrive': {
        this.shot = 'arrival'
        this.fade = 1 - smooth(t / 0.75)
        this.motion = 1 - clamp(t / 3.3)
        w.trainX = -16 * this.motion ** 2
        p.x = w.trainX - 0.45
        if (t > 3.3) this.change('alight')
        break
      }
      case 'alight': {
        this.shot = 'arrival'
        w.door = smooth(t / 0.78)
        p.yaw = 0
        const a = smooth((t - 0.7) / 2.3)
        p.x = -0.45 + 0.45 * smooth(t / 0.72)
        p.y = 0.08 * (1 - smooth((t - 0.94) / 0.7))
        p.z = mix(-1.85, 2.85, a)
        p.speed = t > 0.66 && t < 3 ? 2.05 : 0
        if (t > 4) {
          if (this.director) this.director.afterArrival()
          else if (w.ghost) this.change('exit')
          else {
            if (this.rare.id === 'perfect') this.discover()
            this.finish('arrived')
          }
        }
        break
      }
      case 'exit': {
        this.shot = w.ghost ? 'fog' : 'wide'
        w.door = this.exitDoor * (1 - smooth(t / 0.84))
        this.motion = clamp((t - 0.9) / 4)
        w.trainX = this.lastPos + Math.max(0, t - 0.86) ** 2 * 1.52
        if (w.ghost) this.fog = 0.28 + smooth(t / 4) * 0.68
        if (t > 6) {
          if (this.stats.boarded && w.ghost) this.discover()
          this.finish(this.stats.boarded ? 'arrived' : 'missed')
        }
        break
      }
      case 'taxi': {
        this.shot = 'road'
        p.x = mix(this.start.x, 0, smooth(t))
        p.z = mix(this.start.z, 0.08, smooth(t / 1.35))
        p.yaw = Math.PI
        p.speed = 1.45
        this.fade = smooth((t - 1) / 0.4) - smooth((t - 1.6) / 0.5)
        p.visible = t < 1.46
        w.vehicleX = Math.max(0, t - 2.1) ** 2 * 1.62
        if (t > 6.4) {
          s.setClock(w, s.actualArrival)
          this.finish('taxi')
        }
      }
    }
  }
  update(dt: number, keys: KeyInput = still) {
    if (this.completed || dt <= 0) return
    this.phaseTime += dt
    this.elapsed += dt
    this.stats.seconds = this.elapsed
    this.shot = 'platform'
    this.motion = 0
    this.fade = 0
    const w = this.world
    const prev = w.reaction,
      before = w.employee
    w.time = this.elapsed
    if (this.phone && this.elapsed >= this.phone.until) this.phone = null
    if (this.caption && this.elapsed >= this.caption.until) this.caption = null
    this.move(dt, keys)
    this.advance(dt)
    this.elevator(dt)
    this.rare.update(this)
    if (!w.onboard) w.reading = !!this.phone && !w.player.speed
    w.reactionTime = w.reaction === prev ? w.reactionTime + dt : 0
    w.employeeTime = w.employee === before ? w.employeeTime + dt : 0
    if (this.preview) this.rare.choreograph(this)
  }
}
