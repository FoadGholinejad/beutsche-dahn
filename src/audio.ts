export type SoundEffect =
  | 'ding'
  | 'door'
  | 'whistle'
  | 'brake'
  | 'applause'
  | 'phone'
  | 'coffee'
  | 'lift'
  | 'wind'
  | 'horn'
  | 'party'
  | 'step'
  | 'shutter'
export type Speaker = 'pa' | 'driver' | 'passenger' | 'staff'

// The cues share a recording, with a quiet guard interval between samples.
// Times refer to decoded sound in seconds, before playback-rate adjustment.
const cues = {
  door: [0, 1.9, 0.74],
  whistle: [2.1, 1.3, 0.56],
  brake: [3.6, 4.4, 0.58],
  applause: [8.2, 5.5, 1.2],
  coffee: [13.9, 0.9, 0.85],
  horn: [15, 1.8, 0.57],
  party: [17, 1.2, 0.62],
  step: [18.4, 0.5, 0.28],
  stepB: [19.1, 0.5, 0.28],
  shutter: [19.8, 1, 0.72],
  bell: [21, 0.5, 0.82],
  wind: [21.7, 7, 0.68],
} as const
type Cue = keyof typeof cues

const voices = {
  pa: { index: 0, rate: 1.05, pitch: 1.06, volume: 0.94 },
  driver: { index: 1, rate: 1.04, pitch: 0.86, volume: 0.9 },
  passenger: { index: 2, rate: 0.94, pitch: 0.96, volume: 0.58 },
  staff: { index: 3, rate: 1, pitch: 1.13, volume: 0.87 },
}

// Media modules are fetched only after a gesture and are safe to run offline
// without relying on the browser to hand a separate media URL back to the game.
const files = {
  effects: () => import('./audio/effects.mp3?inline'),
  platform: () => import('./audio/platform.mp3?inline'),
  train: () => import('./audio/train.mp3?inline'),
}

async function load(context: AudioContext, name: keyof typeof files) {
  try {
    const response = await fetch((await files[name]()).default)
    if (response.ok) return await context.decodeAudioData(await response.arrayBuffer())
  } catch {
    // Audio support or individual assets can be missing. Captions and scene
    // clocks stay independent of all sound loads and playback callbacks.
  }
}

function layer(context: AudioContext, out: AudioNode, name: 'platform' | 'train') {
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const volume = context.createGain()
  volume.gain.value = 0
  filter.frequency.value = 14000
  filter.Q.value = 0.25
  source.connect(filter).connect(volume).connect(out)
  source.loop = true
  void load(context, name).then((buffer) => {
    if (!buffer) return
    source.buffer = buffer
    source.start()
  })
  return { gain: volume.gain, rate: source.playbackRate, cutoff: filter.frequency }
}

function buildMixer() {
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = 0.85
  master.connect(context.createDynamicsCompressor()).connect(context.destination)
  const ambience = context.createGain()
  ambience.connect(master)
  return {
    context,
    master,
    ambience,
    effects: load(context, 'effects'),
    platform: layer(context, ambience, 'platform'),
    train: layer(context, ambience, 'train'),
  }
}

export class GameAudio {
  private mixer?: ReturnType<typeof buildMixer>
  private enabled = true
  private paused = false
  private started = false
  private velocity = -1
  private indoors = false
  private silent = false
  private left = false
  private session = 0
  private active = new Set<AudioBufferSourceNode>()
  private utterance?: SpeechSynthesisUtterance

  // Called in a user gesture. A suspended tab may need another gesture.
  unlock() {
    if (!this.enabled || this.paused) return
    if (!this.started) {
      this.started = true
      window.speechSynthesis?.getVoices()
      try {
        this.mixer = buildMixer()
        this.update(0, false, false)
      } catch {
        /* still allow spoken dialogue */
      }
    }
    const context = this.mixer?.context
    if (context && context.state !== 'running') void context.resume().catch(() => {})
  }

  setEnabled(enabled: boolean) {
    if (enabled === this.enabled) return
    this.enabled = enabled
    if (!enabled) this.reset()
    else this.unlock()
    this.syncPlayback()
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    if (this.utterance) {
      if (paused) window.speechSynthesis.pause()
      else window.speechSynthesis.resume()
    }
    this.syncPlayback()
  }

