import './style.css'
import { updateStationHud } from './wayfinding.ts'
import { RideUI } from './rideUI.ts'
import { scenarioName, exampleSeed } from './EventDirector.ts'
import { stationStories, planJourney, rideIds } from './scenarios.ts'
import type { ScenarioId } from './scenarios.ts'
import {
  TrainFront,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  MapPin,
  Clock3,
  Volume2,
  VolumeX,
  Settings,
  Maximize,
  Minimize,
  Camera,
  Pause,
  Armchair,
  ArrowUpDown,
  Smartphone,
  X,
  Trophy,
  Home,
  Play,
  RotateCcw,
  Share2,
  LockKeyhole,
  ArrowLeft,
  CircleCheck,
  CircleX,
  Ticket,
  Radio,
} from 'lucide'
import { Journal, ids, secrets, tiers, formatTime } from './systems.ts'
import type { EventId, Mode } from './systems.ts'
import { Journey, clamp } from './journey.ts'
import type { Action } from './journey.ts'
import { GameAudio } from './audio.ts'
import { Scene } from './scene.ts'
import { download, storePhoto, readPhoto, printCard } from './cards.ts'

const icons = {
  train: TrainFront,
  right: ArrowRight,
  book: BookOpen,
  stats: ChartNoAxesColumn,
  chev: ChevronRight,
  pin: MapPin,
  clock: Clock3,
  volume: Volume2,
  mute: VolumeX,
  settings: Settings,
  expand: Maximize,
  shrink: Minimize,
  camera: Camera,
  pause: Pause,
  bench: Armchair,
  lift: ArrowUpDown,
  phone: Smartphone,
  x: X,
  trophy: Trophy,
  home: Home,
  play: Play,
  replay: RotateCcw,
  card: Share2,
  lock: LockKeyhole,
  back: ArrowLeft,
  check: CircleCheck,
  bad: CircleX,
  ticket: Ticket,
  radio: Radio,
}
type Icon = keyof typeof icons
function icon(name: Icon) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name]
      .map(
        ([tag, props]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(props)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          ' />',
      )
      .join('') +
    '</svg>'
  )
}
const el = (id: string) => document.getElementById(id)!
const ctl = (act: string) => document.querySelector<HTMLButtonElement>('[data-act="' + act + '"]')!
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((n) => (n.outerHTML = icon(n.dataset.icon as Icon)))
const modal = el('modal') as HTMLDialogElement
const canvas = el('world') as HTMLCanvasElement
const journal = new Journal()
const audio = new GameAudio()
const debug = import.meta.env.DEV && new URLSearchParams(location.search).has('director')
const keys = new Set<string>()
let game: Journey | null = null,
  hidden = false,
  homeTime = 0,
  last = performance.now(),
  notification = 0,
  cardId: EventId | null = null
let page = '',
  returnTo = '',
  captureKey = '',
  resultShown = false
const rideUI = new RideUI(el('ride'), (action) => game?.director?.ride?.act(action))
const pref = { sound: true, captions: true, guide: true, performance: false }
type Setting = keyof typeof pref
try {
  const values = JSON.parse(localStorage.getItem('bd:prefs') ?? '{}')
  for (const key of Object.keys(pref) as Setting[])
    if (typeof values?.[key] === 'boolean') pref[key] = values[key]
} catch {
  /* use defaults */
}
let view: Scene
try {
  view = new Scene(canvas)
} catch (error) {
  el('loading').innerHTML =
    '<p>Die 3D-Ansicht konnte nicht starten.<br>Bitte WebGL 2 im Browser aktivieren und die Seite neu laden.</p>'
  throw error
}
function preferences() {
  try {
    localStorage.setItem('bd:prefs', JSON.stringify(pref))
  } catch {
    /* optional */
  }
  audio.setEnabled(pref.sound)
  view.quality(pref.performance)
  const btn = ctl('sound')
  btn.innerHTML = icon(pref.sound ? 'volume' : 'mute')
  btn.setAttribute('aria-pressed', String(pref.sound))
  btn.title = pref.sound ? 'Ton ausschalten' : 'Ton einschalten'
}
preferences()
function toast(text: string) {
  const n = el('notice')
  n.textContent = text
  n.hidden = false
  window.clearTimeout(notification)
  notification = window.setTimeout(() => (n.hidden = true), 2350)
}
function screens() {
  el('menu').hidden = !!game
  el('hud').hidden = !game || hidden
  el('toolbar').hidden = hidden
  ctl('settings').hidden = !!game
  ctl('screen').hidden = !!game
  ctl('capture').hidden = !game
  ctl('pause').hidden = !game
  el('count').textContent = Object.keys(journal.profile.discoveries).length + ' / ' + ids.length
  el('fade').style.opacity = '0'
}
function resume() {
  if (modal.open) modal.close()
  page = ''
  audio.setPaused(false)
  last = performance.now()
  keys.clear()
}
function home() {
  game = null
  held = null
  audio.reset()
  resume()
  hidden = false
  screens()
}
function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase()
}
function play(mode: Mode = 'normal', id?: EventId, explicitSeed?: string, scenario?: ScenarioId) {
  const seed = mode === 'replay' && id ? journal.profile.discoveries[id]?.seed : (explicitSeed ?? newSeed())
  if (!seed) return
  audio.reset()
  resume()
  audio.unlock()
  game = new Journey(seed, mode, journal, audio, id, scenario)
  hidden = false
  resultShown = false
  captureKey = ''
  held = null
  screens()
  if (!journal.persistent) toast('Speicher nicht verfügbar. Fortschritt gilt nur für diese Sitzung.')
  updateHud(game)
}

