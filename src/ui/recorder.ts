import { SONG_RATE, resample } from '../lib/sing-song.ts'
import { audio } from './audio.ts'

/** Records the microphone with exact times on the audio clock, so it lines up with the music. */
export interface Recorder {
  /** The newest `seconds` of sound, at 16 kHz. */
  last(seconds: number): Float32Array
  /** Sound between two times on the audio clock, at the device's own rate. */
  cut(from: number, to: number): Float32Array
  stop(): void
}

// Runs on the audio thread: passes every block of microphone sound to the page, with its time.
const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; this.t = 0 }
  process([input]) {
    const x = input[0]
    if (!x) return true
    if (!this.n) this.t = currentTime
    this.buf.set(x, this.n)
    this.n += x.length
    if (this.n >= 2048) { this.port.postMessage({ t: this.t, x: this.buf.slice() }); this.n = 0 }
    return true
  }
})`
const loaded = new WeakSet<AudioContext>()

/** Call straight from a tap (see openMic). `keep` limits how many seconds are remembered. */
export async function openRecorder(keep = Infinity): Promise<Recorder> {
  const a = audio()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  const end = () => stream.getTracks().forEach((t) => t.stop())
  try {
    if (a.state !== 'running') await a.resume()
    if (!loaded.has(a)) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
      await a.audioWorklet.addModule(url)
      URL.revokeObjectURL(url)
      loaded.add(a)
    }
  } catch (e) {
    end()
    throw e
  }
  const source = a.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(a, 'tap', { channelCount: 1, channelCountMode: 'explicit' })
  // Silent, but some browsers only run a node that leads to the speakers.
  const mute = a.createGain()
  mute.gain.value = 0
  source.connect(node).connect(mute).connect(a.destination)
  const blocks: { t: number; x: Float32Array }[] = []
  const rate = a.sampleRate
  node.port.onmessage = (e: MessageEvent<{ t: number; x: Float32Array }>) => {
    blocks.push(e.data)
    while (blocks.length * 2048 > keep * rate) blocks.shift()
  }
  const cut = (from: number, to: number) => {
    const out = new Float32Array(Math.max(0, Math.round((to - from) * rate)))
    for (const b of blocks) {
      // Placed by its time, so a dropped block leaves a gap instead of shifting everything after it.
      const at = Math.round((b.t - from) * rate)
      if (at >= out.length || at + b.x.length <= 0) continue
      const skip = Math.max(0, -at)
      out.set(b.x.subarray(skip, Math.min(b.x.length, out.length - at)), at + skip)
    }
    return out
  }
  return {
    cut,
    last(seconds) {
      const b = blocks[blocks.length - 1]
      if (!b) return new Float32Array(0)
      const to = b.t + b.x.length / rate
      return resample(cut(to - seconds, to), rate, SONG_RATE)
    },
    stop() {
      end()
      source.disconnect()
      node.disconnect()
      node.port.onmessage = null
    },
  }
}
