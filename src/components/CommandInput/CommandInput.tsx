import { useState, useRef, useEffect } from 'react'
import { useStore } from '../../store/useStore'
import { sendChatMessage } from '../../services/backend'
import { startListening, stopListening, speak, cancelSpeech } from '../../services/voice'
import './CommandInput.css'

export default function CommandInput() {
  const [input, setInput] = useState('')
  const [isListening, setIsListening] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const {
    aiState, setAIState, addLog,
    setSettingsOpen, settings, chatMessages,
  } = useStore()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== inputRef.current) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleSubmit = async (text?: string) => {
    const msg = (text || input).trim()
    if (!msg) return
    setInput('')

    const response = await sendChatMessage(msg)

    if (settings.voiceActivation || aiState === 'speaking') {
      speak(response, settings.voiceId, settings.speechSpeed).then(() => {
        useStore.getState().setAIState('idle')
      })
    }
  }

  const toggleMicrophone = async () => {
    if (aiState === 'speaking') {
      cancelSpeech()
      setAIState('idle')
      return
    }

    if (isListening) {
      stopListening()
      setIsListening(false)
      setAIState('idle')
    } else {
      setIsListening(true)
      setAIState('listening')
      try {
        const transcript = await startListening(
          settings.wakeWord,
          (level) => useStore.getState().setAudioLevel(level),
        )
        setIsListening(false)
        if (transcript) {
          handleSubmit(transcript)
        } else {
          setAIState('idle')
        }
      } catch {
        setIsListening(false)
        setAIState('idle')
        addLog({ type: 'error', message: 'Microphone error or speech not recognized' })
      }
    }
  }

  const recentChat = chatMessages.slice(-4)

  return (
    <footer className="command-footer">
      <div className="command-chat-preview">
        {recentChat.map((msg) => (
          <div key={msg.id} className={`chat-preview-msg chat-${msg.role}`}>
            <span className="chat-role">{msg.role === 'user' ? 'YOU' : 'JARVIS'}</span>
            <span className="chat-text">{msg.content}</span>
          </div>
        ))}
      </div>

      <div className="command-bar">
        <button
          className={`mic-btn ${isListening ? 'mic-active' : ''} ${aiState === 'speaking' ? 'mic-speaking' : ''}`}
          onClick={toggleMicrophone}
          title={isListening ? 'Stop listening' : aiState === 'speaking' ? 'Interrupt' : 'Start listening'}
        >
          <svg viewBox="0 0 24 24" width="18" height="18">
            {isListening ? (
              <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
            ) : (
              <>
                <path d="M12 1a4 4 0 00-4 4v6a4 4 0 008 0V5a4 4 0 00-4-4z" fill="currentColor" />
                <path d="M19 11a7 7 0 01-14 0M12 19v4M8 23h8" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinecap="round" />
              </>
            )}
          </svg>
          {isListening && <span className="mic-pulse" />}
        </button>

        <div className="command-input-wrapper">
          <span className="command-prompt">&gt;</span>
          <input
            ref={inputRef}
            type="text"
            className="command-input"
            placeholder="Enter command or ask JARVIS..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit()
              }
            }}
            disabled={aiState === 'thinking' || aiState === 'executing'}
          />
          <button
            className="send-btn"
            onClick={() => handleSubmit()}
            disabled={!input.trim() || aiState === 'thinking'}
          >
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path d="M22 2L11 13M22 2L15 22L11 13M22 2L2 9L11 13" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <button
          className="settings-btn"
          onClick={() => setSettingsOpen(true)}
          title="Settings"
        >
          <svg viewBox="0 0 24 24" width="16" height="16">
            <circle cx="12" cy="12" r="3" stroke="currentColor" fill="none" strokeWidth="1.5" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" stroke="currentColor" fill="none" strokeWidth="1.5" />
          </svg>
        </button>
      </div>
    </footer>
  )
}