const btn = (action: string, name: string, svg: Icon, primary = false) =>
  '<button data-act="' +
  action +
  '" class="btn' +
  (primary ? ' primary' : '') +
  '">' +
  icon(svg) +
  name +
  '</button>'
const line = (label: string, value: string | number) =>
  '<div class="line"><span>' + label + '</span><strong>' + value + '</strong></div>'
const num = (n: number) => Math.round(n).toLocaleString('de-DE')
const count = () => Object.keys(journal.profile.discoveries).length
const labels = {
  sound: 'Ton & Durchsagen',
  captions: 'Untertitel',
  guide: 'Steuerung einblenden',
  performance: 'Geringere Grafiklast',
}
function panel(id: string, title: string, content: string, wide = false, close = true) {
  if (page !== id) returnTo = page
  page = id
  keys.clear()
  if (game) audio.setPaused(true)
  modal.className = wide ? 'wide' : ''
  modal.innerHTML =
    '<div class="header"><h2>' +
    title +
    '</h2>' +
    (close
      ? '<button class="close" data-act="close" aria-label="Schließen">' + icon('x') + '</button>'
      : '') +
    '</div>' +
    content
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function pause() {
  if (!game || game.phase === 'done') return
  panel(
    'pause',
    'Pause',
    '<div class="stack">' +
      btn('continue', 'Weiterfahren', 'play', true) +
      btn('capture', 'Foto ohne HUD', 'camera') +
      btn('settings', 'Einstellungen', 'settings') +
      (debug ? btn('director', 'Regie', 'radio') : '') +
      btn('home', 'Reise verlassen', 'home') +
      '<p class="muted">Dortmund Hbf → Köln Hbf · Seed ' +
      game.seed +
      '</p></div>',
  )
}
function settings() {
  panel(
    'settings',
    'Einstellungen',
    (Object.keys(labels) as Setting[])
      .map(
        (k) =>
          '<div class="line">' +
          labels[k] +
          '<button class="switch ' +
          (pref[k] ? 'on' : '') +
          '" data-act="pref-' +
          k +
          '" aria-pressed="' +
          pref[k] +
          '">' +
          (pref[k] ? 'An' : 'Aus') +
          '</button></div>',
      )
      .join('') +
      '<p class="muted" style="margin-top:20px">Mit WASD oder den Pfeiltasten gehen, mit Umschalt rennen. E zum Interagieren. Q oder R beantwortet Fragen der Reisegruppe. Tippe auf ein Ziel oder wähle es mit den Zifferntasten. Vor Ort erneut drücken, um zu handeln. Auf den Boden tippen, um frei zu laufen.</p>' +
      '<p class="muted" style="margin-top:12px">P für ein Foto ohne HUD · H für die Anzeige · Esc für Pause. Die Stimmen stellt dein Browser bereit.</p>',
  )
}
function statistics() {
  const p = journal.profile
  panel(
    'stats',
    'Statistik',
    line('Abgeschlossene Reisen', num(p.journeys)) +
      line('Ziel erreicht', num(p.arrived)) +
      line('Verspätung gesamt', num(p.minutes) + ' min') +
      line('Zu Fuß unterwegs', num(p.distance) + ' m') +
      line('Entdeckungen', count() + ' / ' + ids.length),
  )
}
function medal(id: EventId) {
  const s = secrets[id],
    tier = tiers[s.tier]
  return (
    '<div class="medal" style="color:' +
    tier.color +
    '">' +
    icon('trophy') +
    '<div><strong>' +
    s.achievement +
    '</strong><small>' +
    tier.label +
    '</small></div></div>'
  )
}
function collection() {
  panel(
    'collection',
    'Sammlung',
    '<p class="muted">' +
      count() +
      ' von ' +
      ids.length +
      ' Ereignissen entdeckt</p><div class="gallery">' +
      ids
        .map((id) =>
          journal.profile.discoveries[id]
            ? '<button class="card unlocked" data-act="memory-' +
              id +
              '">' +
              icon('trophy') +
              '<div><strong>' +
              secrets[id].name +
              '</strong><small style="color:' +
              tiers[secrets[id].tier].color +
              '">' +
              secrets[id].achievement +
              '</small></div></button>'
            : '<div class="card">' + icon('lock') + '<div><strong>???</strong><small>???</small></div></div>',
        )
        .join('') +
      '</div>',
    true,
  )
}
function memory(id: EventId) {
  const m = journal.profile.discoveries[id]
  if (!m) return
  cardId = id
  panel(
    'memory',
    secrets[id].name,
    medal(id) +
      line('Reise', num(m.journey)) +
      line('Seed', m.seed) +
      line('Verspätung', num(m.delay) + ' min') +
      line('Zu Fuß', num(m.distance) + ' m') +
      '<div class="stack">' +
      btn('replay', 'Erneut ansehen', 'replay', true) +
      btn('card', 'Karte speichern', 'card') +
      btn('collection', 'Zur Sammlung', 'back') +
      '</div>',
  )
}
let rehearsalSeed = exampleSeed
let rehearsalScenario: ScenarioId | undefined
function director() {
  if (!debug) return
  panel(
    'director',
    'Regie',
    '<p class="muted">Entwicklermodus · Kein Fortschritt wird gespeichert.</p>' +
      '<div class="seed-row"><input id="seed-field" maxlength="24" aria-label="Seed" placeholder="Seed"><select id="scenario" aria-label="Szene vorgeben"><option value="">Normaler Reiseverlauf</option>' +
      ([...Object.keys(stationStories), ...rideIds] as ScenarioId[])
        .map((id) => '<option value="' + id + '">' + scenarioName(id) + '</option>')
        .join('') +
      '</select></div><div id="chain"></div>' +
      btn('practice', 'Reise selbst spielen', 'play', true) +
      '<h3 class="group-title">Seltene Ereignisse · Automatik</h3><div class="gallery">' +
      ids
        .map(
          (id) =>
            '<button data-act="test-' +
            id +
            '" class="card unlocked"><div><strong>' +
            secrets[id].name +
            '</strong><small>' +
            tiers[secrets[id].tier].label +
            '</small></div></button>',
        )
        .join('') +
      '</div>',
    true,
  )
  const field = el('seed-field') as HTMLInputElement
  const select = el('scenario') as HTMLSelectElement
  field.value = rehearsalSeed
  select.value = rehearsalScenario ?? ''
  function previewChain() {
    field.value = field.value.replace(/[^A-Za-z0-9-]/g, '')
    rehearsalSeed = field.value || exampleSeed
    rehearsalScenario = (select.value || undefined) as ScenarioId | undefined
    const plan = planJourney(rehearsalSeed, rehearsalScenario)
    const chain: ScenarioId[] = [plan.setup, plan.escalation, plan.boarding, ...plan.ride]
    if (plan.detour) chain.push('detour')
    el('chain').innerHTML =
      '<b>Gleis ' +
      plan.route.join(' → ') +
      '</b><p class="muted">' +
      chain.map(scenarioName).join(' → ') +
      '</p>Plan bei Weiterfahrt mit der Bahn · Entscheidungen ändern die Route.'
  }
  field.oninput = select.onchange = previewChain
  previewChain()
}
function results(g: Journey) {
  const s = g.stats,
    found = g.found,
    good = s.result === 'arrived' || s.result === 'taxi' || s.result === 'bus'
  const title =
    s.result === 'bus'
      ? 'Köln · Breslauer Platz'
      : s.result === 'diverted'
        ? 'Endstation ' + g.director?.outcome
        : good
          ? 'Köln Hbf erreicht'
          : s.result === 'missed'
            ? 'Zug verpasst'
            : 'Zug fällt aus'
  cardId = found
  panel(
    'result',
    title,
    (found === 'perfect'
      ? '<div class="warning"><strong>UNREALISTISCHES SPIELERLEBNIS ERKANNT.</strong><p>Bitte überprüfen Sie Ihre Simulationseinstellungen.</p></div>'
      : '') +
      (found ? '<h3>' + secrets[found].name + '</h3>' + medal(found) : '') +
      (g.director
        ? '<p>' +
          g.director.payoff +
          '</p><div class="trip-log">' +
          g.director.log
            .map(
              (row) =>
                '<div>' +
                row.summary +
                '<span>' +
                (row.delay > 0 ? '+' : '') +
                row.delay +
                ' min</span></div>',
            )
            .join('') +
          '</div>'
        : '') +
      (good ? line('Ankunft', formatTime(g.sim.actualArrival) + ' Uhr') : '') +
      (g.director?.group.saved ? line('Mit der Reisegruppe gespart', g.director.group.saved + ' min') : '') +
      line('Verspätung', num(s.delay) + ' min') +
      line('Zu Fuß', num(s.distance) + ' m') +
      (g.director
        ? line(
            'Spielzeit',
            Math.floor(s.seconds / 60) + ' min ' + String(Math.floor(s.seconds % 60)).padStart(2, '0') + ' s',
          )
        : '') +
      '<div class="stack">' +
      (g.mode !== 'normal'
        ? debug && g.mode !== 'replay'
          ? btn('director', 'Zur Regie', 'radio', true)
          : btn('collection', 'Zur Sammlung', 'book', true)
        : btn('play', 'Neue Reise', 'train', true)) +
      (found && journal.profile.discoveries[found] ? btn('card', 'Karte speichern', 'card') : '') +
      btn('home', 'Hauptmenü', 'home') +
      '<p class="muted">Seed ' +
      g.seed +
      (g.mode !== 'normal' ? ' · Vorschau ohne Fortschritt' : '') +
      '</p></div>',
    false,
    false,
  )
}
function back() {
  if (page === 'memory') {
    collection()
    return
  }
  if (page === 'settings' && game && returnTo === 'pause') {
    pause()
    return
  }
  if (game?.phase === 'done') {
    if (page === 'result') home()
    else results(game)
    return
  }
  resume()
}
function photo() {
  if (!game) return
  view.renderer.render(view.scene, view.camera)
  download(canvas, 'BD-' + game.seed + '-' + Math.round(game.elapsed * 10))
  audio.play('shutter')
  toast('Foto ohne HUD gespeichert')
}
function perform(action: string) {
  if (action === 'play') play()
  else if (action === 'continue') resume()
  else if (action === 'home') home()
  else if (action === 'director' && debug) director()
  else if (action === 'practice' && debug) play('practice', undefined, rehearsalSeed, rehearsalScenario)
  else if (action.startsWith('test-') && debug) play('test', action.slice(5) as EventId, rehearsalSeed)
  else if (action.startsWith('memory-')) memory(action.slice(7) as EventId)
  else if (action === 'replay' && cardId) play('replay', cardId)
  else if (action === 'card' && cardId) {
    const m = journal.profile.discoveries[cardId]
    if (page === 'result' && game?.mode === 'normal' && game.seed !== m?.seed) {
      printCard(
        cardId,
        { ...game.stats, journey: journal.profile.journeys, date: new Date().toISOString().slice(0, 10) },
        held?.canvas.toDataURL('image/jpeg', 0.84) ?? null,
      )
    } else if (m) printCard(cardId, m, readPhoto(cardId, m.seed))
  } else if (action === 'stats') statistics()
  else if (action === 'collection') collection()
  else if (action === 'settings') settings()
  else if (action === 'pause') pause()
  else if (action === 'close') back()
  else if (action === 'sound') {
    pref.sound = !pref.sound
    preferences()
  } else if (action.startsWith('pref-')) {
    const k = action.slice(5) as Setting
    pref[k] = !pref[k]
    preferences()
    settings()
  } else if (action === 'capture') photo()
  else if (action === 'sprint') game?.runForTrain()
  else if (action === 'seat') game?.takeSeat()
  else if (action === 'wifi') game?.checkConnections()
  else if (action === 'screen') {
    const op = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    op?.catch(() => toast('Vollbild ist in diesem Browser nicht verfügbar.'))
  } else if (game && !game.preview && ['stand', 'sit', 'lift', 'board', 'taxi'].includes(action))
    game.seek(action as Action)
}
document.addEventListener(
  'fullscreenchange',
  () => (ctl('screen').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')),
)
if (!document.fullscreenEnabled) ctl('screen').style.display = 'none'
document.addEventListener('pointerdown', () => audio.unlock())
document.addEventListener('click', (e) => {
  const reply = (e.target as HTMLElement).closest<HTMLElement>('[data-answer]')
  if (reply && game && !modal.open) game.director?.group.answer(game, Number(reply.dataset.answer))
  const objective = (e.target as HTMLElement).closest<HTMLElement>('[data-goal]')
  if (objective && game && !game.preview && !modal.open) {
    if (game.director) game.director.choose(Number(objective.dataset.goal))
    else game.interact()
    return
  }
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]')
  if (button?.dataset.act) perform(button.dataset.act)
})
modal.addEventListener('cancel', (e) => {
  e.preventDefault()
  back()
})
modal.addEventListener('click', (e) => {
  if (e.target !== modal) return
  const b = modal.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) back()
})
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || modal.open) return
  audio.unlock()
  if (e.code === 'Escape') {
    if (game) {
      e.preventDefault()
      pause()
    }
    return
  }
  if (e.repeat) return
  if (!game) {
    if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault()
      play()
    }
    if (debug && e.code === 'Backquote') director()
    return
  }
  keys.add(e.code)
  if (e.code === 'KeyH') {
    hidden = !hidden
    screens()
  }
  if (e.code === 'KeyP') photo()
  if (game.preview) return
  if (e.code === 'KeyQ' || e.code === 'KeyR') game.director?.group.answer(game, e.code === 'KeyQ' ? 0 : 1)
  if (game.director && /^(Digit|Numpad)[1-9]$/.test(e.code)) {
    const index = Number(e.code.slice(-1)) - 1
    if (game.phase === 'ride')
      document.querySelectorAll<HTMLButtonElement>('#ride button[data-ride]')[index]?.click()
    else game.director.choose(index)
    return
  }
  if (e.code === 'KeyE' || e.code === 'Space') {
    e.preventDefault()
    if (game.director && game.phase === 'ride') return
    if (game.phase === 'ride') game.seatAvailable ? game.takeSeat() : game.checkConnections()
    else game.interact()
  }
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
document.addEventListener('visibilitychange', () => {
  keys.clear()
  if (document.hidden && game && !modal.open) pause()
  if (!game) audio.setPaused(document.hidden)
  last = performance.now()
})
canvas.addEventListener('pointerdown', (e) => {
  if (!game || game.preview || modal.open || e.button !== 0) return
  const q = view.point(e.clientX, e.clientY)
  if (!q) return
  if (game.world.network) game.go(q.x, q.z)
  else if (q.z <= 0.73 && game.open) game.seek('board')
  else if (q.z <= 0.73 && game.world.vehicle === 'taxi') game.seek('taxi')
  else if (Math.abs(q.x + 5) < 1.9 && Math.abs(q.z - 5) < 1.1) game.seek('sit')
  else if (Math.abs(q.x - 8) < 1.63 && q.z > 2.9 && q.z < 6.4) game.seek('lift')
  else game.go(q.x, q.z)
})
window.addEventListener('resize', () => {
  view.resize()
  if (modal.open) view.render(game, 0, homeTime)
})
function input() {
  const has = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  return {
    x: has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'),
    z: has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp'),
    run: !!has('ShiftLeft', 'ShiftRight'),
  }
}

