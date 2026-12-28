/**
 * Exercise the shipped, offline HTML with real browser input. No imports from
 * the game. Run "node tests/play.mjs" (or append seed names, --fast or --realtime).
 * By default seed 00000093 runs in real time. The other routes advance game
 * time by 240 ms per native frame without skipping the renderer or the physics.
 */
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const supported = ['00000093', '00000005', '00000004', '00000009']
const args = process.argv.slice(2)
const seeds = args.filter((a) => !a.startsWith('--'))
if (!seeds.length) seeds.push(...supported)
for (const seed of seeds) assert(supported.includes(seed), 'Unknown playthrough ' + seed)
const standalone = pathToFileURL(resolve('Beutsche Dahn.html')).href
await mkdir('evidence', { recursive: true })

// The only source of input to the RNG is external entropy for a new journey.
// Measure real frame intervals separately, even in accelerated runs.
function instrument({ seed, fast }) {
  const random = crypto.getRandomValues.bind(crypto)
  crypto.getRandomValues = (a) =>
    a instanceof Uint32Array && a.length === 1 ? a.fill(parseInt(seed, 16)) : random(a)
  const frame = requestAnimationFrame.bind(window)
  const frames = (window.testFrames = [])
  function tick() {
    frames.push(performance.now())
    frame(tick)
  }
  frame(tick)
  if (fast) {
    const origin = performance.now()
    window.requestAnimationFrame = (f) => frame(() => f(origin + frames.length * 240))
  }
}

function getState() {
  const visible = (q) => {
    const el = document.querySelector(q)
    return el?.getClientRects().length ? el : null
  }
  const station = visible('#objectives')
  const ride = visible('#ride')
  return {
    frame: window.testFrames.length,
    time: performance.now(),
    where: visible('#where')?.textContent || '',
    step: station?.dataset.step,
    chat: visible('#group')?.innerText,
    title: station?.querySelector('h3')?.textContent || '',
    goals: Array.from(station?.querySelectorAll('button[data-goal]') || [], (b) => ({
      label: b.innerText,
      near: b.classList.contains('near'),
    })),
    incident: ride?.querySelector('.ride-title')?.textContent,
    question: ride?.querySelector('.ride-question')?.textContent,
    clue: ride?.querySelector('.ride-clue')?.textContent,
    choices: Array.from(ride?.querySelectorAll('[data-ride]') || [], (b) => b.dataset.ride),
    result: visible('dialog[open] [data-act="home"]')?.closest('dialog').innerText,
  }
}

function answer(s, seed) {
  const { choices, question, clue } = s
  if (seed === '00000009' && choices.includes('map')) return 'map'
  if (choices.includes('wallet')) return seed === '00000004' ? 'name' : 'wallet'
  if (choices[0].startsWith('pin-')) {
    const [digits, entered] = clue.split('→').map((part) => part.match(/\d/g) || [])
    return 'pin-' + digits[entered.length]
  }
  if (choices.includes('Aachen')) return clue.includes('Bonn') ? 'Bonn' : 'Aachen'
  if (question.includes('weitere Personen')) return String(Number(question.match(/\d+/)[0]) + 1)
  const selected = ['today', 'driver', 'radio', 'receipt', 'hand', 'open', 'close'].find((a) =>
    choices.includes(a),
  )
  assert(selected, 'Unexpected question ' + JSON.stringify(s))
  return selected
}

