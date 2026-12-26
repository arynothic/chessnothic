'use client'
export type Sound =
  | 'move' | 'capture' | 'castle' | 'check' | 'end' | 'tick'
  | 'promote' | 'premove' | 'illegal' | 'lowTime' | 'start' | 'draw' | 'notify'
export const soundPacks = { wood: 'Wood', glass: 'Glass', classic: 'Classic', silent: 'Silent' }
export type SoundPack = keyof typeof soundPacks
export interface SoundOptions { pack?: SoundPack; /** Seconds to wait before the cue starts. */ delay?: number }

/** A piece striking the board. `pitch`, `gain` and `weight` scale the pack's own tone, level and decay. */
interface Hit { at: number; pitch: number; gain: number; weight?: number; dull?: boolean }
interface Tone { at: number; frequency: number; gain: number; duration: number }
interface Cue { hits?: Hit[]; tones?: Tone[] }
const chime = (step: number, duration: number, gain: number, ...frequencies: number[]): Tone[] =>
  frequencies.map((frequency, index) => ({ at: index * step, frequency, gain, duration }))
const cues: Record<Sound, Cue> = {
  move: { hits: [{ at: 0, pitch: 1, gain: 1 }] },
  capture: { hits: [{ at: 0, pitch: 1.16, gain: .8, weight: .8 }, { at: .036, pitch: .7, gain: 1.2, weight: 1.5 }] },
  castle: { hits: [{ at: 0, pitch: 1, gain: .9 }, { at: .088, pitch: 1.13, gain: 1 }] },
  check: { hits: [{ at: 0, pitch: 1.05, gain: 1 }], tones: chime(.012, .3, .075, 880, 1318.5) },
  promote: { hits: [{ at: 0, pitch: 1, gain: .8 }], tones: chime(.055, .32, .075, 523.25, 659.25, 783.99, 1046.5) },
  premove: { hits: [{ at: 0, pitch: 1.55, gain: .35, weight: .5 }] },
  illegal: { hits: [{ at: 0, pitch: .42, gain: .75, weight: 1.7, dull: true }] },
  tick: { hits: [{ at: 0, pitch: 2.1, gain: .38, weight: .6 }] },
  lowTime: { hits: [{ at: 0, pitch: 2.1, gain: .5, weight: .7 }, { at: .12, pitch: 1.8, gain: .5, weight: .7 }] },
  start: { hits: [{ at: 0, pitch: 1, gain: .6 }], tones: chime(.09, .34, .08, 392, 587.33) },
  draw: { tones: chime(.13, .42, .08, 440, 440) },
  end: { tones: chime(.085, .55, .08, 392, 523.25, 659.25) },
  notify: { tones: chime(.08, .22, .07, 659.25, 880) },
}

interface Timbre {
  base: number
  /** Body resonances as [frequency ratio, level, decay in seconds]. */
  modes: [number, number, number][]
  noise: { type: BiquadFilterType; frequency: number; q: number; gain: number; decay: number }
  wave: OscillatorType
  level: number
}
const timbres: Record<Exclude<SoundPack, 'silent'>, Timbre> = {
  wood: {
    base: 295, modes: [[1, .62, .07], [2.42, .34, .036], [4.18, .15, .02]], wave: 'sine', level: .55,
    noise: { type: 'bandpass', frequency: 1850, q: .8, gain: 1, decay: .016 },
  },
  glass: {
    base: 1480, modes: [[1, .3, .1], [2.76, .15, .062], [5.4, .06, .034]], wave: 'sine', level: .5,
    noise: { type: 'highpass', frequency: 5200, q: .7, gain: .4, decay: .007 },
  },
  classic: {
    base: 520, modes: [[1, .5, .045], [2, .16, .024]], wave: 'triangle', level: .5,
    noise: { type: 'bandpass', frequency: 2700, q: 1.1, gain: .7, decay: .01 },
  },
}

const attack = .0015
const minimumGap = .03
const burstWindow = .25
const warmUp = .05
const burstLimit = 7
/** A cue held back by a suspended context is dropped once it no longer matches the board. */
const staleAfter = 250

interface Output { context: AudioContext; bus: AudioNode; noise: AudioBuffer }
let output: Output | undefined
let selected: SoundPack = 'wood'
let recent: { sound: Sound; at: number }[] = []
let watching = false
let unlocked = false
let warmTimer: number | undefined

