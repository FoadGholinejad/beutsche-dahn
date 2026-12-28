import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export function ease(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

function contactMaterial() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  shade.addColorStop(0, 'rgba(24,18,33,.52)')
  shade.addColorStop(0.55, 'rgba(24,18,33,.27)')
  shade.addColorStop(1, 'rgba(24,18,33,0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 64, 64)
  return new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), depthWrite: false, transparent: true })
}

function pool(geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = !material.transparent
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

interface Detail {
  mesh: T.InstancedMesh
  transform: T.Matrix4
  color: T.Color
}

// Bake clothing, faces and prop details into bone-local space once. A moving crowd
// uses the same few draw calls as one actor, including during the forty-person queue.
export class Stage {
  root = new T.Group()
  private material = new T.MeshStandardMaterial({ roughness: 0.79 })
  private batches = {
    box: pool(new T.BoxGeometry(), this.material, 5000),
    soft: pool(new RoundedBoxGeometry(1, 1, 1, 1, 0.21), this.material, 3600),
    ball: pool(new T.DodecahedronGeometry(0.55), this.material, 1100),
    round: pool(new T.CylinderGeometry(0.5, 0.5, 1, 16), this.material, 800),
    glow: pool(new T.BoxGeometry(), new T.MeshBasicMaterial(), 220),
    contact: pool(new T.PlaneGeometry(), contactMaterial(), 100),
  }
  private details = new WeakMap<T.Object3D, Detail[]>()
  private matrix = new T.Matrix4()

  constructor(scene: T.Scene) {
    scene.add(this.root, ...Object.values(this.batches))
  }

  part(
    parent: T.Object3D,
    shape: keyof Stage['batches'],
    tint: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const transform = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz))
    transform.scale(new T.Vector3(width, height, depth)).setPosition(x, y, z)
    const color = new T.Color(tint)
    const list = this.details.get(parent) ?? []
    list.push({ mesh: this.batches[shape], transform, color })
    this.details.set(parent, list)
    return color
  }

  flush() {
    this.root.updateMatrixWorld()
    for (const mesh of Object.values(this.batches)) mesh.count = 0
    this.root.traverseVisible((node) => {
      const list = this.details.get(node)
      if (!list) return
      for (const { mesh, transform, color } of list) {
        const id = mesh.count++
        mesh.setMatrixAt(id, this.matrix.multiplyMatrices(node.matrixWorld, transform))
        mesh.setColorAt(id, color)
      }
    })
    for (const m of Object.values(this.batches)) {
      m.visible = !!m.count
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.clearUpdateRanges()
      m.instanceColor!.addUpdateRange(0, m.count * 3)
      m.instanceColor!.needsUpdate = true
    }
  }
}

export function print(
  parent: T.Object3D,
  rows: string[],
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  bg: string,
  fg: string,
  rotation = 0,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = Math.round((canvas.width * h) / w)
  const c = canvas.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = fg
  const gap = canvas.height / (rows.length + 0.35)
  c.font = '900 ' + gap * 0.84 + 'px Arial, sans-serif'
  rows.forEach((s, i) => c.fillText(s, canvas.width / 2, (i + 0.71) * gap, canvas.width * 0.91))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const placard = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }))
  placard.position.set(x, y, z)
  placard.rotation.y = rotation
  parent.add(placard)
  return placard
}
