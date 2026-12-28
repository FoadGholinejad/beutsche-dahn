// Produce an offline gallery from only the files and DOM text recorded by Chrome.
import { readFile, writeFile, access } from 'node:fs/promises'
import { basename } from 'node:path'
import assert from 'node:assert/strict'
const escape = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const cases = {
  '00000093': [
    'The empty cab',
    '6 → 4 → 7',
    'The doors closed as the passenger arrived at 6. At 4 the replacement train stopped and its driver called in sick. The passenger followed the crowd to 7, asked the conductor to accept a local ticket on the ICE and photographed the departure board as proof. On board, they unlocked the offline ticket and contacted the driver by radio to protect a connection for three.',
  ],
  '00000005': [
    'The last bus seat',
    '6 → 7 → Bussteig B',
    'The early departure sent everyone to 7. That service was cancelled. The passenger crossed the station to the south exit, joined a full bus queue, requested a second bus and took the last seat to Breslauer Platz.',
  ],
  '00000004': [
    'The missing carriage',
    '6 → 7 → 4',
    'The announcement contradicted the Hamm destination display. The passenger asked the conductor, exchanged a reservation for the missing carriage 14, and boarded the front section for Köln. On board, they operated the coffee valve and used a payment receipt to look up the ticket.',
  ],
  '00000009': [
    'The wrong terminus',
    '4 → 6 → 7 · Wuppertal 4 → 6',
    'The passenger helped the group, traded a zero-euro receipt at the travel desk and searched for the missing carriage. They took the west ramp to 7 and tried the call button at the rear. After checking the map during a signal stop, they reached Wuppertal and walked from 4 to 6 for the return train to Köln.',
  ],
}
const captions = {
  stairs: 'Down the east stairs',
  'gleis-6-departure': 'Gleis 6 · Early departure',
  bridge: 'East concourse · Running to 4',
  'gleis-4-driver': 'Gleis 4 · Sick driver',
  'gleis-4-options': 'Gleis 4 · Three alternatives',
  'gleis-7-ice': 'Gleis 7 · Local ticket on an ICE',
  proof: 'Proof of delay',
  ticket: 'Inspection without a signal',
  'ticket-selection': 'Choosing the offline ticket',
  signal: 'Stop between stations',
  result: 'Final journey record',
  'bus-full': 'Bussteig B · Full bus',
  'second-bus': 'Replacement for the replacement',
  'wrong-destination': 'Destination mismatch',
  'short-train': 'Missing carriage 14',
  split: 'Choosing the train section',
  coffee: 'Broken coffee machine',
  'coffee-order': 'The manual valve',
  'travel-group': 'Passenger request',
  'travel-group-reply': 'One minute saved',
  'gleis-4-scanner': 'Gleis 4 · Scanner failure',
  'ticket-machine': 'Ticket machine',
  'travel-desk': 'Exchange at the travel desk',
  'gleis-6-last-car': 'Gleis 6 · End of the train',
  'west-passage': 'West passage and ramps',
  'gleis-7-conductor': 'Gleis 7 · Locked doors',
  'gleis-7-call-button': 'Calling at the rear door',
  wuppertal: 'Unscheduled terminus',
  'wuppertal-transfer': 'Gleis 6 · The return connection',
}
const reports = []
for (const seed of Object.keys(cases)) {
  const log = JSON.parse(await readFile('evidence/' + seed + '-report.json', 'utf8'))
  assert.equal(log.seed, seed)
  assert.equal(log.offline, true)
  assert.deepEqual(log.errors, [])
  assert(log.outcome.includes(seed))
  for (const path of log.screenshots) await access(path)
  reports.push(log)
}
const html = reports
  .map((log) => {
    const { seed, outcome } = log
    const [title, path, narrative] = cases[seed]
    const lines = outcome.split(/\r?\n/)
    const detail = (key) => {
      const position = lines.indexOf(key)
      assert(position >= 0 && lines[position + 1], seed + ' missing ' + key)
      return lines[position + 1]
    }
    assert.match(detail('Ankunft'), /^\d{2}:\d{2} Uhr$/)
    const photos = log.screenshots
      .map((file) => {
        const name = basename(file)
        const description = captions[name.slice(9, -4)] || name
        return (
          '<figure><a href="' +
          escape(name) +
          '"><img loading="lazy" src="' +
          escape(name) +
          '" alt="' +
          escape(description) +
          '"></a><figcaption>' +
          escape(description) +
          '</figcaption></figure>'
        )
      })
      .join('')
    const result = seed === '00000005' ? 'Breslauer Platz' : 'Köln Hbf'
    const stats = [
      result + ' · ' + detail('Ankunft'),
      '+' + detail('Verspätung'),
      detail('Zu Fuß') + ' on foot',
      detail('Spielzeit') + ' in game',
    ].filter((s) => s.trim() !== 'in game')
    const locations = log.events
      .filter((row) => row.location)
      .map((row) => row.location)
      .join(' → ')
    return (
      '<section id="s' +
      seed +
      '"><div class="over">SEED ' +
      seed +
      ' &nbsp; / &nbsp; ' +
      escape(path) +
      '</div><h2>' +
      title +
      '</h2>' +
      '<p>' +
      narrative +
      '</p><div class="stats">' +
      stats.map((s) => '<strong>' + escape(s) + '</strong>').join('') +
      '</div>' +
      '<div class="meta">' +
      escape(log.input) +
      ' · ' +
      escape(log.clock) +
      ' · ' +
      log.wallSeconds +
      ' seconds wall time · ' +
      log.canvas.width +
      ' × ' +
      log.canvas.height +
      ' · ' +
      log.wallFps.fullRun +
      ' FPS · ' +
      log.p95FrameMs +
      ' ms p95</div>' +
      '<div class="photos">' +
      photos +
      '</div><details><summary>Recorded route and result</summary><p>' +
      escape(locations) +
      '</p><pre lang="de">' +
      escape(outcome) +
      '</pre></details><footer><a href="' +
      seed +
      '-report.json">Chrome log ↗</a><a href="#top">Back to routes ↑</a></footer></section>'
    )
  })
  .join('')
