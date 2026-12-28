import { secrets, tiers, odds } from './systems.ts'
import type { Memory, EventId } from './systems.ts'

export function download(canvas: HTMLCanvasElement, name: string) {
  const link = document.createElement('a')
  link.download = name + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function printCard(id: EventId, memory: Memory, shot: string | null) {
  const art = document.createElement('canvas')
  art.width = 1200
  art.height = 790
  const c = art.getContext('2d')!
  const story = secrets[id],
    tier = tiers[story.tier]
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    color = '#ffffff',
    width = 1050,
    title = false,
  ) => {
    c.fillStyle = color
    c.font = title ? '900 ' + size + 'px "Barlow Condensed"' : '750 ' + size + 'px "Inter Variable"'
    c.fillText(s, x, y, width)
  }
  function draw(img?: HTMLImageElement) {
    c.fillStyle = '#132843'
    c.fillRect(0, 0, 1200, 790)
    if (img) {
      const scale = Math.max(1200 / img.width, 552 / img.height)
      c.drawImage(
        img,
        (1200 - img.width * scale) / 2,
        (552 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      )
    }
    const shade = c.createLinearGradient(0, 0, 0, 560)
    shade.addColorStop(0, '#061428bf')
    shade.addColorStop(0.33, '#06142816')
    shade.addColorStop(0.66, '#06142899')
    shade.addColorStop(0.98, '#102442')
    c.fillStyle = shade
    c.fillRect(0, 0, 1200, 560)
    text('BEUTSCHE DAHN', 64, 79, 51, '#ffce3c', 600, true)
    text('DORTMUND   →   KÖLN', 838, 74, 26, '#ffffff', 315)
    text(
      tier.label.toUpperCase() + '    /    1 IN ' + odds(id).toLocaleString('de-DE'),
      64,
      337,
      29,
      tier.color,
    )
    text(story.name.toUpperCase(), 61, 429, 98, '#fffdf3', 1075, true)
    text('★  ' + story.achievement, 64, 494, 35, tier.color)
    c.fillStyle = '#fff9eb'
    c.fillRect(0, 550, 1200, 240)
    c.fillStyle = '#132843'
    for (const x of [0, 1200]) {
      c.beginPath()
      c.arc(x, 552, 22, 0, Math.PI * 2)
      c.fill()
    }
    const cells = [
      ['REISE', String(memory.journey)],
      ['ZU FUSS', Math.round(memory.distance) + ' m'],
      ['VERSPÄTUNG', '+' + memory.delay + ' min'],
      ['SEED', memory.seed],
    ]
    const left = [64, 253, 484, 831, 1175]
    cells.forEach(([label, value], i) => {
      text(label, left[i], 618, 23, '#51617a')
      text(value, left[i], 676, 42, '#122440', left[i + 1] - left[i] - 45)
    })
    for (let i = 0; i < 290; i++) {
      const n = (memory.seed.charCodeAt(i % memory.seed.length) + 17 * i) % 7
      c.fillRect(65 + 3.68 * i, 721, (n % 3) + 1, 19 + n)
    }
    download(art, 'BD-' + memory.seed + '-' + id)
  }
  if (!shot) {
    draw()
    return
  }
  const photo = new Image()
  photo.onload = () => draw(photo)
  photo.onerror = () => draw()
  photo.src = shot
}

// Keep one small souvenir per story. A failed photo write has no impact on the
// journal. Cards still work from the text and stats when storage is disabled.
export function storePhoto(canvas: HTMLCanvasElement, id: EventId, seed: string) {
  try {
    const key = 'bd:frame:' + id + ':' + seed
    if (localStorage.getItem(key)) return
    const copy = document.createElement('canvas')
    copy.width = 920
    copy.height = 510
    const a = canvas.width / canvas.height > 920 / 510 ? 510 / canvas.height : 920 / canvas.width
    copy
      .getContext('2d')!
      .drawImage(
        canvas,
        (920 - a * canvas.width) / 2,
        (510 - a * canvas.height) / 2,
        canvas.width * a,
        canvas.height * a,
      )
    localStorage.setItem(key, copy.toDataURL('image/jpeg', 0.76))
  } catch {
    /* Optional photo. */
  }
}
export function readPhoto(id: EventId, seed: string) {
  try {
    return localStorage.getItem('bd:frame:' + id + ':' + seed)
  } catch {
    return null
  }
}
