import * as T from 'three'
import { Actor } from './peopleActor.ts'
import type { Move } from './peopleActor.ts'
import { Stage, clamp, ease } from './peopleStage.ts'
import { props } from './peopleProps.ts'
import { extras, luggagePath } from './peopleExtras.ts'
import { StationPeople } from './peopleNetwork.ts'
import { trainProps } from './peopleIncidents.ts'
import { networkHeight, trackZ } from './navigation.ts'
import type { Track, WorldFrame } from './world.ts'

const stops: [number, number, number][] = [
  [-1.7, 2.6, -0.57],
  [-2.77, 3.2, 1.22],
  [-4.3, 0.975, 2.93],
  [6.76, 1.34, -2.61],
  [-7.65, 4.14, 1.73],
  [8.46, 1.83, -1.62],
  [-8.37, 1.84, 2.73],
  [10.57, 2.12, -2.36],
  [12.35, 3.68, -1.97],
  [-11.46, 3.27, 1.54],
  [13.55, 1.08, -1.89],
  [-14.45, 1.56, 2.41],
  [11.67, 6.27, -1.3],
  [-11.84, 6.46, 1.6],
  [14.58, 5.36, -1.57],
  [-9.12, 2.18, 1.98],
]
const seats: [number, number, number][] = [
  [1.65, -0.81, 1],
  [2.62, -0.81, -1],
  [4.09, -2.89, -1],
  [-1.65, -0.81, -1],
  [-4.09, -0.81, 1],
  [-2.62, -2.89, 1],
  [-10.35, -0.81, 1],
  [-14.62, -0.81, 1],
  [-7.91, -2.89, -1],
  [-16.09, -2.89, 1],
  [3.16, -0.81, 1],
  [-3.16, -0.81, -1],
]
const halfPi = Math.PI * 0.5
const difference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

// Keep an open corridor to the taxi and stagger heads by depth.
function queue(i: number): [number, number, number] {
  const d = i % 2 === 0 ? -1 : 1
  const row = Math.floor(i / 10),
    col = Math.floor((i % 10) / 2)
  const x = d * (1.17 + col * 0.847 + (row % 2) * 0.34)
  const z = 1.394 + row * 0.89 + 0.074 * Math.sin(i * 3.5)
  return [x, z, Math.atan2(-x, -z - 1.85)]
}

// Route the attendant and tray around the lift, bench and display supports.
function approachLane(x: number, z: number) {
  const detour = (left: number, right: number, near: number, far: number) => {
    if (z <= near || z >= far) return
    const side = z < 0.5 * (near + far) ? near : far
    const blend = ease(Math.min(x - left + 1.12, right - x + 1.12) / 1.12)
    z += (side - z) * blend
  }
  detour(6.08, 9.92, 2.52, 5.84)
  detour(-7.19, -2.81, 4.01, 5.94)
  detour(-7.26, -6.14, 1.81, 3.2)
  detour(-2.87, -1.69, 0.29, 1.66)
  return z
}

export class People {
  private stage: Stage
  private player: Actor
  private employee: Actor
  private driver: Actor
  private passengers: Actor[]
  private aboard: Actor[]
  private updateProps: (w: WorldFrame) => void
  private updateExtras: (w: WorldFrame) => void
  private updateIncidents: (w: WorldFrame) => void
  private stationPeople = new StationPeople()
  private step = 0
  private last = 0
  private frozenAt = 0
  private walkingTime = 0
  private previous: WorldFrame['reaction'] = 'idle'
  private previousWorld?: WorldFrame

  constructor(scene: T.Scene) {
    const s = (this.stage = new Stage(scene))
    this.player = new Actor(s, 'player', 53)
    this.employee = new Actor(s, 'crew', 27)
    this.driver = new Actor(s, 'driver', 31)
    this.passengers = Array.from({ length: 40 }, (_, i) => new Actor(s, 'passenger', i))
    this.aboard = seats.map((_, i) => new Actor(s, 'passenger', i))
    this.updateProps = props(s, this.employee)
    this.updateExtras = extras(s)
    this.updateIncidents = trainProps(s, this.player)
  }

