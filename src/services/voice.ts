import type { Settings } from '../store/useStore'

const SAMPLE_RATE = 16000
const CHUNK = 1024
const CHUNK_MS = (CHUNK / SAMPLE_RATE) * 1000
const PRE_ROLL_CHUNKS = Math.ceil(640 / CHUNK_MS)
const END_SILENCE_CHUNKS = Math.ceil(900 / CHUNK_MS)
const MAX_CHUNKS = Math.floor(28000 / CHUNK_MS)
const TAIL_CHUNKS = Math.ceil(300 / CHUNK_MS)
const SPEECH_START_CHUNKS = 2
// Speech has to be clear to start a sentence, but may trail off without ending it
const START_PROBABILITY = 0.5
const CONTINUE_PROBABILITY = 0.35
// The user is nearer the microphone than a TV or other people, so loudness tells them apart
const BACKGROUND_CHUNKS = Math.ceil(15000 / CHUNK_MS)
const ABOVE_BACKGROUND = 2
const SAME_SPEAKER = 0.25
const NEARER_SPEAKER = 3
const NEARER_SPEAKER_AFTER_CHUNKS = Math.ceil(1500 / CHUNK_MS)
const TARGET_PEAK = 0.7
const MAX_GAIN = 20
const ECHO_TAIL_MS = 200

interface ListenerCallbacks {
  onLevel: (level: number) => void
  onSpeechStart: () => void
  /** The user spoke while JARVIS was talking. Resolves to true if it should then be handled as normal speech */
  onInterrupt: (samples: Float32Array) => Promise<boolean>
  onUtterance: (samples: Float32Array, startedAt: number) => Promise<void>
  onDisconnect: () => void
}

let deafUntil = 0
let jarvisTalking = false
let userTalking = false
let pendingUtterances = 0
let talkingLoudness = 0
let queuedLoudness = 0
let handledLoudness = 0

/** True if the speaker being handled has carried on talking (quieter background voices don't count). */
export function hasMoreSpeech(): boolean {
  const loudness = userTalking ? talkingLoudness : pendingUtterances > 1 ? queuedLoudness : 0
  return loudness > handledLoudness * 0.4
}

