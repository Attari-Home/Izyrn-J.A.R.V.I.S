import { useStore } from '../../store/useStore'
import LiveInfo from './LiveInfo'
import './RightSidebar.css'

export default function RightSidebar() {
  return (
    <aside className="right-sidebar">
      <LiveInfo />
      <AudioIO />
      <Diagnostics />
    </aside>
  )
}

function AudioIO() {
  const { aiState, audioLevel } = useStore()
  const barsCount = 24

  return (
    <div className="glass-panel sidebar-panel audio-panel">
      <div className="section-title">Audio I/O</div>

      <div className="audio-section">
        <div className="audio-label">
          <span className="audio-label-icon">◉</span>
          <span>MIC INPUT</span>
          <span className={`audio-status ${aiState === 'listening' ? 'active' : ''}`}>
            {aiState === 'listening' ? 'ACTIVE' : 'STANDBY'}
          </span>
        </div>
        <div className="audio-waveform">
          {Array.from({ length: barsCount }).map((_, i) => {
            const isActive = aiState === 'listening'
            const h = isActive
              ? 4 + Math.sin(Date.now() * 0.005 + i * 0.5) * audioLevel * 20
              : 2 + Math.sin(i * 0.8) * 1
            return (
              <div
                key={i}
                className="waveform-bar"
                style={{
                  height: `${Math.max(2, h)}px`,
                  opacity: isActive ? 0.5 + audioLevel * 0.5 : 0.15,
                  background: isActive ? 'var(--accent-secondary)' : 'var(--accent-dim)',
                }}
              />
            )
          })}
        </div>
      </div>

      <div className="audio-section">
        <div className="audio-label">
          <span className="audio-label-icon">◈</span>
          <span>AUDIO OUTPUT</span>
          <span className={`audio-status ${aiState === 'speaking' ? 'active' : ''}`}>
            {aiState === 'speaking' ? 'ACTIVE' : 'IDLE'}
          </span>
        </div>
        <div className="audio-waveform">
          {Array.from({ length: barsCount }).map((_, i) => {
            const isActive = aiState === 'speaking'
            const h = isActive
              ? 4 + Math.sin(Date.now() * 0.008 + i * 0.4) * audioLevel * 25
              : 2 + Math.sin(i * 0.6) * 1
            return (
              <div
                key={i}
                className="waveform-bar"
                style={{
                  height: `${Math.max(2, h)}px`,
                  opacity: isActive ? 0.5 + audioLevel * 0.5 : 0.15,
                  background: isActive ? 'var(--accent)' : 'var(--accent-dim)',
                }}
              />
            )
          })}
        </div>
      </div>

      <div className="audio-level-meter">
        <span className="meter-label">LEVEL</span>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{ width: `${Math.min(100, audioLevel * 100)}%` }}
          />
        </div>
        <span className="meter-value">{(audioLevel * 100).toFixed(0)}%</span>
      </div>
    </div>
  )
}

function Diagnostics() {
  const { diagnostics, backendConnected } = useStore()

  const items = [
    { label: 'AI CONNECTION', status: diagnostics.ai, icon: '◆' },
    { label: 'MICROPHONE', status: diagnostics.microphone, icon: '◈' },
    { label: 'BACKEND', status: backendConnected ? 'connected' : diagnostics.backend, icon: '◇' },
    { label: 'PERMISSIONS', status: diagnostics.permissions, icon: '◉' },
  ]

  const statusColor = (s: string) => {
    if (s === 'connected' || s === 'active' || s === 'granted') return 'var(--accent-success)'
    if (s === 'starting' || s === 'partial' || s === 'inactive') return 'var(--accent-warning)'
    return 'var(--accent-danger)'
  }

  const statusLabel = (s: string) => {
    if (s === 'connected' || s === 'active' || s === 'granted') return 'OK'
    if (s === 'starting') return 'INIT'
    if (s === 'partial') return 'PARTIAL'
    if (s === 'inactive') return 'OFF'
    return 'ERR'
  }

  return (
    <div className="glass-panel sidebar-panel diagnostics-panel">
      <div className="section-title">Diagnostics</div>
      <div className="diagnostics-list">
        {items.map((item) => (
          <div key={item.label} className="diagnostic-item">
            <span className="diagnostic-icon" style={{ color: statusColor(item.status) }}>
              {item.icon}
            </span>
            <span className="diagnostic-label">{item.label}</span>
            <span
              className="diagnostic-status"
              style={{ color: statusColor(item.status) }}
            >
              {statusLabel(item.status)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
