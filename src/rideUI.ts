import { Armchair, Bike, Check, Coffee, createElement, Luggage, RadioTower, Ticket, Volume2 } from 'lucide'
import { rides } from './onboard.ts'
import type { RideIncident, Challenge } from './onboard.ts'
import './ride.css'

const icons = {
  reservation: Armchair,
  ticket: Ticket,
  signal: RadioTower,
  coffee: Coffee,
  noise: Volume2,
  baggage: Luggage,
  bike: Bike,
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, label?: string) {
  const node = document.createElement(tag)
  node.className = name
  if (label !== undefined) node.textContent = label
  return node
}

/** One floating action panel. Only the cursor moves frame by frame. */
export class RideUI {
  private host: HTMLElement
  private current?: RideIncident | null
  private last?: Challenge | null
  private cursor?: HTMLElement
  private gauge?: HTMLElement
  constructor(container: HTMLElement, act: (action: string) => void) {
    this.host = container
    this.host.setAttribute('aria-live', 'polite')
    this.host.setAttribute('role', 'region')
    this.host.setAttribute('aria-label', 'Aufgaben im Zug')
    this.host.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-ride]')
      if (b?.dataset.ride && this.current?.page === this.last) act(b.dataset.ride)
    })
  }
  render(ride: RideIncident | null) {
    const show = ride && !ride.done ? ride : null
    if (show !== this.current || show?.page !== this.last) {
      this.last = show?.page
      this.current = show
      this.host.hidden = !show
      this.cursor = undefined
      this.gauge = undefined
      this.host.replaceChildren()
      if (show) this.draw(show)
    }
    const band = show?.page?.gauge
    if (show && band && this.cursor && this.gauge) {
      this.cursor.style.left = show.meter * 100 + '%'
      this.gauge.classList.toggle('hit', show.meter >= band.low && show.meter <= band.high)
    }
  }
  private draw(ride: RideIncident) {
    const q = ride.page
    const heading = make('div', 'ride-title')
    heading.append(
      createElement(q ? icons[ride.id] : Check),
      make('strong', '', q ? rides[ride.id] : 'Erledigt'),
    )
    const card = make('div', 'ride-card' + (q ? '' : ' solved'))
    card.append(heading)
    card.append(make('p', 'ride-question', q ? q.question : ride.summary))
    if (!q) {
      card.append(
        make(
          'div',
          'ride-result',
          ride.delay ? '+' + ride.delay + ' Min. auf der Strecke' : 'Keine weitere Verspätung',
        ),
      )
    } else {
      if (q.clue) card.append(make('div', 'ride-clue ' + q.step, q.clue))
      if (q.gauge) {
        const { low, high, label } = q.gauge
        const box = (this.gauge = make('div', 'ride-meter'))
        box.append(make('strong', '', label))
        const track = make('div', 'ride-track')
        const band = make('i', 'ride-band')
        band.style.left = low * 100 + '%'
        band.style.width = (high - low) * 100 + '%'
        this.cursor = make('i', 'ride-cursor')
        track.append(band, this.cursor)
        box.append(track)
        card.append(box)
      }
      const buttons = make('div', 'ride-actions ' + (q.layout ?? 'list'))
      q.options.forEach(([action, label], i) => {
        const b = make('button', 'ride-command')
        b.type = 'button'
        b.dataset.ride = action
        b.setAttribute('aria-keyshortcuts', String(i + 1))
        b.setAttribute('aria-label', label)
        b.append(make('kbd', '', String(i + 1)))
        if (q.layout === 'seat') b.append(createElement(Armchair))
        if (action.startsWith('bike-')) b.append(createElement(Bike))
        b.append(make('span', '', label))
        buttons.append(b)
      })
      card.append(buttons)
    }
    this.host.append(card)
  }
}
