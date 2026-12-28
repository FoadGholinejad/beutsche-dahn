import * as THREE from 'three'

const boxGeometry = new THREE.BoxGeometry(1, 1, 1)
const tubeGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 12)
const ballGeometry = new THREE.IcosahedronGeometry(0.5, 0)
const coneGeometry = new THREE.CylinderGeometry(0.03, 0.5, 1, 8)
const surfaceMaterial = new THREE.MeshStandardMaterial({ roughness: 0.83, metalness: 0.04 })
const lightMaterial = new THREE.MeshBasicMaterial({ toneMapped: false })
const upright = new THREE.Vector3(0, 1, 0)

type Parts = { matrix: THREE.Matrix4; paint: string }
function transform(
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  rotation: THREE.Quaternion,
) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    rotation,
    new THREE.Vector3(width, height, depth),
  )
}

/** Batch the fitted station parts by primitive. All transforms are local to the parent. */
export class Builder {
  private batches = new Map<THREE.BufferGeometry, Parts[]>()
  readonly group = new THREE.Group()
  constructor(
    parent: THREE.Object3D,
    readonly shadows = true,
    readonly unlit = false,
  ) {
    parent.add(this.group)
  }
  private fit(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, paint: string) {
    if (!this.batches.has(geo)) this.batches.set(geo, [])
    this.batches.get(geo)!.push({ matrix, paint })
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: string,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.fit(
      boxGeometry,
      transform(x, y, z, w, h, d, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))),
      paint,
    )
  }
  rod(x: number, y: number, z: number, r: number, h: number, paint: string, rx = 0, rz = 0) {
    this.fit(
      tubeGeometry,
      transform(x, y, z, r * 2, h, r * 2, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz))),
      paint,
    )
  }
  cone(x: number, y: number, z: number, w: number, h: number, d: number, paint: string) {
    this.fit(coneGeometry, transform(x, y, z, w, h, d, new THREE.Quaternion()), paint)
  }
  crown(x: number, y: number, z: number, w: number, h: number, d: number, paint: string) {
    this.fit(
      ballGeometry,
      transform(x, y, z, w, h, d, new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z))),
      paint,
    )
  }
  beam(
    x: number,
    y: number,
    z: number,
    x2: number,
    y2: number,
    z2: number,
    w: number,
    d: number,
    paint: string,
  ) {
    const vector = new THREE.Vector3(x2 - x, y2 - y, z2 - z)
    const length = vector.length()
    this.fit(
      boxGeometry,
      transform(
        (x + x2) / 2,
        (y + y2) / 2,
        (z + z2) / 2,
        w,
        length,
        d,
        new THREE.Quaternion().setFromUnitVectors(upright, vector.normalize()),
      ),
      paint,
    )
  }
  finish() {
    for (const [geo, parts] of this.batches) {
      const mesh = new THREE.InstancedMesh(geo, this.unlit ? lightMaterial : surfaceMaterial, parts.length)
      parts.forEach(({ matrix, paint }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new THREE.Color(paint))
      })
      mesh.castShadow = this.shadows && !this.unlit
      mesh.receiveShadow = !this.unlit
      this.group.add(mesh)
    }
    this.batches.clear()
    return this.group
  }
}

export function paintSurface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const context = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { context, texture }
}

const signGeometry = new THREE.PlaneGeometry(1, 1)
export function decal(
  parent: THREE.Object3D,
  map: THREE.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry = 0,
  rx = 0,
  transparent = false,
) {
  const material = new THREE.MeshBasicMaterial({
    map,
    toneMapped: false,
    transparent,
    depthWrite: !transparent,
  })
  const mesh = new THREE.Mesh(signGeometry, material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, 0, 'YXZ')
  mesh.scale.set(w, h, 1)
  parent.add(mesh)
  return mesh
}

const signs = new Map<string, THREE.CanvasTexture>()
export function label(
  parent: THREE.Object3D,
  str: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bg = '#102b55',
  ink = '#ffffff',
  ry = 0,
  rx = 0,
) {
  const name = [str, w / h, bg, ink].join('/')
  let map = signs.get(name)
  if (!map) {
    const height = 128
    const width = Math.ceil(Math.min(1536, (height * w) / h))
    const { texture, context: c } = paintSurface(width, height)
    c.fillStyle = bg
    c.fillRect(0, 0, width, height)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold ' + Math.ceil(height * 0.71) + 'px Arial, sans-serif'
    c.fillText(str, width / 2, height * 0.536, width * 0.91)
    map = texture
    signs.set(name, map)
  }
  return decal(parent, map, x, y, z, w, h, ry, rx)
}

const shade = () => {
  const { texture, context: c } = paintSurface(128, 128)
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(22,33,49,.33)')
  g.addColorStop(0.55, 'rgba(22,33,49,.17)')
  g.addColorStop(1, 'rgba(22,33,49,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return texture
}
let contact: THREE.CanvasTexture | undefined
export function ao(parent: THREE.Object3D, x: number, z: number, w: number, d: number, y = 0.012) {
  contact ??= shade()
  return decal(parent, contact, x, y, z, w, d, 0, -Math.PI / 2, true)
}

export function glass(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  opacity = 0.24,
  color = '#517795',
) {
  const mesh = new THREE.Mesh(
    boxGeometry,
    new THREE.MeshPhysicalMaterial({
      color,
      opacity,
      transparent: true,
      roughness: 0.19,
      metalness: 0.21,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  )
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

export function randomPaint(seed: number) {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
