// Tells human speech from other sound (Silero VAD). Separate from speech-worker so it never waits for transcription.
import { join } from 'path'
import { download } from './download'

const ort = require('onnxruntime-node')

const MODEL_URL = 'https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx'
const SAMPLE_RATE = 16000
const FRAME = 512
const CONTEXT = 64

let session: Promise<any> | null = null
let state = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128])
let context = new Float32Array(CONTEXT)

function load(): Promise<any> {
  if (!session) {
    session = (async () => {
      const path = join(process.argv[2], 'silero-vad.onnx')
      await download(MODEL_URL, path)
      return ort.InferenceSession.create(path, { intraOpNumThreads: 1, interOpNumThreads: 1 })
    })()
    session.catch(() => { session = null })
  }
  return session
}

/** Highest speech probability (0-1) in the samples, whose length must be a multiple of FRAME. */
async function detect(samples: Float32Array): Promise<number> {
  const model = await load()
  let highest = 0
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) {
    const input = new Float32Array(CONTEXT + FRAME)
    input.set(context)
    input.set(samples.subarray(i, i + FRAME), CONTEXT)
    context = input.slice(-CONTEXT)
    const result = await model.run({
      input: new ort.Tensor('float32', input, [1, input.length]),
      sr: new ort.Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []),
      state,
    })
    state = result.stateN
    highest = Math.max(highest, result.output.data[0])
  }
  return highest
}

// One at a time: each result depends on the state left by the previous one
let queue: Promise<void> = Promise.resolve()
process.parentPort.on('message', ({ data: { id, args } }) => {
  queue = queue.then(async () => {
    try {
      process.parentPort.postMessage({ id, result: await detect(args[0]) })
    } catch (e: any) {
      process.parentPort.postMessage({ id, error: e.message })
    }
  })
})