const doc =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beutsche Dahn · Four trips from Dortmund</title><style>' +
  'body{margin:0;color:#142744;background:#f3f5f7;font:17px/1.53 Segoe UI,Arial,sans-serif}main,header>div{max-width:1180px;margin:auto;padding:32px 5%}header{background:#102641;color:#fff}h1,h2{font-weight:800;letter-spacing:-.04em;margin:8px 0;line-height:1.04}h1{font-size:clamp(38px,6vw,78px)}h2{font-size:clamp(30px,4vw,47px)}.over{font-weight:760;letter-spacing:.1em;color:#345a8a;font-size:14px}header .over{color:#ffd450}p{max-width:860px}a{color:#0e529f;font-weight:650}nav,.stats,footer{display:flex;gap:12px;flex-wrap:wrap}nav a{padding:10px 16px;color:#102641;background:#ffcf42;text-decoration:none;border-radius:8px}section{padding:22px 0 42px;border-bottom:1px solid #bec9d5;margin-bottom:32px}strong{background:#dce7f3;border-radius:6px;padding:5px 10px}strong:first-child{background:#12645b;color:white}.meta{margin:15px 0 18px;font-size:15px;color:#40546c}.photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:18px}figure{margin:0;background:white;overflow:hidden;border-radius:12px;box-shadow:0 2px 6px #18335616}img{display:block;width:100%;height:auto}figcaption{padding:11px 16px;font-weight:660;font-size:15px}details{padding:20px 0}summary{cursor:pointer;font-weight:700}pre{white-space:pre-wrap;line-height:1.5}footer{justify-content:space-between;font-size:15px}header p{color:#e2edfa}</style>' +
  '<header id="top"><div><div class="over">BEUTSCHE DAHN &nbsp; / &nbsp; OFFLINE CHROME PLAYTEST</div><h1>Four trips from Dortmund</h1><p>Choose a seed to see the route, decisions and result. Open any screenshot for the full frame. Each trip started from Reise starten with a controlled random seed in an isolated browser profile.</p><nav>' +
  reports.map((r) => '<a href="#s' + r.seed + '">' + r.seed + '</a>').join('') +
  '</nav></div></header><main>' +
  html +
  '<h2>How to read the results</h2><p>Playwright controlled the real standalone file in headless Chrome with the network offline. The test read visible game controls and sent keyboard, mouse or emulated touch input. It never selected a developer scene. The locations and results above come from the game display.</p><p>Native runs use the browser clock. Accelerated runs advance the simulation by 240 ms per animation frame. FPS measures browser frame callbacks over wall time. The 95th percentile gives the frame interval that 95% of the samples met or beat. These figures apply to the tested viewports. Only native runs are suitable for measuring real-time play. Accelerated runs may also share the GPU with the browser regression suite. Touch was emulated.</p><p>Chrome ' +
  escape(reports[0].browser) +
  ' · ' +
  escape(reports[0].renderer) +
  '</p></main></html>'
await writeFile('evidence/Playtest.html', doc)
console.log(
  'Report ready with',
  reports.reduce((n, r) => n + r.screenshots.length, 0),
  'screenshots.',
)
