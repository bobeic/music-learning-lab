// Checks the tuner against real acoustic guitar recordings, not test tones.
// Downloads one open-string sample per string (tonejs-instruments, CC-BY 3.0) and decodes it
// with ffmpeg, then reads it the way the app does: every 45 ms, median of the last 5 readings.
// Run: npm run tuner:check   (needs network + ffmpeg; not part of CI)
import { execFileSync } from 'node:child_process'
import { STRINGS } from '../src/lib/course.ts'
import { cents, detectPitch, foldOctave, median } from '../src/lib/pitch.ts'

const SR = 48000
const BASE = 'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/guitar-acoustic/'
const scenes: [string, number, number][] = [['loud', 0.3, 0], ['quiet', 0.03, 0], ['quiet + hiss + hum', 0.03, 0.003], ['loud + hiss + hum', 0.2, 0.01]]

for (const s of STRINGS) {
  const name = `${s.name}${s.octave}`
  const mp3 = Buffer.from(await (await fetch(BASE + name + '.mp3')).arrayBuffer())
  const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', String(SR), '-f', 'f32le', 'pipe:1'], { input: mp3, maxBuffer: 1e8 })
  const raw = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
  const peak = raw.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  let onset = 0
  while (Math.abs(raw[onset]) < peak * 0.05) onset++
  const line = scenes.map(([label, level, noise]) => {
    let seed = 7
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
    const x = raw.map((v, i) => (v / peak) * level + noise * rand() + 2 * noise * Math.sin((2 * Math.PI * 50 * i) / SR))
    let frames = 0, none = 0, wrong = 0
    const recent: number[] = []
    for (let t = onset + 4096; t < Math.min(x.length, onset + 3 * SR); t += Math.round(0.045 * SR)) {
      frames++
      const f = detectPitch(x.subarray(t - 4096, t), SR)
      if (f < 0) { none++; continue }
      recent.push(foldOctave(f, STRINGS.map((z) => z.freq)))
      if (recent.length > 5) recent.shift()
      if (Math.abs(cents(median(recent), s.freq)) > 50) wrong++
    }
    return `${label}: ${Math.round((100 * wrong) / frames)}% wrong, ${Math.round((100 * none) / frames)}% silent`
  })
  console.log(`${name.padEnd(3)} ${line.join(' · ')}`)
}