const shots = {
  'Der Zug fährt ab …': 'gleis-6-departure',
  'Kein Lokführer · Türen verriegelt': 'gleis-4-driver',
  'Dieser Zug bleibt stehen': 'gleis-4-options',
  'Dein Nahverkehrsticket im ICE': 'gleis-7-ice',
  'Besorge einen Nachweis': 'proof',
  'Der erste Bus ist voll': 'bus-full',
  'Ein Platz ist noch frei': 'second-bus',
  'Anzeige und Ansage widersprechen sich': 'wrong-destination',
  'Dein Wagen 14 fehlt': 'short-train',
  'Der Zug wird geteilt': 'split',
  'Kontrolle im Funkloch': 'ticket',
  'Halt auf freier Strecke': 'signal',
  'Kaffee von Hand': 'coffee',
  'Der Scanner erkennt dein Ticket nicht': 'gleis-4-scanner',
  'Automat · Was möchtest du drucken?': 'ticket-machine',
  'Tausche die Quittung ein': 'travel-desk',
  'Wähle die Umleitung': 'gleis-6-last-car',
  'Wie öffnet man eine Tür?': 'gleis-7-conductor',
  'Der Schaffner zeigt nach hinten': 'gleis-7-call-button',
  'Du bist in Wuppertal Hbf': 'wuppertal',
  'Nimm die Verbindung zurück nach Köln': 'wuppertal-transfer',
}

