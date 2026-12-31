import { useState, useEffect } from 'react'
import { useStore } from '../../store/useStore'
import { cancelSpeech } from '../../services/voice'
import './Header.css'

const DOWNLOAD_URL = 'https://github.com/Attari-Home/Izyrn-J.A.R.V.I.S/releases/latest/download/JARVIS-Setup.exe'

export default function Header() {
  const { aiState, backendConnected, diagnostics, emergencyStop } = useStore()
  const [time, setTime] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const formatDate = (d: Date) =>
    d.toLocaleDateString('en-US', {
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    })

  const formatTime = (d: Date) =>
    d.toLocaleTimeString('en-US', { hour12: false })

  const aiStatusLabel = {
    idle: 'STANDBY',
    listening: 'LISTENING',
    thinking: 'PROCESSING',
    speaking: 'SPEAKING',
    executing: 'EXECUTING',
  }[aiState]

  return (
    <header className="header" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
      <div className="header-left">
        <div className="header-logo">
          <div className="logo-diamond" />
          <div className="logo-text">
            <span className="logo-title">J.A.R.V.I.S.</span>
            <span className="logo-subtitle">Just A Rather Very Intelligent System</span>
          </div>
        </div>
      </div>

      <div className="header-center">
        <div className="header-status-group">
          <StatusIndicator
            label="AI"
            status={aiState === 'idle' ? 'nominal' : 'active'}
            value={aiStatusLabel}
          />
          <StatusIndicator
            label="SYS"
            status={backendConnected ? 'nominal' : 'warning'}
            value={backendConnected ? 'ONLINE' : 'OFFLINE'}
          />
          <StatusIndicator
            label="NET"
            status={diagnostics.ai === 'connected' ? 'nominal' : 'warning'}
            value={diagnostics.ai === 'connected' ? 'LINKED' : 'UNLINKED'}
          />
          <StatusIndicator
            label="SEC"
            status="nominal"
            value="SECURE"
          />
        </div>
      </div>

      <div className="header-right">
        <div className="header-datetime">
          <span className="header-time">{formatTime(time)}</span>
          <span className="header-date">{formatDate(time)}</span>
        </div>

        <button
          className="emergency-stop"
          onClick={() => { cancelSpeech(); emergencyStop() }}
          title="Emergency Stop"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          STOP
        </button>

        {window.electronAPI ? <div className="window-controls" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <button onClick={() => window.electronAPI?.minimize()} className="win-btn win-minimize">
            <svg viewBox="0 0 12 12"><rect y="5" width="12" height="2" rx="1" /></svg>
          </button>
          <button onClick={() => window.electronAPI?.maximize()} className="win-btn win-maximize">
            <svg viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" rx="1" fill="none" strokeWidth="1.5" /></svg>
          </button>
          <button onClick={() => window.electronAPI?.close()} className="win-btn win-close">
            <svg viewBox="0 0 12 12">
              <line x1="2" y1="2" x2="10" y2="10" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="10" y1="2" x2="2" y2="10" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div> : <a className="download-btn" href={DOWNLOAD_URL} title="Download J.A.R.V.I.S. for Windows">
          <svg viewBox="0 0 12 12"><path d="M6 1v6.5M3 5l3 3 3-3M1.5 11h9" /></svg>
          DOWNLOAD
        </a>}
      </div>
    </header>
  )
}

function StatusIndicator({
  label, status, value,
}: {
  label: string
  status: 'nominal' | 'active' | 'warning' | 'error'
  value: string
}) {
  return (
    <div className={`status-indicator status-${status}`}>
      <span className="status-dot" />
      <span className="status-label">{label}</span>
      <span className="status-value">{value}</span>
    </div>
  )
}
