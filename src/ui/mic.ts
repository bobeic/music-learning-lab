import { audio } from './audio.ts'

export interface Mic {
  read(): Float32Array
  stop(): void
}

/** Open the microphone. Call it straight from a tap. Throws if access is refused. */
export async function openMic(): Promise<Mic> {
  // Make the audio engine now, while we're still inside the tap. iPhones won't start it later
  // (after waiting for the mic permission), and then the app hears only silence.
  const a = audio()
  // Echo cancellation and noise suppression are made for phone calls and would bend the pitch.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  if (a.state !== 'running') await a.resume()
  const source = a.createMediaStreamSource(stream)
  const analyser = a.createAnalyser()
  analyser.fftSize = 4096
  const buf = new Float32Array(analyser.fftSize)
  source.connect(analyser)
  return {
    read() {
      analyser.getFloatTimeDomainData(buf)
      return buf
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop())
      source.disconnect()
    },
  }
}

export const micError = (e: unknown, why: string): string =>
  (e as DOMException)?.name === 'NotFoundError' ? 'No microphone found on this device.' : `The app needs the microphone ${why}. Allow it in your browser settings and try again.`
