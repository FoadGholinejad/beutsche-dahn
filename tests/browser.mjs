import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveKey, ids, secrets } from '../src/systems.ts'
await mkdir('.qa', { recursive: true })
const browser = await chromium.launch({
  channel: process.env.BD_BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
let server
const errors = []
const page = await browser.newPage({ viewport: { width: 1200, height: 740 }, acceptDownloads: true })
page.on('pageerror', (err) => errors.push(err))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const photo = async (name) => page.screenshot({ path: '.qa/' + name + '.png' })
const click = (act) =>
  page
    .locator('[data-act="' + act + '"]:visible')
    .first()
    .click({ timeout: 20000 })
const profile = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), saveKey)
const checkFile = async (action, name) => {
  const event = page.waitForEvent('download', { timeout: 15000 })
  await click(action)
  const file = await event
  await file.saveAs('.qa/' + name + '.png')
  const bytes = await readFile('.qa/' + name + '.png')
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG')
  assert.ok(bytes.length > 20000, 'empty image')
}
try {
  const path = pathToFileURL(resolve('Beutsche Dahn.html')).href
  await page.addInitScript(() => {
    // Fixed external entropy in a disposable browser tests a real production roll.
    const real = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? a.fill(721) : real(a))
  })
  await page.goto(path + '?director')
  await page.waitForSelector('#menu', { timeout: 10000 })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.locator('#seed-field,#scenario,#chain,[data-act="practice"]').count(), 0)
  await photo('menu-final')
  await page.setViewportSize({ width: 390, height: 844 })
  await photo('mobile-final')
  await page.setViewportSize({ width: 1100, height: 680 })
  await click('collection')
  assert.equal(await page.locator('dialog .card').count(), ids.length)
  const locked = await page.locator('dialog').textContent()
  for (const s of Object.values(secrets)) {
    assert.ok(!locked.includes(s.name))
    assert.ok(!locked.includes(s.achievement))
  }
  await click('close')
  await click('play')
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog[open]')
  await click('settings')
  await click('pref-performance')
  await click('close')
  await click('continue')
  await checkFile('capture', 'no-hud')
  await page.keyboard.press('h')
  assert.equal(await page.locator('#hud').isVisible(), false)
  await page.keyboard.press('h')
  await page.waitForSelector('#board', { timeout: 40000 })
  await photo('boarding-final')
  await click('board')
  await page.waitForSelector('#onboard:not([hidden])', { timeout: 30000 })
  await click('seat')
  await page.waitForTimeout(1700)
  await photo('seat-final')
  await page.waitForSelector('#onboard:not([hidden])', { timeout: 25000 })
  await click('wifi')
  await page.waitForSelector('#phone:not([hidden])', { timeout: 5000 })
  await page.waitForSelector('dialog[open]', { timeout: 65000 })
  assert.match(await page.locator('dialog').textContent(), /UNREALISTISCHES SPIELERLEBNIS ERKANNT/)
  const saved = await profile()
  assert.equal(saved.journeys, 1)
  assert.equal(saved.discoveries.perfect.delay, 0)
  await checkFile('card', 'souvenir')
  console.log('Portable file, HUD-free PNG, travel, discovery, stats and event card passed')
  await page.reload()
  await click('collection')
  assert.equal(await page.locator('.card.unlocked').count(), 1)
  await click('memory-perfect')
  await click('replay')
  await page.waitForSelector('dialog[open]', { timeout: 125000 })
  assert.deepEqual(await profile(), saved)
  console.log('Replayed completed story without committing another result')
  server = await createServer({
    server: { port: 5199, hmr: false, watch: null, host: '127.0.0.1' },
    cacheDir: '.qa/vite-browser',
  })
  await server.listen()
  await page.goto(server.resolvedUrls.local[0] + '?director')
  await page.waitForSelector('dialog[open]', { timeout: 20000 })
  assert.equal(await page.locator('dialog [data-act^="test-"]').count(), ids.length)
  await click('test-apocalypse')
  await page.waitForTimeout(3600)
  await photo('test-scene')
  await page.keyboard.press('Escape')
  await click('director')
  assert.equal(await profile(), null)
  // Carry the actual unlocked card into the disposable Vite origin. Only this
  // final practice journey uses a fast animation clock, to finish the entire
  // bus route and verify that committing the result leaves the save untouched.
  await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [saveKey, saved])
  await page.addInitScript(() => {
    const frame = requestAnimationFrame.bind(window)
    let timestamp = performance.now(),
      last = -1
    window.requestAnimationFrame = (fn) =>
      frame((t) => {
        if (t !== last) timestamp += 240
        last = t
        fn(timestamp)
      })
  })
  await page.reload()
  const field = page.locator('#seed-field')
  const scenario = page.locator('#scenario')
  const chain = page.locator('#chain')
  await field.waitFor()
  assert.equal(await field.inputValue(), '00000093')
  assert.equal(await scenario.inputValue(), '')
  assert.match(await chain.textContent(), /Gleis 6 → 4 → 7.*Lokführer krank/)
  await field.fill('00000004')
  assert.match(await chain.textContent(), /Gleis 6 → 7 → 4.*Vier Wagen zu wenig/)
  await field.fill('00000093')
  const options = await scenario.locator('option').evaluateAll((nodes) => nodes.map((n) => [n.value, n.text]))
  assert.equal(new Set(options.map(([id]) => id)).size, 20)
  for (const [id, label] of options) {
    if (!id) continue
    await scenario.selectOption(id)
    assert.ok((await chain.textContent()).includes(label), 'missing scenario ' + label)
  }
  await scenario.selectOption('busFull')
  await photo('practice-chain')
  await click('practice')
  const goal = (label, near = false) =>
    page
      .locator('#objectives button' + (near ? '.near' : ''))
      .filter({ hasText: label })
      .click()
  await goal('Zum Zug')
  await goal('Ersatzverbindung wählen', true)
  await goal('Zum Bahnsteig')
  await goal('Anstellen')
  await goal('Anstellen', true)
  await goal('Zusatzbus anfordern', true)
  await goal('Nach Köln einsteigen', true)
  await page.locator('dialog[open] [data-act="director"]').waitFor()
  assert.match(
    await page.locator('dialog').textContent(),
    /Breslauer Platz.*00000093.*Vorschau ohne Fortschritt/,
  )
  assert.deepEqual(await profile(), saved)
  assert.deepEqual(errors, [])
  console.log(
    'Production exclusion, rare preview, 19 scenario previews and a complete save-safe practice trip passed',
  )
} finally {
  await browser.close()
  await server?.close()
}