export async function openMicrophone(deviceId: string, callbacks: ListenerCallbacks): Promise<() => void> {
  const { detectVoice } = window.electronAPI!
  await detectVoice(new Float32Array(CHUNK)) // loads the detector, or fails before the microphone opens
  const stream = await navigator.mediaDevices.getUserMedia({
    // Automatic gain would turn up background voices whenever the user pauses
    audio: { deviceId, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  })
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(CHUNK, 1, 1)

  let chunks: Float32Array[] = []
  let recentLevels: number[] = []
  let voiced = 0
  let silent = 0
  let startedAt = 0
  let interrupting = false
  let queue = Promise.resolve()
  let shownLevel = 0

  const reset = () => { chunks = []; voiced = 0; silent = 0; userTalking = false; talkingLoudness = 0 }

  const showLevel = (level: number) => {
    if (Math.abs(level - shownLevel) < 0.03 && level !== 0) return
    if (level === shownLevel) return
    shownLevel = level
    callbacks.onLevel(level)
  }

  const hear = (chunk: Float32Array, probability: number) => {
    // Echo of JARVIS's last words, or a sentence JARVIS has started talking over
    if (Date.now() < deafUntil && !interrupting || jarvisTalking && userTalking && !interrupting) {
      reset()
      showLevel(0)
      return
    }
    const rms = Math.sqrt(chunk.reduce((sum, v) => sum + v * v, 0) / CHUNK)
    recentLevels = [...recentLevels, rms].slice(-BACKGROUND_CHUNKS)
    const background = [...recentLevels].sort((a, b) => a - b)[recentLevels.length >> 1]
    const lastThree = recentLevels.slice(-3)
    const loudness = lastThree.reduce((sum, v) => sum + v, 0) / lastThree.length
    const isVoice = userTalking
      ? probability > CONTINUE_PROBABILITY && rms > talkingLoudness * SAME_SPEAKER
      : probability > START_PROBABILITY && rms > background * ABOVE_BACKGROUND
    if (!jarvisTalking) showLevel(isVoice ? Math.min(1, rms * 12) : 0)

    chunks.push(chunk)
    if (!userTalking) {
      voiced = isVoice ? voiced + 1 : Math.max(0, voiced - 1)
      if (chunks.length > PRE_ROLL_CHUNKS) chunks.shift()
      if (voiced < SPEECH_START_CHUNKS) return
      userTalking = true
      startedAt = Date.now()
      interrupting = jarvisTalking
      if (!interrupting) callbacks.onSpeechStart()
    }

    // Someone much nearer started talking over a background voice: listen to them instead
    if (isVoice && loudness > talkingLoudness * NEARER_SPEAKER && chunks.length > PRE_ROLL_CHUNKS + NEARER_SPEAKER_AFTER_CHUNKS) {
      chunks = chunks.slice(-PRE_ROLL_CHUNKS)
      startedAt = Date.now()
    }
    if (isVoice) talkingLoudness = Math.max(talkingLoudness, loudness)
    silent = isVoice ? 0 : silent + 1
    if (silent < END_SILENCE_CHUNKS && chunks.length < MAX_CHUNKS) return

    // Drop most of the closing pause: a background voice may be talking in it
    chunks = chunks.slice(0, chunks.length - Math.max(0, silent - TAIL_CHUNKS))
    const samples = new Float32Array(chunks.length * CHUNK)
    chunks.forEach((c, i) => samples.set(c, i * CHUNK))
    // Quiet voices are transcribed better when brought up to a normal level
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    const gain = Math.min(MAX_GAIN, TARGET_PEAK / (peak || 1))
    samples.forEach((v, i) => { samples[i] = v * gain })
    const utteranceStart = startedAt
    const utteranceLoudness = talkingLoudness
    const wasInterrupting = interrupting
    interrupting = false
    reset()
    const enqueue = () => {
      queuedLoudness = utteranceLoudness
      pendingUtterances++
      queue = queue.then(() => {
        handledLoudness = utteranceLoudness
        return callbacks.onUtterance(samples, utteranceStart)
      }).finally(() => { pendingUtterances-- })
    }
    if (wasInterrupting) {
      callbacks.onInterrupt(samples).then((handle) => { if (handle) enqueue() }, () => {})
      return
    }
    showLevel(0)
    enqueue()
  }
  let closed = false
  processor.onaudioprocess = (event) => {
    const chunk = new Float32Array(event.inputBuffer.getChannelData(0))
    detectVoice(chunk).then(
      (probability) => { if (!closed) hear(chunk, probability) },
      () => { if (!closed) callbacks.onDisconnect() },
    )
  }
  source.connect(processor)
  processor.connect(context.destination)
  stream.getAudioTracks()[0].onended = callbacks.onDisconnect

  return () => {
    closed = true
    reset()
    processor.onaudioprocess = null
    stream.getTracks().forEach((t) => t.stop())
    context.close()
  }
}

// Includes the ways the recogniser commonly mishears the name
const NAME = '(?:jarvis|jarvis\'s|jervis|javis|jarvus|jarvi|jarves|jarviz|charvis|travis|jess)'
// "Jarvis" opening the sentence, or "hey Jarvis" anywhere in it (someone may already be talking)
const WAKE_WORD = new RegExp(`^${NAME}\\b[,.!?\\s]*|^.*?\\b(?:hey|hi|hello|ok|okay|yo)[,.!\\s]+${NAME}\\b[,.!?\\s]*`, 'i')
const YOUTUBE = /\b(open|open up|launch|start|go to|on|search) you[\s-]?(?:too|to|two|tube)\b/gi
const POLITE_START = /^(?:(?:please|can you|could you|would you|will you|i want you to|i need you to|go ahead and)[,\s]+)+/i
const POLITE_END = /[,\s]+(?:please|for me|thanks|thank you)$/i

const STOP = /^(?:please )?(?:stop|wait|quiet|be quiet|silence|enough|that's enough|shut up|hush|never mind|okay stop|ok stop)(?: (?:it|talking|please|now|there|a (?:second|minute|moment)))*$/i
export const isStop = (command: string) => STOP.test(command.replace(/[,.!?]/g, '').trim())

export function parseSpeech(raw: string): { text: string; command: string; addressed: boolean } {
  // The recogniser marks non-speech sounds as [MUSIC], (coughing), etc.
  const text = raw.replace(/\[[^\]]*\]|\([^)]*\)/g, '').replace(YOUTUBE, '$1 YouTube').replace(/[.!?\s]+$/, '').trim()
  const command = text.replace(WAKE_WORD, '').replace(POLITE_START, '').replace(POLITE_END, '')
  return { text, command, addressed: WAKE_WORD.test(text) }
}

