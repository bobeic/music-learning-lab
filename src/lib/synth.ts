/**
 * A plucked-string sound (Karplus-Strong): a short burst of noise fed round a delay line
 * that is one period long, softened a little on every pass, sounds like a string.
 *
 * The delay must be a whole number of samples, which would leave high notes out of tune,
 * so we also return a playback rate that corrects the pitch exactly. The tuner's reference
 * tones depend on that.
 */
export function pluckSamples(freq: number, sampleRate: number, seconds: number, random = Math.random): { data: Float32Array; rate: number } {
  const period = Math.max(2, Math.floor(sampleRate / freq - 0.5))
  const n = Math.floor(sampleRate * seconds)
  const d = new Float32Array(n)
  let p = 0
  for (let i = 0; i < period; i++) {
    p = 0.6 * p + 0.4 * (random() * 2 - 1) // slightly smoothed noise: a softer pluck
    d[i] = p
  }
  for (let i = period; i < n; i++) d[i] = 0.4985 * (d[i - period] + (i - period - 1 >= 0 ? d[i - period - 1] : 0))
  // Averaging two neighbours adds half a sample of delay, so one loop is period + 0.5 samples.
  return { data: d, rate: freq / (sampleRate / (period + 0.5)) }
}
