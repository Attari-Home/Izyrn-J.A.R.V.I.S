// Runs in its own process: model inference blocks the thread it runs on.
import { readFileSync } from 'fs'
import { cpus } from 'os'
import { join } from 'path'
import { download } from './download'

const { pipeline, env } = require('@huggingface/transformers')
const { KokoroTTS } = require('kokoro-js')
const ort = require('onnxruntime-node')
const { phonemize } = require('phonemizer')

env.cacheDir = process.argv[2]

// fp32 is faster than q8 on CPUs without VNNI
const OPTIONS = {
  dtype: 'fp32',
  device: 'cpu',
  session_options: { intraOpNumThreads: Math.max(1, cpus().length - 2) },
}
const ALAN_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/alan/medium/en_GB-alan-medium.onnx'
const MAX_CACHED = 50

let transcriber: Promise<any> | null = null
let voiceModel: Promise<any> | null = null
let alanModel: Promise<{ session: any; config: any }> | null = null
const cache = new Map<string, { samples: Float32Array; sampleRate: number }>()

function loadTranscriber(): Promise<any> {
  if (!transcriber) {
    transcriber = pipeline('automatic-speech-recognition', 'onnx-community/moonshine-base-ONNX', OPTIONS) as Promise<any>
    transcriber.catch(() => { transcriber = null })
  }
  return transcriber
}

function loadVoice(): Promise<any> {
  if (!voiceModel) {
    voiceModel = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', OPTIONS) as Promise<any>
    voiceModel.catch(() => { voiceModel = null })
  }
  return voiceModel
}

function loadAlan() {
  if (!alanModel) {
    alanModel = (async () => {
      const model = join(env.cacheDir, 'piper', 'alan.onnx')
      await Promise.all([download(ALAN_URL, model), download(`${ALAN_URL}.json`, `${model}.json`)])
      return {
        session: await ort.InferenceSession.create(model, OPTIONS.session_options),
        config: JSON.parse(readFileSync(`${model}.json`, 'utf-8')),
      }
    })()
    alanModel.catch(() => { alanModel = null })
  }
  return alanModel
}

async function speakAsAlan(text: string, speed: number) {
  const { session, config } = await loadAlan()

  // The phonemizer drops punctuation, which the voice needs for pauses and intonation
  let phonemes = ''
  for (const part of text.split(/([,.!?;:]+\s*)/)) {
    if (/^[,.!?;:]/.test(part)) phonemes += part
    else if (part.trim()) phonemes += (await phonemize(part, 'en-gb')).join(' ')
  }

  const ids: number[] = [config.phoneme_id_map['^'][0], 0]
  for (const symbol of phonemes) {
    if (config.phoneme_id_map[symbol]) ids.push(...config.phoneme_id_map[symbol], 0)
  }
  ids.push(config.phoneme_id_map['$'][0])

  const { noise_scale, length_scale, noise_w } = config.inference
  const { output } = await session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([noise_scale, length_scale / speed, noise_w]), [3]),
  })
  return { samples: output.data as Float32Array, sampleRate: config.audio.sample_rate as number }
}

async function speakAsKokoro(text: string, voice: string, speed: number) {
  const model = await loadVoice()
  const result = await model.generate(text, { voice, speed })
  return { samples: result.audio as Float32Array, sampleRate: result.sampling_rate as number }
}

async function transcribe(samples: Float32Array): Promise<string> {
  const model = await loadTranscriber()
  return (await model(samples)).text.trim()
}

async function synthesize(text: string, voice: string, speed: number) {
  const key = `${voice}|${speed}|${text}`
  const cached = cache.get(key)
  if (cached) return cached

  const speech = voice === 'alan' ? await speakAsAlan(text, speed) : await speakAsKokoro(text, voice, speed)
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!)
  cache.set(key, speech)
  return speech
}

const handlers: Record<string, (...args: any[]) => Promise<any>> = { loadTranscriber: async () => { await loadTranscriber() }, transcribe, synthesize }

process.parentPort.on('message', async ({ data: { id, method, args } }) => {
  try {
    process.parentPort.postMessage({ id, result: await handlers[method](...args) })
  } catch (e: any) {
    process.parentPort.postMessage({ id, error: e.message })
  }
})
