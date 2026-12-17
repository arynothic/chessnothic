'use client'
let context: AudioContext | undefined
export function unlockAudio() {
  if (typeof window === 'undefined' || !window.AudioContext) return
  context ??= new window.AudioContext()
  if (context.state === 'suspended') void context.resume().catch(() => undefined)
}
type Sound = 'move' | 'capture' | 'castle' | 'check' | 'end' | 'tick'
const notes: Record<Sound, [number, number, number, OscillatorType][]> = {
  move: [[440, 0, .06, 'triangle']],
  capture: [[165, 0, .09, 'triangle']],
  castle: [[370, 0, .07, 'triangle'], [490, .065, .07, 'triangle']],
  check: [[570, 0, .12, 'sine'], [760, .06, .14, 'sine']],
  end: [[330, 0, .32, 'sine'], [415, .08, .31, 'sine'], [494, .16, .3, 'sine']],
  tick: [[750, 0, .04, 'sine']],
}
export function playSound(sound: Sound) {
  const audio = context
  if (!audio || audio.state !== 'running') return
  for (const [frequency, delay, duration, waveform] of notes[sound]) {
    const at = audio.currentTime + delay
    const tone = audio.createOscillator()
    const envelope = audio.createGain()
    tone.type = waveform
    tone.frequency.setValueAtTime(frequency, at)
    tone.frequency.exponentialRampToValueAtTime(frequency * .72, at + duration)
    envelope.gain.setValueAtTime(.001, at)
    envelope.gain.exponentialRampToValueAtTime(.12, at + .009)
    envelope.gain.exponentialRampToValueAtTime(.001, at + duration)
    tone.connect(envelope).connect(audio.destination)
    tone.start(at)
    tone.stop(at + duration)
  }
}