function connect() {
  if (typeof window === 'undefined' || !window.AudioContext) return
  if (output && output.context.state !== 'closed') return output
  try {
    const context = new window.AudioContext({ latencyHint: 'interactive' })
    const bus = context.createDynamicsCompressor()
    bus.threshold.value = -12
    bus.ratio.value = 5
    bus.attack.value = .001
    bus.release.value = .08
    bus.connect(context.destination)
    const noise = context.createBuffer(1, Math.ceil(context.sampleRate * .25), context.sampleRate)
    const samples = noise.getChannelData(0)
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1
    recent = []
    output = { context, bus, noise }
  } catch { output = undefined }
  return output
}
function resume(context: AudioContext) {
  try { return context.resume().catch(() => undefined) } catch { return Promise.resolve() }
}
/** Browsers can suspend audio in a hidden tab, so wake it when the tab returns. */
function recover() {
  if (document.visibilityState === 'visible' && output && output.context.state !== 'running' && output.context.state !== 'closed') void resume(output.context)
}
function ensureUnlocked() {
  if (warmTimer !== undefined) { window.clearTimeout(warmTimer); warmTimer = undefined }
  const audio = connect()
  if (!audio) return
  if (!watching) {
    watching = true
    document.addEventListener('visibilitychange', recover)
    window.addEventListener('pageshow', recover)
  }
  if (audio.context.state !== 'running') void resume(audio.context)
  return audio
}
/** Call from a user gesture. Defers AudioContext setup off the pointer frame to keep the first click instant. */
export function unlockAudio() {
  unlocked = true
  if (output && output.context.state !== 'closed') {
    if (output.context.state !== 'running') void resume(output.context)
    return
  }
  if (typeof window === 'undefined' || warmTimer !== undefined) return
  warmTimer = window.setTimeout(() => { warmTimer = undefined; ensureUnlocked() }, 0)
}
export function setSoundPack(pack: SoundPack) { selected = pack }

const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount
function shape(context: AudioContext, at: number, peak: number, decay: number) {
  const envelope = context.createGain()
  envelope.gain.setValueAtTime(0, at)
  envelope.gain.linearRampToValueAtTime(peak, at + attack)
  envelope.gain.exponentialRampToValueAtTime(.0001, at + attack + decay)
  envelope.gain.linearRampToValueAtTime(0, at + attack + decay + .004)
  return envelope
}
function ring({ context, bus }: Output, wave: OscillatorType, frequency: number, at: number, peak: number, decay: number, bend = 1) {
  const oscillator = context.createOscillator()
  const pitch = Math.min(frequency, context.sampleRate * .45)
  oscillator.type = wave
  oscillator.frequency.setValueAtTime(pitch * bend, at)
  if (bend !== 1) oscillator.frequency.exponentialRampToValueAtTime(pitch, at + .012)
  oscillator.connect(shape(context, at, peak, decay)).connect(bus)
  oscillator.start(at)
  oscillator.stop(at + decay + .01)
}
function strike(audio: Output, timbre: Timbre, hit: Hit, start: number) {
  const { context, bus, noise } = audio
  const at = start + hit.at * vary(.06)
  const pitch = hit.pitch * vary(.035)
  const gain = hit.gain * vary(.1) * timbre.level
  const weight = (hit.weight ?? 1) * vary(.08)
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const decay = timbre.noise.decay * weight
  source.buffer = noise
  filter.type = hit.dull ? 'lowpass' : timbre.noise.type
  filter.frequency.value = hit.dull ? 420 : Math.min(timbre.noise.frequency * vary(.09), context.sampleRate * .45)
  filter.Q.value = timbre.noise.q
  source.connect(filter).connect(shape(context, at, timbre.noise.gain * gain, decay)).connect(bus)
  source.start(at, Math.random() * .15)
  source.stop(at + decay + .01)
  for (const [ratio, level, length] of hit.dull ? timbre.modes.slice(0, 1) : timbre.modes) {
    // The slight downward bend at the start is what makes a resonance read as an impact.
    ring(audio, timbre.wave, timbre.base * ratio * pitch, at, level * gain, length * weight * vary(.08), 1.12)
  }
}
function perform(audio: Output, sound: Sound, { pack = selected, delay = 0 }: SoundOptions) {
  if (pack === 'silent') return
  const now = audio.context.currentTime
  // The compressor mutes the first moments of a new context, so an immediate cue waits for it.
  const at = Math.max(now, warmUp) + Math.max(0, delay) + .002
  recent = recent.filter(cue => cue.at > now - burstWindow)
  if (recent.length >= burstLimit || recent.some(cue => cue.sound === sound && Math.abs(cue.at - at) < minimumGap)) return
  recent.push({ sound, at })
  const timbre = timbres[pack]
  const { hits = [], tones = [] } = cues[sound]
  for (const hit of hits) strike(audio, timbre, hit, at)
  for (const tone of tones) {
    const frequency = tone.frequency * vary(.003)
    ring(audio, timbre.wave, frequency, at + tone.at, tone.gain, tone.duration)
    ring(audio, 'sine', frequency * (pack === 'glass' ? 2.76 : 2), at + tone.at, tone.gain * .25, tone.duration * .5)
  }
}
export function playSound(sound: Sound, options: SoundOptions = {}) {
  if ((options.pack ?? selected) === 'silent') return
  const audio = output && output.context.state !== 'closed' ? output : unlocked ? ensureUnlocked() : undefined
  if (!audio || audio.context.state === 'closed') return
  try {
    if (audio.context.state === 'running') { perform(audio, sound, options); return }
    const asked = Date.now()
    void resume(audio.context).then(() => {
      if (audio.context.state === 'running' && Date.now() - asked < staleAfter) perform(audio, sound, options)
    }).catch(() => undefined)
  } catch { /* A blocked or failed audio device must never interrupt a move. */ }
}
