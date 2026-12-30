import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { sendCommand } from '../../services/backend'
import { cancelSpeech, hasMoreSpeech, isStop, openMicrophone, parseSpeech, speak } from '../../services/voice'
import './VoiceControl.css'

// After JARVIS replies, the user can carry on without the wake word for this long
const FOLLOW_UP_MS = 12000
const NOTICE_MS = 8000

export default function VoiceControl() {
  const aiState = useStore((s) => s.aiState)
  const wakeWord = useStore((s) => s.settings.wakeWord)
  const micAllowed = useStore((s) => s.settings.permissions.microphone)
  const microphoneId = useStore((s) => s.settings.microphoneId)
  const setSettingsOpen = useStore((s) => s.setSettingsOpen)
  const muted = useStore((s) => s.muted)
  const setMuted = useStore((s) => s.setMuted)
  const [notice, setNotice] = useState('')
  const followUpUntil = useRef(0)
  const unfinished = useRef<{ text: string; startedAt: number } | null>(null)

  const reply = async (text: string, { detail, caption = text, listenMs = FOLLOW_UP_MS }: { detail?: string; caption?: string; listenMs?: number } = {}) => {
    const { settings, setAIState, setAudioLevel, setSubtitle } = useStore.getState()
    setSubtitle({ jarvis: detail ? `${caption}  [ ${detail} ]` : caption })
    if (settings.alwaysSpeak) {
      setAIState('speaking')
      await speak(text, settings, setAudioLevel)
    }
    followUpUntil.current = Date.now() + listenMs
  }

  const handleUtterance = async (samples: Float32Array, startedAt: number) => {
    const { settings, setAIState, addLog, setSubtitle } = useStore.getState()
    try {
      setAIState('thinking')
      const heard = parseSpeech(await window.electronAPI!.speechToText(samples)).text
      const earlier = unfinished.current
      unfinished.current = null
      const { text, command, addressed } = parseSpeech([earlier?.text, heard].filter(Boolean).join(' '))
      if (!text) return
      startedAt = earlier?.startedAt ?? startedAt

      // They paused and carried on: wait, and treat it all as one sentence
      if (hasMoreSpeech()) {
        unfinished.current = { text, startedAt }
        return
      }

      if (settings.wakeWord && !addressed && startedAt > followUpUntil.current) {
        setNotice(`Heard "${text}". Say "Hey Jarvis" first.`)
        return
      }
      followUpUntil.current = 0

      setNotice('')
      if (!command) {
        setSubtitle({ you: '', jarvis: '' })
        await reply('Yes, sir?')
        return
      }

      const before = useStore.getState().subtitle
      setSubtitle({ you: command, jarvis: '' })
      const { text: answer, ...options } = await sendCommand(command)
      if (answer) {
        await reply(answer, options)
      } else {
        // Not meant for JARVIS: carry on as if nothing was said
        setSubtitle(before)
        followUpUntil.current = Date.now() + (options.listenMs ?? 0)
      }
    } catch (e: any) {
      addLog({ type: 'error', message: `Voice: ${e.message}` })
      setNotice(`Voice error: ${e.message}`)
    } finally {
      setAIState('idle')
    }
  }

  // While JARVIS talks, only its name or "stop" interrupts, so background voices don't
  const handleInterrupt = async (samples: Float32Array) => {
    const { command, addressed } = parseSpeech(await window.electronAPI!.speechToText(samples))
    const stop = isStop(command)
    if (!stop && !addressed) return false
    cancelSpeech()
    return !stop
  }

  useEffect(() => {
    const { setDiagnostics, setAIState, setAudioLevel, addLog } = useStore.getState()
    if (!window.electronAPI || !micAllowed || muted) {
      setDiagnostics({ microphone: 'inactive' })
      return
    }

    let disposed = false
    let close: (() => void) | null = null
    let retry: ReturnType<typeof setTimeout> | undefined

    const connect = async () => {
      try {
        const opened = await openMicrophone(microphoneId, {
          onLevel: setAudioLevel,
          onSpeechStart: () => setAIState('listening'),
          onInterrupt: handleInterrupt,
          onUtterance: handleUtterance,
          onDisconnect: () => {
            close?.()
            close = null
            setDiagnostics({ microphone: 'error' })
            addLog({ type: 'error', message: 'Microphone disconnected' })
            retry = setTimeout(connect, 3000)
          },
        })
        if (disposed) return opened()
        close = opened
        setDiagnostics({ microphone: 'active' })
        setNotice('')
      } catch (e: any) {
        if (disposed) return
        setDiagnostics({ microphone: 'error' })
        setNotice(e.name === 'NotFoundError' ? 'No microphone found. Plug one in.' : `Microphone unavailable: ${e.message}`)
        retry = setTimeout(connect, 3000)
      }
    }
    connect()

    return () => {
      disposed = true
      clearTimeout(retry)
      close?.()
      cancelSpeech()
    }
  }, [micAllowed, microphoneId, muted])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => window.electronAPI?.onGreet(async (text) => {
    await reply(text)
    // Nobody has spoken yet, so other voices in the room must not be taken for an answer
    followUpUntil.current = 0
    useStore.getState().setAIState('idle')
  }), [])

  useEffect(() => window.electronAPI?.onAnnounce(async (text) => {
    useStore.getState().setSubtitle({ you: '' })
    await reply(text)
    useStore.getState().setAIState('idle')
  }), [])

  const hint = !window.electronAPI
    ? 'This is a preview. Download the app to talk to me'
    : !micAllowed
    ? 'Microphone is turned off in Settings'
    : wakeWord
      ? 'Say "Hey Jarvis" and talk to me'
      : 'Just speak. I\'m listening'

  return (
    <footer className="voice-footer">
      <span className={`voice-dot voice-${aiState}`} />
      {muted
        ? <button className="voice-caption" onClick={() => setMuted(false)}>Microphone muted. Click here to unmute</button>
        : <span className="voice-caption">{notice || hint}</span>}
      <button className="settings-btn" onClick={() => setSettingsOpen(true)} title="Settings">
        <svg viewBox="0 0 24 24" width="16" height="16">
          <circle cx="12" cy="12" r="3" stroke="currentColor" fill="none" strokeWidth="1.5" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2L19 19M5 19l2.8-2.8M16.2 7.8L19 5" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </footer>
  )
}
