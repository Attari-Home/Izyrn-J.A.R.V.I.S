import { createWorker } from './worker'

const callSpeech = createWorker('speech-worker.js')
const callDetector = createWorker('voice-detector-worker.js')

export const loadSpeechModel = (): Promise<void> => callSpeech('loadTranscriber')

export const transcribe = (samples: Float32Array): Promise<string> => callSpeech('transcribe', samples)

export const synthesize = (text: string, voice: string, speed: number): Promise<{ samples: Float32Array; sampleRate: number }> =>
  callSpeech('synthesize', text, voice, speed)

/** Probability (0-1) that the samples contain a human voice. */
export const detectVoice = (samples: Float32Array): Promise<number> => callDetector('detect', samples)
