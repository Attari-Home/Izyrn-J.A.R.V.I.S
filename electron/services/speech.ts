import { app, utilityProcess, UtilityProcess } from 'electron'
import { join } from 'path'

function createWorker(file: string) {
  let worker: UtilityProcess | null = null
  let nextId = 0
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()

  const start = (): UtilityProcess => {
    const started = utilityProcess.fork(join(__dirname, file), [join(app.getPath('appData'), 'JARVIS', 'models')])
    started.on('message', ({ id, result, error }) => {
      const request = pending.get(id)
      pending.delete(id)
      if (error) request?.reject(new Error(error))
      else request?.resolve(result)
    })
    started.on('exit', () => {
      worker = null
      pending.forEach(({ reject }) => reject(new Error('Speech engine stopped')))
      pending.clear()
    })
    return started
  }

  return (method: string, ...args: any[]): Promise<any> => new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    worker ??= start()
    worker.postMessage({ id, method, args })
  })
}

const callSpeech = createWorker('speech-worker.js')
const callDetector = createWorker('voice-detector-worker.js')

export const loadSpeechModel = (): Promise<void> => callSpeech('loadTranscriber')

export const transcribe = (samples: Float32Array): Promise<string> => callSpeech('transcribe', samples)

export const synthesize = (text: string, voice: string, speed: number): Promise<{ samples: Float32Array; sampleRate: number }> =>
  callSpeech('synthesize', text, voice, speed)

/** Probability (0-1) that the samples contain a human voice. */
export const detectVoice = (samples: Float32Array): Promise<number> => callDetector('detect', samples)