  update(w: WorldFrame) {
    const p = w.player
    if (w !== this.previousWorld || w.time < this.last) {
      this.last = w.time
      this.step = 0
      this.walkingTime = w.time
      this.previousWorld = w
      this.previous = 'idle'
    }
    if (this.previous !== w.reaction) this.frozenAt = w.time
    this.previous = w.reaction
    if (w.reaction === 'idle') this.walkingTime += w.time - this.last
    this.step += Math.min(0.1, w.time - this.last) * p.speed * 3.14
    this.last = w.time
    const hero = this.player
    hero.root.visible = p.visible
    hero.root.position.set(p.x, p.y, p.z)
    hero.root.rotation.y = p.yaw
    const look = w.reaction === 'stare' ? difference(Math.atan2(-1.53 - p.x, 1.29 - p.z), p.yaw) : 0
    hero.pose(
      w.time,
      w.reaction === 'stare' ? 'stare' : w.reading || (p.age > 0.84 && p.seated) ? 'phone' : 'idle',
      1,
      p.age,
      p.speed / 2.5,
      p.seated,
      look,
      this.step,
      w.menu || w.reaction === 'cheer' || w.reaction === 'applause',
      w.travel ? p.seatBlend : undefined,
    )
    this.staff(w)
    this.updateProps(w)
    this.updateExtras(w)
    this.updateIncidents(w)
    if (w.network) this.stationPeople.render(w, this.passengers, this.employee)
    else this.platform(w)
    this.carriage(w)
    this.stage.flush()
  }

  private staff(w: WorldFrame) {
    const crew = this.employee
    const p = w.player
    if (w.network && w.staffPoint && w.employee !== 'cancel') {
      const { x, z } = w.staffPoint
      const dx = p.x - x,
        dz = p.z - z
      const distance = Math.hypot(dx, dz)
      crew.root.visible = distance < 24
      if (!crew.root.visible) return
      const yaw = distance < 5 ? Math.atan2(dx, dz) : x >= 41 ? -halfPi : 0.31
      const offset = distance < 0.92 ? 0.92 - distance : 0
      crew.root.position.set(x - Math.sin(yaw) * offset, networkHeight(x, z), z - Math.cos(yaw) * offset)
      crew.root.rotation.y = yaw
      crew.pose(w.time, distance < 4 ? 'help' : 'idle', 1, 0, 0, false, 0)
      return
    }
    if (w.travel && w.onboard?.kind === 'ticket') {
      const c = w.onboard
      const enter = ease(c.seconds / 1.6)
      crew.root.visible = true
      crew.root.position.set(-4.65 + 4.19 * enter, 0.1, -1.85 - 0.68 * ease((enter - 0.51) / 0.49))
      crew.root.rotation.y = halfPi * (1 - enter)
      crew.pose(
        w.time,
        c.solved ? 'help' : enter === 1 ? 'phone' : 'idle',
        1,
        0,
        1.15 * (1 - enter ** 8),
        false,
        0,
        c.seconds * 8,
      )
      return
    }
    if (w.network && w.employee !== 'cancel') {
      crew.root.visible = false
      return
    }
    crew.root.visible = w.employee !== 'off' && !w.travel && w.crowd !== 'empty'
    if (!crew.root.visible) return
    const t = w.employeeTime
    let x = 3.45,
      z = 2.1,
      yaw = 0.3,
      speed = 0,
      look = 0
    let move: Move = 'idle'
    switch (w.employee) {
      case 'coffee':
        move = t < 1.5 ? 'coffee' : 'drop'
        look = t < 1.5 ? -1 : 0.2
        break
      case 'cancel':
      case 'cake': {
        const approach = ease(t / 3.2)
        const side = p.x > 11 ? -1 : 1
        x = p.x + side * (1.13 + 4 * (1 - approach))
        const lane = T.MathUtils.clamp(p.z + 0.2, 1.01, w.network ? 3.96 : 6.62)
        if (w.network) {
          z = lane
          yaw = -side * halfPi
          speed = clamp(4 * approach * (1 - approach))
          move = t > 3 ? 'cancel' : 'idle'
          break
        }
        z = approachLane(x, lane)
        const pitch = (approachLane(x + 0.07, lane) - approachLane(x - 0.07, lane)) / 0.14
        const turn = ease((t - 2.44) / 0.86)
        yaw = side * (-halfPi + turn * (w.employee === 'cake' ? 1.35 : 0.46)) - Math.atan(pitch) * (1 - turn)
        speed = clamp(4 * approach * (1 - approach))
        move = w.employee === 'cake' ? 'cake' : t > 3 ? 'cancel' : 'idle'
        look = side * turn * (move === 'cake' ? -0.76 : -0.31)
        break
      }
      case 'help':
        x = 6.9
        z = 6
        yaw = 0.77
        move = 'help'
        break
      default:
        if (w.menu) x = 2.21
        if (w.crowd === 'forty') {
          x = 5.32
          z = 1.44
        }
        if (p.visible) {
          const dx = x - p.x,
            dz = z - p.z,
            d = Math.hypot(dx, dz)
          if (d < 0.89) {
            x += (0.89 - d) * (d < 0.01 ? 1 : dx / d)
            z += (0.89 - d) * (d < 0.01 ? 0 : dz / d)
          }
        }
        if (
          w.reaction === 'stare' ||
          w.reaction === 'applause' ||
          w.reaction === 'cheer' ||
          w.reaction === 'disbelief'
        )
          move = w.reaction
        if (w.swiss) move = 'help'
        const target = move === 'stare' ? Math.atan2(-1.53 - x, 1.29 - z) : Math.atan2(p.x - x, p.z - z)
        const turn = difference(target, yaw)
        yaw += turn * (move === 'idle' ? 0.37 : 0.89)
        look = turn * 0.29
    }
    crew.root.position.set(x, 0, z)
    crew.root.rotation.y = yaw
    crew.pose(move === 'stare' ? this.frozenAt : w.time, move, 1, w.age, speed, false, look, t * 6, w.menu)
  }