  private syncPlayback() {
    const context = this.mixer?.context
    if (!context) return
    const op = this.enabled && !this.paused ? context.resume() : context.suspend()
    void op.catch(() => {})
  }

  update(motion: number, silent: boolean, indoors: boolean) {
    const m = this.mixer
    if (!m) return
    const speed = Math.round(Math.max(0, Math.min(motion, 1)) * 100) / 100
    if (speed === this.velocity && this.indoors === indoors && this.silent === silent) return
    const now = m.context.currentTime
    const fade = silent ? 0.012 : 0.16
    m.platform.gain.setTargetAtTime(silent ? 0 : indoors ? 0.14 : 0.51, now, fade)
    m.train.gain.setTargetAtTime(silent ? 0 : Math.sqrt(speed) * (indoors ? 0.92 : 0.66), now, fade)
    m.train.rate.setTargetAtTime(0.45 + speed * 0.68, now, 0.11)
    if (this.indoors !== indoors) {
      m.platform.cutoff.setTargetAtTime(indoors ? 630 : 14000, now, 0.15)
      m.train.cutoff.setTargetAtTime(indoors ? 3400 : 14000, now, 0.15)
    }
    this.velocity = speed
    this.silent = silent
    this.indoors = indoors
  }

  play(sfx: SoundEffect) {
    const m = this.mixer
    if (!m || this.paused || !this.enabled || (sfx === 'step' && this.silent)) return
    const session = this.session
    const requested = m.context.currentTime
    void m.effects.then((buffer) => {
      if (!buffer || this.session !== session || this.paused || !this.enabled) return
      const { context } = m
      const now = context.currentTime
      // Discard stale cues if the player advanced while decoding the first file.
      if (now - requested > 0.4) return
      const sample = (name: Cue, speed = 1, delay = 0, volume = 1) => {
        const [from, length, level] = cues[name]
        const clip = context.createBufferSource()
        clip.buffer = buffer
        clip.playbackRate.value = speed
        const gain = context.createGain()
        gain.gain.value = level * volume
        clip.connect(gain).connect(m.master)
        this.active.add(clip)
        clip.onended = () => this.active.delete(clip)
        clip.start(now + delay, from, length)
      }
      switch (sfx) {
        case 'step':
          this.left = !this.left
          sample(this.left ? 'step' : 'stepB', this.left ? 1.2 : 1.12)
          break
        case 'ding':
          sample('bell', 0.86)
          sample('bell', 0.65, 0.25)
          break
        case 'phone':
          sample('bell', 1.55, 0, 0.86)
          sample('bell', 2, 0.125, 0.85)
          break
        case 'lift':
          sample('bell')
          sample('door', 0.84, 0.33, 0.85)
          break
        default:
          sample(sfx)
      }
    })
  }

  private duck(speaking: boolean) {
    const m = this.mixer
    if (m) m.ambience.gain.setTargetAtTime(speaking ? 0.29 : 1, m.context.currentTime, speaking ? 0.06 : 0.26)
  }

  private stopSpeech() {
    if (!this.utterance) return
    this.utterance = undefined
    window.speechSynthesis.cancel()
    if (window.speechSynthesis.paused) window.speechSynthesis.resume()
    this.duck(false)
  }

  say(text: string, voice: Speaker) {
    if (!this.started || !this.enabled || this.paused || !text.trim()) return
    const speech = window.speechSynthesis
    if (!speech || typeof SpeechSynthesisUtterance === 'undefined') return
    this.stopSpeech()
    const line = new SpeechSynthesisUtterance(text)
    const settings = voices[voice]
    // Browser voices can load asynchronously. Prefer offline German voices.
    const german = speech
      .getVoices()
      .filter((v) => /^de(?:[-_]|$)/i.test(v.lang))
      .sort((a, b) => Number(b.localService) - Number(a.localService))
    line.lang = 'de-DE'
    if (german.length) line.voice = german[settings.index % german.length]
    line.pitch = settings.pitch
    line.rate = settings.rate
    line.volume = settings.volume
    this.utterance = line
    line.onstart = () => {
      if (this.utterance === line) this.duck(true)
    }
    line.onend = line.onerror = () => {
      if (this.utterance !== line) return
      this.utterance = undefined
      this.duck(false)
    }
    speech.speak(line)
  }

  reset() {
    this.session++
    this.stopSpeech()
    for (const clip of this.active) clip.stop()
    this.active.clear()
    this.left = false
    this.update(0, false, false)
  }
}
