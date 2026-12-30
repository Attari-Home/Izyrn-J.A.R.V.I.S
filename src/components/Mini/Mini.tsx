import { useEffect, useRef, useState } from 'react'
import type { AIState, MiniState } from '../../store/useStore'
import OrbCanvas from '../AICore/OrbCanvas'
import './Mini.css'

const HINT: Record<AIState, string> = {
  idle: 'Say "Hey Jarvis"', listening: 'Listening...', thinking: 'Thinking...', speaking: '', executing: 'Working on it...',
}

/** The small window that floats over other apps. The main window does the work and sends what to show. */
export default function Mini() {
  const [state, setState] = useState<MiniState>({ aiState: 'idle', level: 0, you: '', jarvis: '', theme: 'cyan', muted: false })
  const latest = useRef(state)
  latest.current = state

  useEffect(() => {
    document.documentElement.classList.add('mini-page')
    window.electronAPI?.onMiniState(setState)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme)
  }, [state.theme])

  const act = (action: string) => () => window.electronAPI?.miniAction(action)
  const { aiState, you, jarvis, muted } = state

  return (
    <div className="mini">
      <OrbCanvas className="mini-orb" particles={24} read={() => ({ state: latest.current.aiState, level: latest.current.level, visible: true })} />
      <div className="mini-text">
        {you && <p className="mini-you">{you}</p>}
        <p className="mini-jarvis">{muted ? 'Microphone muted' : jarvis || HINT[aiState]}</p>
      </div>
      <div className="mini-buttons">
        <button onClick={act('mute')} title={muted ? 'Unmute' : 'Mute'} className={muted ? 'mini-muted' : ''}>
          <svg viewBox="0 0 16 16"><path d="M8 1.5a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0v-4a2 2 0 0 0-2-2zM3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" />{muted && <path d="M2 2l12 12" />}</svg>
        </button>
        <button onClick={act('open')} title="Open J.A.R.V.I.S.">
          <svg viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9" /></svg>
        </button>
        <button onClick={act('close')} title="Hide this (still listening)">
          <svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
    </div>
  )
}