  private platform(w: WorldFrame) {
    const count =
      w.travel || w.crowd === 'empty' ? 0 : w.crowd === 'forty' ? 40 : w.crowd === 'sparse' ? 5 : stops.length
    const p = w.player
    const freeze = w.reaction === 'stare' || w.reaction === 'frozen'
    // Hold each pedestrian at the point along their path where the PA began.
    const clock = freeze ? this.frozenAt : w.time
    const bag = w.extra === 'luggage' ? luggagePath(w.time) : null
    for (let i = 0; i < this.passengers.length; i++) {
      const actor = this.passengers[i]
      actor.root.visible = i < count && (!w.menu || i < 3)
      if (!actor.root.visible) continue
      let [x, z, yaw] = count === 40 ? queue(i) : stops[i]
      const a = ease((w.reactionTime - (i % 5) * 0.046) / 0.44)
      let walk = 0,
        look = Math.sin(clock * 0.58 + i * 3.5) * 0.31
      let move: Move = w.reaction
      let stride = 0
      if (count !== 40 && (i === 4 || i === 6 || i >= 12)) {
        const crossing = i === 15 && !w.menu
        if (crossing) {
          x = 2.28
          z = 3.11
        }
        const length = crossing ? 3.55 : i === 4 || i === 6 || i === 12 ? 2.92 : 1.65
        const path = this.walkingTime / length + (crossing ? 1.64 : i * 1.73)
        const speed = Math.cos(path)
        x += length * Math.sin(path)
        yaw = halfPi * T.MathUtils.clamp(speed * 6, -1, 1)
        const turns = Math.floor((path + halfPi) / Math.PI)
        stride = (turns * 2 + Math.sin(path) * Math.sign(speed)) * length * 5.35
        walk = freeze ? 0 : Math.min(1, Math.abs(speed) * 0.964)
      }
      // Yield around travellers in the shared walking lanes.
      const yieldTo = (cx: number, cz: number, r: number) => {
        const dx = x - cx,
          dz = z - cz,
          d = Math.hypot(dx, dz)
        if (d > r) return
        const nx = d < 0.02 ? 1 : dx / d,
          nz = d < 0.02 ? 0 : dz / d
        x += nx * (r - d)
        z += nz * (r - d)
      }
      if (this.employee.root.visible)
        yieldTo(this.employee.root.position.x, this.employee.root.position.z, 1.012)
      if (bag) yieldTo(bag.x, bag.z, 0.942)
      if (!freeze && p.visible) yieldTo(p.x, p.z, 0.836)
      z = T.MathUtils.clamp(z, 0.57, 6.72)
      if (move === 'idle') {
        if (i % 5 === 1 || i % 7 === 5) move = 'phone'
        if (i % 7 === 0 && Math.cos(clock * 0.618 + i) > 0.51) move = 'watch'
      }
      if (move === 'suspicious') {
        if (i === 1) move = 'whisper'
        else if (i % 3 === 0) move = 'watch'
      } else if (move === 'watch' && i % 3 !== 0) {
        move = i % 2 === 0 ? 'suspicious' : 'idle'
      }
      if (w.reaction !== 'idle' && move !== 'frozen') {
        let tx = p.x,
          tz = p.z
        if (bag) {
          tx = bag.x
          tz = bag.z
        }
        if (w.extra === 'pigeons') {
          tx = 0
          tz = 2.4
        }
        if (move === 'stare') {
          tx = -1.53
          tz = 1.29
        }
        if (move === 'disbelief' || move === 'whisper') {
          const neighbor = count === 40 ? queue(i ^ 1) : stops[i ^ 1]
          if (neighbor) {
            tx = neighbor[0]
            tz = neighbor[1]
          }
          if (i === 15 && w.employee === 'coffee') {
            tx = 3.45
            tz = 2.1
          }
        }
        if (move === 'watch') {
          tx = x + Math.sin(yaw)
          tz = z + Math.cos(yaw)
        }
        if (w.vehicle !== 'none' && move !== 'disbelief') {
          tx = w.vehicleX
          tz = -1.85
        }
        const angle = difference(Math.atan2(tx - x, tz - z), yaw)
        yaw += angle * 0.78 * a
        look = angle * 0.22 * a
        walk *= 1 - a
      }
      actor.root.position.set(x, 0, z)
      actor.root.rotation.y = yaw
      actor.pose(
        move === 'stare' ? clock : w.time,
        move,
        w.reaction === 'idle' ? 1 : a,
        w.age,
        walk,
        false,
        look,
        stride,
      )
    }
  }

