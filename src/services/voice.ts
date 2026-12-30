let recognition: any = null
let audioContext: AudioContext | null = null
let analyser: AnalyserNode | null = null
let mediaStream: MediaStream | null = null
let levelInterval: ReturnType<typeof setInterval> | null = null

export async function startListening(
  wakeWord: boolean,
  onAudioLevel?: (level: number) => void,
): Promise<string> {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    throw new Error('Speech recognition not supported in this browser')
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch {
    throw new Error('Microphone access denied')
  }

  if (onAudioLevel) {
    audioContext = new AudioContext()
    analyser = audioContext.createAnalyser()
    const source = audioContext.createMediaStreamSource(mediaStream)
    source.connect(analyser)
    analyser.fftSize = 256
    const dataArray = new Uint8Array(analyser.frequencyBinCount)

    levelInterval = setInterval(() => {
      analyser!.getByteFrequencyData(dataArray)
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i]
      const avg = sum / dataArray.length / 255
      onAudioLevel(avg)
    }, 50)
  }

  return new Promise((resolve, reject) => {
    recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.continuous = false
    recognition.maxAlternatives = 1

    recognition.onresult = (event: any) => {
      let transcript = event.results[0][0].transcript.trim()
      if (wakeWord) {
        const lower = transcript.toLowerCase()
        if (lower.startsWith('hey jarvis')) {
          transcript = transcript.substring(10).trim()
        } else if (lower.startsWith('jarvis')) {
          transcript = transcript.substring(6).trim()
        }
      }
      cleanup()
      resolve(transcript)
    }

    recognition.onerror = (event: any) => {
      cleanup()
      if (event.error === 'no-speech') {
        resolve('')
      } else {
        reject(new Error(`Speech recognition error: ${event.error}`))
      }
    }

    recognition.onend = () => {
      cleanup()
      resolve('')
    }

    recognition.start()
  })
}

export function stopListening() {
  if (recognition) {
    try { recognition.stop() } catch {}
    recognition = null
  }
  cleanup()
}

function cleanup() {
  if (levelInterval) {
    clearInterval(levelInterval)
    levelInterval = null
  }
  if (audioContext) {
    audioContext.close()
    audioContext = null
    analyser = null
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop())
    mediaStream = null
  }
}

let currentUtterance: SpeechSynthesisUtterance | null = null

export function speak(text: string, voiceId?: string, speed = 1.0): Promise<void> {
  return new Promise((resolve) => {
    cancelSpeech()

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = speed
    utterance.pitch = 0.9
    utterance.volume = 1.0

    if (voiceId) {
      const voices = speechSynthesis.getVoices()
      const voice = voices.find((v) => v.voiceURI === voiceId)
      if (voice) utterance.voice = voice
    } else {
      const voices = speechSynthesis.getVoices()
      const preferred = voices.find(
        (v) => v.lang.startsWith('en') && v.name.toLowerCase().includes('male'),
      ) || voices.find((v) => v.lang.startsWith('en'))
      if (preferred) utterance.voice = preferred
    }

    utterance.onend = () => {
      currentUtterance = null
      resolve()
    }
    utterance.onerror = () => {
      currentUtterance = null
      resolve()
    }

    currentUtterance = utterance
    speechSynthesis.speak(utterance)
  })
}

export function cancelSpeech() {
  speechSynthesis.cancel()
  currentUtterance = null
}

export function getVoices(): SpeechSynthesisVoice[] {
  return speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
}