let playback: AudioContext | null = null
let currentSource: AudioBufferSourceNode | null = null
let speechId = 0

function play(buffer: AudioBuffer, onLevel: (level: number) => void): Promise<void> {
  jarvisTalking = true
  const analyser = playback!.createAnalyser()
  const wave = new Float32Array(analyser.fftSize)
  const meter = setInterval(() => {
    analyser.getFloatTimeDomainData(wave)
    onLevel(Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 2.5))
  }, 60)
  return new Promise((resolve) => {
    currentSource = playback!.createBufferSource()
    currentSource.buffer = buffer
    currentSource.connect(analyser).connect(playback!.destination)
    currentSource.onended = () => {
      clearInterval(meter)
      onLevel(0)
      resolve()
    }
    currentSource.start()
  })
}

export async function speak(text: string, settings: Settings, onLevel: (level: number) => void): Promise<void> {
  cancelSpeech()
  const id = speechId
  try {
    await speakAloud(text, settings, onLevel, id)
  } finally {
    if (id === speechId) finishTalking()
  }
}

function finishTalking() {
  if (jarvisTalking) deafUntil = Date.now() + ECHO_TAIL_MS
  jarvisTalking = false
}

async function speakAloud(text: string, settings: Settings, onLevel: (level: number) => void, id: number): Promise<void> {
  const api = window.electronAPI
  const spoken = text.replace(/https?:\/\/\S+/g, '').replace(/[•*"`]/g, '').trim()
  if (!api || !spoken) return
  playback ??= new AudioContext()

  if (settings.elevenlabsApiKey.startsWith('sk_')) {
    try {
      const base64 = await api.elevenlabsTTS(spoken, settings.elevenlabsApiKey, settings.elevenlabsVoiceId || undefined)
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const buffer = await playback.decodeAudioData(bytes.buffer)
      if (id === speechId) await play(buffer, onLevel)
      return
    } catch (e) {
      console.error('ElevenLabs failed, using the local voice:', e)
    }
  }

  const synthesize = async (sentence: string) => {
    const { samples, sampleRate } = await api.localTTS(sentence, settings.localVoice, settings.speechSpeed)
    const buffer = playback!.createBuffer(1, samples.length, sampleRate)
    buffer.getChannelData(0).set(samples)
    return buffer
  }

  const sentences = spoken.split(/(?<=[.!?])\s+|\n+/).filter((s) => /\w/.test(s))
  let next = sentences.length ? synthesize(sentences[0]) : null
  for (let i = 0; next; i++) {
    const buffer = await next
    if (id !== speechId) return
    // Prepare the following sentence while this one plays, so there is no gap
    next = i + 1 < sentences.length ? synthesize(sentences[i + 1]) : null
    next?.catch(() => {})
    await play(buffer, onLevel)
    if (id !== speechId) return
  }
}

export function cancelSpeech() {
  speechId++
  currentSource?.stop()
  currentSource = null
  finishTalking()
}