async function play(browser, seed) {
  const keyboard = seed === supported[0],
    touch = seed === supported[1],
    transfer = seed === '00000009'
  const fast = args.includes('--fast') || (!keyboard && !args.includes('--realtime'))
  const viewport = touch ? { width: 1024, height: 720 } : { width: 1368, height: 912 }
  const page = await browser.newPage({ offline: true, viewport, hasTouch: touch })
  page.setDefaultTimeout(15000)
  const name = 'evidence/' + seed + '-'
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  const report = {
    seed,
    browser: browser.version(),
    viewport,
    offline: true,
    clock: fast ? '240 ms per native animation frame' : 'native',
    input: keyboard
      ? 'keyboard and mouse'
      : touch
        ? 'touch'
        : transfer
          ? 'number keys, Q and mouse'
          : 'mouse',
    events: [],
    screenshots: [],
    errors,
  }
  const photo = async (id) => {
    const path = name + id + '.png'
    if (report.screenshots.includes(path)) return
    // At 240 ms per frame the four-second reply vanishes before a 300 ms
    // CSS entrance is finished. Capture the settled overlay for these shots.
    await page.screenshot({ path, animations: fast && id.startsWith('travel-group') ? 'disabled' : 'allow' })
    report.screenshots.push(path)
  }
  const activate = async (selector) => {
    const button = page.locator(selector + ':visible').first()
    if (touch) await button.tap()
    else {
      await button.click()
      await page.mouse.move(1, 1)
    }
  }
  try {
    await page.addInitScript(instrument, { seed, fast })
    await page.goto(standalone)
    await page.locator('#menu').waitFor()
    await page.evaluate(() => document.fonts.ready)
    report.renderer = await page.evaluate(() => {
      const gl = document.querySelector('canvas#world').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL || gl.RENDERER)
    })
    console.log(seed, report.clock, report.renderer)
    await activate('[data-act="play"]')
    await page.locator('#objectives button[data-goal="0"]').waitFor()
    const start = await page.evaluate(getState)
    let endFrame = 0
    const seconds = (s) => Math.round((s.time - start.time) / 10) / 100
    const elapsed = (s) => (fast ? (s.frame - start.frame) * 0.24 : seconds(s))
    const delay = async (ms) => {
      if (!fast) return page.waitForTimeout(ms)
      await page.evaluate(
        (n) =>
          new Promise((resolve) => {
            function next() {
              if (--n <= 0) resolve()
              else requestAnimationFrame(next)
            }
            requestAnimationFrame(next)
          }),
        Math.ceil(ms / 240),
      )
    }
    const log = (s, details) => {
      const row = { seconds: seconds(s), where: s.where, ...details }
      report.events.push(row)
      console.log(seed, JSON.stringify(row))
    }
    if (keyboard) {
      for (const [code, ms, sprint] of [
        ['w', 1150],
        ['s', 840],
        ['w', 1450, true],
      ]) {
        if (sprint) await page.keyboard.down('Shift')
        await page.keyboard.down(code)
        await delay(ms)
        await page.keyboard.up(code)
        if (sprint) await page.keyboard.up('Shift')
        const s = await page.evaluate(getState)
        log(s, { key: sprint ? 'Shift+W' : code, goal: s.goals[0].label })
      }
      assert.notEqual(start.goals[0].label, report.events.at(-1).goal, 'movement did not update distance')
    }
    let previous = '',
      where = '',
      started = 0
    const attempted = new Set(),
      reached = new Set()
    while (true) {
      await page.waitForTimeout(fast ? 22 : 96)
      const s = await page.evaluate(getState)
      assert.deepEqual(errors, [])
      if (transfer && s.chat?.includes('Waffeln') && !report.groupReply) {
        await photo('travel-group')
        assert.match(s.chat, /Q\s*Gleis 4/)
        await page.keyboard.press('q')
        log(s, { control: 'Q', question: s.chat, answer: 'Gleis 4' })
        report.groupReply = 'Gleis 4'
        await delay(700)
        await photo('travel-group-reply')
        continue
      }
      if (s.result) {
        report.outcome = s.result
        report.wallSeconds = seconds(s)
        endFrame = s.frame
        log(s, { result: s.result })
        await page.waitForTimeout(380)
        await photo('result')
        break
      }
      const signature = JSON.stringify([s.step, s.title, s.incident, s.question, s.clue])
      if (signature !== previous) {
        previous = signature
        started = elapsed(s)
        log(s, { stage: s.title || s.incident || 'in transit', question: s.question, clue: s.clue })
      }
      assert(elapsed(s) - started < 115 && seconds(s) < 540, 'No progress ' + JSON.stringify(s))
      if (where !== s.where) {
        where = s.where
        if (where) log(s, { location: where })
        if (keyboard && where === 'Treppe · 6' && /deinen RE/.test(s.title)) {
          await delay(1650)
          await photo('stairs')
        }
        if (keyboard && where === 'Osthalle' && /Ersatzverbindung/.test(s.title)) {
          await delay(3200)
          await photo('bridge')
        }
        if (transfer && where === 'Westpassage') {
          await delay(2400)
          await photo('west-passage')
        }
      }
      if (s.choices.length) {
        const action = answer(s, seed)
        if (action === 'close') {
          await page.locator('#ride .ride-meter.hit').waitFor()
        } else {
          const digit = action.startsWith('pin-')
          await delay(fast ? (digit ? 450 : 1800) : digit ? 1000 : 3500)
          if (shots[s.incident]) await photo(shots[s.incident])
          if (action === 'today') await photo('ticket-selection')
          if (action === 'open') await photo('coffee-order')
        }
        if (transfer) {
          const number = String(s.choices.indexOf(action) + 1)
          log(s, { control: number, answer: action })
          await page.keyboard.press(number)
        } else {
          log(s, { answer: action })
          await activate('[data-ride="' + action + '"]')
        }
        continue
      }
      if (!s.title) continue
      if (!s.goals.length) {
        if (keyboard && shots[s.title] && elapsed(s) - started > 1.45) await photo(shots[s.title])
        continue
      }
      const secondOption = transfer
        ? /Was möchtest du drucken|Wie öffnet man|Jetzt einsteigen/.test(s.title)
        : /widersprechen|Wagen 14/.test(s.title)
      const index = secondOption ? 1 : 0
      const goal = s.goals[index]
      const key = s.step + '-' + goal.near
      if (attempted.has(key)) continue
      attempted.add(key)
      const automatic = /^(Erreiche |Ersatzverbindung auf )/.test(s.title)
      const readTime = s.goals.length > 1 ? 3500 : automatic ? 700 : 2500
      await delay(fast ? (goal.near || s.goals.length > 1 ? 1600 : 700) : readTime)
      const photoOnArrival = transfer && /Tausche|Schaffner zeigt|Nimm die Verbindung/.test(s.title)
      if (shots[s.title] && (!photoOnArrival || goal.near)) await photo(shots[s.title])
      const shortcut = keyboard && index === 0 ? 'e' : transfer && s.goals.length > 1 ? String(index + 1) : ''
      log(s, {
        control: shortcut.toUpperCase() || (touch ? 'tap' : 'click'),
        near: goal.near,
        goal: goal.label,
      })
      if (shortcut) await page.keyboard.press(shortcut)
      else await activate('#objectives button[data-goal="' + index + '"]')
      reached.add(s.title)
    }
    const frames = await page.evaluate(([i, j]) => window.testFrames.slice(i, j), [start.frame - 1, endFrame])
    const fps = (a) => Math.round((10000 * (a.length - 1)) / (a.at(-1) - a[0])) / 10
    const deltas = frames
      .slice(1)
      .map((t, i) => t - frames[i])
      .sort((a, b) => a - b)
    report.canvas = await page.locator('#world').evaluate((el) => ({ width: el.width, height: el.height }))
    report.frameCount = frames.length
    report.p95FrameMs = Math.round(deltas[Math.floor(deltas.length * 0.95)])
    report.wallFps = {
      fullRun: fps(frames),
      firstEightSeconds: fps(frames.filter((t) => t - frames[0] <= 8000)),
    }
    console.log(seed, report.wallFps)
    assert(report.outcome.includes(seed))
    assert.match(report.outcome, touch ? /Breslauer Platz/i : /Köln/i)
    if (keyboard || transfer) {
      const platforms = report.events.map((e) => e.location).filter((l) => /^Gleis /.test(l))
      assert.deepEqual(
        platforms,
        transfer
          ? ['Gleis 4', 'Gleis 6', 'Gleis 7', 'Gleis 4', 'Gleis 6']
          : ['Gleis 6', 'Gleis 4', 'Gleis 7'],
      )
    }
    if (transfer) {
      assert(report.events.some((e) => e.stage === 'Halt auf freier Strecke'))
      assert.match(report.outcome, /Über Wuppertal Hbf nach Köln/)
      assert.match(report.outcome, /Mit der Reisegruppe gespart\s*1 min/)
      for (const summary of [
        'Quittung eingetauscht',
        'Eine Reservierung ohne Wagen',
        'Notruf für die Tür',
        'Anschluss für 3 Personen gesichert',
        'Anschluss zurück nach Köln',
      ])
        assert(report.outcome.includes(summary), summary)
    } else if (!touch) {
      const incidents = new Set(report.events.map((e) => e.stage))
      assert(incidents.has('Kontrolle im Funkloch'))
      assert(incidents.has(keyboard ? 'Halt auf freier Strecke' : 'Kaffee von Hand'))
    }
    for (const stage of transfer
      ? [
          'Tausche die Quittung ein',
          'Der Schaffner zeigt nach hinten',
          'Du bist in Wuppertal Hbf',
          'Nimm die Verbindung zurück nach Köln',
        ]
      : keyboard
        ? ['Der Zug ist weg', 'Dieser Zug bleibt stehen', 'Dein Nahverkehrsticket im ICE', 'Jetzt einsteigen']
        : touch
          ? ['Der erste Bus ist voll', 'Ein Platz ist noch frei']
          : ['Anzeige und Ansage widersprechen sich', 'Dein Wagen 14 fehlt', 'Der Zug wird geteilt'])
      assert(reached.has(stage), stage)
    assert.deepEqual(errors, [])
  } catch (err) {
    await photo('failure').catch(() => {})
    throw err
  } finally {
    await writeFile(name + 'report.json', JSON.stringify(report, null, 2) + '\n')
    await page.close()
  }
}

const browser = await chromium.launch({
  channel: process.env.BD_BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const seed of seeds) await play(browser, seed)
} finally {
  await browser.close()
}