  private carriage(w: WorldFrame) {
    let active: Track | undefined
    if (w.network) {
      for (const track of [4, 6, 7] as const) {
        if (w.lines[track].visible && Math.abs(w.player.z - trackZ(track)) < 13) active = track
      }
    }
    const line = active ? w.lines[active] : undefined
    const base = active ? trackZ(active) : 0
    const origin = line?.x ?? w.trainX
    const visible = w.network ? !!line && Math.abs(origin - w.player.x) < 32 : w.trainVisible && !w.road
    const driver = this.driver
    driver.root.visible = visible && !w.ghost && line?.status !== 'Fahrer fehlt'
    if (driver.root.visible) {
      const greet =
        !w.travel && (w.reaction === 'help' || w.reaction === 'applause' || (line?.door ?? w.door) > 0.12)
      driver.root.position.set(origin + 5.1, 0.11, base - 1.15)
      driver.root.rotation.y = halfPi - (greet ? 1.304 : 0)
      driver.pose(w.time, greet ? 'help' : 'drive', 1, 0, 0, true, greet ? -0.676 : -0.138)
    }
    for (let i = 0; i < seats.length; i++) {
      const actor = this.aboard[i]
      const [x, z, dir] = seats[i]
      actor.root.visible = visible && (w.crowd !== 'sparse' || i < 3 || i === 6)
      if (!actor.root.visible) continue
      const t = w.time
      const a = ease((w.reactionTime - (i % 3) * 0.153) / 0.484)
      let move: Move = w.ghost ? 'frozen' : w.reaction
      if (move === 'suspicious' || move === 'watch')
        move = i === 1 ? 'whisper' : i % 3 === 0 ? 'watch' : 'suspicious'
      if (move === 'idle' && i % 3 === 1) move = 'phone'
      let look = w.ghost ? 0 : Math.sin(t * 0.611 + i) * 0.16
      if (move === 'applause' || move === 'stare') look = -dir * a * 1.08
      if (move === 'whisper') look = 0.216 * Math.sin(t * 2.81)
      if (w.onboard?.kind === 'noise' && !w.onboard.solved) {
        move = i === 0 ? 'phone' : i === 1 ? 'disbelief' : 'suspicious'
        if (i === 1) look = -0.39
      }
      actor.root.position.set(origin + x - dir * 0.033, 0.08, base + z)
      actor.root.rotation.y = dir * halfPi
      actor.pose(t, move, w.reaction === 'idle' ? 1 : a, w.age, 0, true, look)
    }
  }
}