const text = (id: string, msg: string) => {
  const n = el(id)
  if (n.textContent !== msg) n.textContent = msg
}
const html = (n: HTMLElement, s: string) => {
  if (n.dataset.content !== s) {
    n.innerHTML = s
    n.dataset.content = s
  }
}
function marker(id: string, x: number, y: number, z: number, show: boolean) {
  const m = el(id)
  if (!show) {
    m.hidden = true
    return
  }
  const pos = view.project(x, y, z)
  m.hidden = pos.y < 38 || pos.y > innerHeight + 30 || pos.x < 23 || pos.x > innerWidth - 23
  m.style.left = pos.x + 'px'
  m.style.top = pos.y + 'px'
}
const actions = {
  stand: 'Aufstehen',
  board: 'Einsteigen',
  sit: 'Hinsetzen',
  lift: 'Aufzug benutzen',
  taxi: 'Taxi nehmen',
}
const voices = { pa: 'Durchsage', driver: 'Lokführer', staff: 'Bahnmitarbeiter', passenger: 'Fahrgast' }
function updateHud(g: Journey) {
  const w = g.world,
    p = w.player,
    travel = g.phase === 'ride'
  const walk = !g.preview && g.canWalk && g.shot === 'platform'
  const cutscene = [
    'worker',
    'board',
    'cake',
    'watch',
    'speaker',
    'driver',
    'bench',
    'lift',
    'swiss',
    'birds',
    'bag',
    'road',
    'window',
    'fog',
  ].includes(g.shot)
  el('hud').classList.toggle('cinema', cutscene)
  el('onboard').hidden = !travel || g.preview || g.shot === 'window' || g.phaseTime > g.rideDuration - 1
  ctl('seat').hidden = !g.seatAvailable
  const boarded = ['board', 'depart', 'arrive', 'alight', 'taxi'].includes(g.phase) || travel
  const arrived = g.phase === 'arrive' || g.phase === 'alight'
  text('depart', boarded ? formatTime(g.sim.arrival) : w.departure)
  text(
    'delay',
    w.cancelled
      ? 'Ausfall'
      : w.delay > 0
        ? '+' + num(w.delay) + ' min'
        : w.delay < 0
          ? w.delay + ' min'
          : 'Pünktlich',
  )
  el('delay').classList.toggle('good', w.delay <= 0 && !w.cancelled)
  text('clock', w.clock + ' Uhr')
  text('track', boarded ? (arrived ? 'Ankunft' : 'Ziel') : 'Gl. ' + w.platform)
  text('destination', arrived ? w.station : w.destination)
  el('distance').style.width =
    (arrived ? 100 : travel ? clamp((g.sim.minute - g.sim.leaveAt) / g.sim.duration) * 100 : 0) + '%'
  const transfer = g.director?.current === 'detour' && !boarded
  if (transfer) {
    text('delay', 'Umstieg')
    el('delay').classList.add('good')
    text('track', 'Gl. 6')
  }
  const services = el('services')
  services.hidden = !travel || cutscene || (!!g.phone && innerWidth < 740)
  if (travel) {
    const s = g.sim.services
    html(
      services,
      [
        [s.wifi, 'WLAN verbunden', 'Kein WLAN'],
        [s.toilets, 'WC sauber', 'WC gesperrt'],
        [s.seats, 'Freie Sitzplätze', 'Kaum Sitzplätze'],
        [s.quiet, 'Ruhebereich', 'Laute Musik'],
        [s.connections, 'Anschlüsse gesichert', 'Anschluss gefährdet'],
      ]
        .map(
          ([yes, a, b]) =>
            '<div class="' +
            (yes ? '' : 'bad') +
            '">' +
            icon(yes ? 'check' : 'bad') +
            (yes ? a : b) +
            '</div>',
        )
        .join(''),
    )
  }
  const phone = el('phone')
  phone.hidden = !g.phone
  if (g.phone) {
    phone.querySelector('strong')!.textContent = g.phone.heading
    phone.querySelector('p')!.textContent = g.phone.text
  }
  const cap = el('caption')
  cap.hidden = !g.caption || !pref.captions
  if (g.caption) html(cap, '<b>' + voices[g.caption.voice] + '</b>' + g.caption.text)
  marker('player', p.x, p.y + (p.seated ? 1.67 : 2.08), p.z, walk)
  marker('sit', -5, 1.22, 5, walk && !p.seated)
  marker('lift', 8, 3.54, 5, walk && !p.seated)
  marker('board', g.door.x, 2.4, 0.15, walk && g.open)
  el('guide').hidden = !walk || !pref.guide
  el('touch').hidden = !walk || p.seated
  const action = g.canWalk
    ? (g.nearby ?? (g.open ? 'board' : w.vehicle === 'taxi' && w.vehicleX === 0 ? 'taxi' : null))
    : null
  const a = el('action')
  a.hidden = (!action && !g.rushing) || g.preview
  if (g.rushing) {
    a.dataset.act = 'sprint'
    html(a, icon('back') + 'Zum Zug rennen! <kbd>E</kbd>')
  } else if (action) {
    a.dataset.act = action
    html(a, '<kbd>E</kbd>' + actions[action] + icon('right'))
  }
  let hint = ''
  if (!action && walk && !g.preview) {
    if (g.phase === 'wait' && !w.cancelled) hint = 'Warte auf den Zug'
    else if (w.cancelled && w.road) hint = 'Warte auf den Ersatzverkehr'
  }
  if (g.open && !g.preview && g.dwell - g.phaseTime <= 10)
    hint = 'Abfahrt in ' + Math.max(0, Math.ceil(g.dwell - g.phaseTime)) + ' s'
  const d = g.director
  el('hud').classList.toggle('network', w.network)
  el('hud').classList.toggle('has-ride', !!d?.ride)
  updateStationHud(g, view)
  const question = d?.group.message
  const group = el('group')
  group.hidden = !question
  if (question) {
    if (group.dataset.id !== question.text + '|' + question.answers[0]) {
      group.dataset.id = question.text + '|' + question.answers[0]
      group.querySelector('p')!.textContent = question.text
      group.querySelectorAll('button span').forEach((span, i) => (span.textContent = question.answers[i]))
    }
    group.querySelector('i')!.style.transform = 'scaleX(' + clamp((question.expires - g.elapsed) / 13) + ')'
  }
  rideUI.render(d?.ride ?? null)
  const service = document.querySelector<HTMLElement>('.service')!
  const serviceName = transfer ? w.lines[6].name : w.trainName
  if (service.textContent !== serviceName) service.textContent = serviceName
  el('markers').hidden = !!d || w.network
  if (d || w.network) {
    el('touch').hidden = services.hidden = el('onboard').hidden = a.hidden = true
    el('guide').hidden = !walk || !pref.guide || !w.network
    hint = ''
    if (d && travel) el('distance').style.width = d.rideProgress * 100 + '%'
  }
  text('hint', hint)
  el('fade').style.opacity = String(g.fade)
}
function saveScene(g: Journey) {
  if (g.mode !== 'normal' || !g.rare.id || captureKey === g.seed) return
  const id = g.rare.id
  const moment: Record<EventId, boolean> = {
    perfect: g.shot === 'window' && g.phaseTime > 6,
    early: g.shot === 'watch' && g.phaseTime > 8,
    honest: g.elapsed > 5,
    apocalypse: g.elapsed > 5.1,
    bus: g.elapsed > 20.7,
    driver: g.world.reaction === 'applause',
    birthday: g.elapsed > 10,
    ghost: g.phase === 'ready' && g.phaseTime > 1.3,
    compensation: g.elapsed > 7,
    swiss: g.world.swiss && g.shot === 'swiss',
    platforms: g.elapsed > 29,
    retirement: g.world.age > 0.88,
    luggage: g.elapsed > 3.1,
    pigeons: g.elapsed > 3.4,
  }
  if (moment[id] || g.found) {
    const virtual = document.createElement('canvas')
    virtual.width = canvas.width
    virtual.height = canvas.height
    virtual.getContext('2d')!.drawImage(canvas, 0, 0)
    held = { canvas: virtual, seed: g.seed }
    captureKey = g.seed
  }
}
let held: { canvas: HTMLCanvasElement; seed: string } | null = null
function frame(now: number) {
  requestAnimationFrame(frame)
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000))
  last = now
  if (document.hidden || (modal.open && game)) return
  if (!game) homeTime += dt
  else {
    const key = game.preview ? undefined : input()
    for (let i = dt; i > 0.000001; i -= 1 / 60) game.update(Math.min(1 / 60, i), key)
    audio.update(game.motion, game.silent, game.world.travel)
  }
  view.render(game, dt, homeTime)
  if (game) {
    updateHud(game)
    saveScene(game)
    if (
      held &&
      game.found &&
      held.seed === game.seed &&
      game.mode === 'normal' &&
      journal.profile.discoveries[game.found]?.seed === game.seed
    ) {
      storePhoto(held.canvas, game.found, game.seed)
      held = null
    }
    if (game.phase === 'done' && !resultShown) {
      resultShown = true
      results(game)
    }
  }
}
screens()
view.render(null, 0, 0)
el('loading').hidden = true
if (debug) director()
requestAnimationFrame(frame)
