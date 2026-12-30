import { useRef, useEffect } from 'react'
import { useStore } from '../../store/useStore'
import './RightSidebar.css'

export default function RightSidebar() {
  return (
    <aside className="right-sidebar">
      <ProximityRadar />
      <AudioIO />
      <Diagnostics />
    </aside>
  )
}

function ProximityRadar() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animRef = useRef(0)
  const timeRef = useRef(0)
  const dotsRef = useRef<{ angle: number; dist: number; alpha: number; decay: number }[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!

    function resize() {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas!.getBoundingClientRect()
      canvas!.width = rect.width * dpr
      canvas!.height = rect.height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    const TARGET_FPS = 30
    const FRAME_INTERVAL = 1000 / TARGET_FPS
    let lastFrameTime = 0

    function draw(timestamp: number) {
      animRef.current = requestAnimationFrame(draw)
      if (timestamp - lastFrameTime < FRAME_INTERVAL) return
      const dt = (timestamp - lastFrameTime) / 1000 || 0.033
      lastFrameTime = timestamp
      timeRef.current += dt
      const t = timeRef.current
      const rect = canvas!.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      const cx = w / 2
      const cy = h / 2
      const maxR = Math.min(cx, cy) - 8

      ctx.clearRect(0, 0, w, h)

      // concentric circles
      for (let i = 1; i <= 4; i++) {
        const r = (maxR / 4) * i
        ctx.strokeStyle = `rgba(0, 212, 255, ${0.08 + (i === 4 ? 0.05 : 0)})`
        ctx.lineWidth = 0.5
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.stroke()
      }

      // crosshairs
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.06)'
      ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(cx - maxR, cy); ctx.lineTo(cx + maxR, cy)
      ctx.moveTo(cx, cy - maxR); ctx.lineTo(cx, cy + maxR)
      ctx.stroke()

      // sweep line
      const sweepAngle = t * 1.5
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.4)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(sweepAngle) * maxR, cy + Math.sin(sweepAngle) * maxR)
      ctx.stroke()

      // sweep trail
      const trailGrad = ctx.createConicGradient(sweepAngle - Math.PI / 3, cx, cy)
      trailGrad.addColorStop(0, 'transparent')
      trailGrad.addColorStop(0.08, 'rgba(0, 212, 255, 0.06)')
      trailGrad.addColorStop(0.1, 'transparent')
      ctx.fillStyle = trailGrad
      ctx.beginPath()
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2)
      ctx.fill()

      // random blips
      if (Math.random() < 0.02) {
        dotsRef.current.push({
          angle: Math.random() * Math.PI * 2,
          dist: 0.2 + Math.random() * 0.75,
          alpha: 0.8,
          decay: 0.005 + Math.random() * 0.01,
        })
      }

      dotsRef.current = dotsRef.current.filter((d) => d.alpha > 0.01)
      for (const dot of dotsRef.current) {
        dot.alpha -= dot.decay
        const dx = cx + Math.cos(dot.angle) * maxR * dot.dist
        const dy = cy + Math.sin(dot.angle) * maxR * dot.dist
        ctx.fillStyle = `rgba(0, 212, 255, ${dot.alpha})`
        ctx.beginPath()
        ctx.arc(dx, dy, 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = `rgba(0, 212, 255, ${dot.alpha * 0.3})`
        ctx.beginPath()
        ctx.arc(dx, dy, 5, 0, Math.PI * 2)
        ctx.fill()
      }

      // center dot
      ctx.fillStyle = 'rgba(0, 212, 255, 0.8)'
      ctx.beginPath()
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2)
      ctx.fill()

    }

    animRef.current = requestAnimationFrame(draw)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(animRef.current)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="glass-panel sidebar-panel radar-panel">
      <div className="section-title">Proximity Radar</div>
      <div className="radar-wrapper">
        <canvas ref={canvasRef} className="radar-canvas" />
      </div>
    </div>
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
