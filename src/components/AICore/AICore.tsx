import { useRef, useEffect, useCallback } from 'react'
import { useStore, AIState } from '../../store/useStore'
import './AICore.css'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  alpha: number
  orbitRadius: number
  orbitSpeed: number
  angle: number
  layer: number
}

interface Ring {
  radius: number
  rotation: number
  speed: number
  segments: number
  gapSize: number
  width: number
  alpha: number
  direction: number
}

const STATE_COLORS: Record<AIState, { r: number; g: number; b: number }> = {
  idle: { r: 0, g: 212, b: 255 },
  listening: { r: 0, g: 255, b: 200 },
  thinking: { r: 123, g: 97, b: 255 },
  speaking: { r: 0, g: 212, b: 255 },
  executing: { r: 255, g: 159, b: 67 },
}

export default function AICore() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animRef = useRef<number>(0)
  const particlesRef = useRef<Particle[]>([])
  const ringsRef = useRef<Ring[]>([])
  const timeRef = useRef(0)
  const { aiState, audioLevel, settings } = useStore()
  const stateRef = useRef(aiState)
  const audioRef = useRef(audioLevel)

  stateRef.current = aiState
  audioRef.current = audioLevel

  const getParticleCount = useCallback(() => {
    const quality = settings.animationQuality
    const density = settings.particleDensity / 100
    const base = quality === 'low' ? 50 : quality === 'medium' ? 120 : 200
    return Math.floor(base * density)
  }, [settings.animationQuality, settings.particleDensity])

  const initParticles = useCallback((w: number, h: number) => {
    const cx = w / 2
    const cy = h / 2
    const count = getParticleCount()
    const particles: Particle[] = []

    for (let i = 0; i < count; i++) {
      const layer = Math.floor(Math.random() * 3)
      const minR = 60 + layer * 40
      const maxR = 120 + layer * 60
      const orbitRadius = minR + Math.random() * (maxR - minR)
      const angle = Math.random() * Math.PI * 2
      const speed = (0.2 + Math.random() * 0.5) * (layer === 0 ? 1 : layer === 1 ? 0.7 : 0.4)

      particles.push({
        x: cx + Math.cos(angle) * orbitRadius,
        y: cy + Math.sin(angle) * orbitRadius,
        vx: 0,
        vy: 0,
        radius: 0.5 + Math.random() * 1.5,
        alpha: 0.2 + Math.random() * 0.6,
        orbitRadius,
        orbitSpeed: speed * (Math.random() > 0.5 ? 1 : -1),
        angle,
        layer,
      })
    }
    return particles
  }, [getParticleCount])

  const initRings = useCallback(() => {
    return [
      { radius: 100, rotation: 0, speed: 0.3, segments: 24, gapSize: 8, width: 1.5, alpha: 0.5, direction: 1 },
      { radius: 130, rotation: Math.PI / 4, speed: 0.2, segments: 16, gapSize: 12, width: 1, alpha: 0.35, direction: -1 },
      { radius: 155, rotation: Math.PI / 2, speed: 0.15, segments: 32, gapSize: 6, width: 0.8, alpha: 0.25, direction: 1 },
      { radius: 185, rotation: 0, speed: 0.1, segments: 40, gapSize: 4, width: 0.5, alpha: 0.15, direction: -1 },
      { radius: 210, rotation: Math.PI / 3, speed: 0.08, segments: 20, gapSize: 10, width: 0.5, alpha: 0.1, direction: 1 },
    ]
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')!
    let w = 0, h = 0

    function resize() {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas!.getBoundingClientRect()
      w = rect.width
      h = rect.height
      canvas!.width = w * dpr
      canvas!.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      particlesRef.current = initParticles(w, h)
      ringsRef.current = initRings()
    }

    resize()
    window.addEventListener('resize', resize)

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
      const state = stateRef.current
      const audio = audioRef.current
      const color = STATE_COLORS[state]
      const cx = w / 2
      const cy = h / 2

      ctx.clearRect(0, 0, w, h)

      const pulseIntensity = state === 'speaking'
        ? 0.5 + audio * 0.5
        : state === 'listening'
          ? 0.3 + audio * 0.4
          : state === 'thinking'
            ? 0.3 + Math.sin(t * 3) * 0.2
            : 0.15 + Math.sin(t * 1.5) * 0.1

      const outerGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 250)
      outerGlow.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.08 * pulseIntensity})`)
      outerGlow.addColorStop(0.5, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.03 * pulseIntensity})`)
      outerGlow.addColorStop(1, 'transparent')
      ctx.fillStyle = outerGlow
      ctx.fillRect(0, 0, w, h)

      // rings
      for (const ring of ringsRef.current) {
        ring.rotation += ring.speed * dt * ring.direction
        const reactiveRadius = ring.radius + (state === 'speaking' ? audio * 15 : 0)
        const segAngle = (Math.PI * 2) / ring.segments
        const gapAngle = (ring.gapSize / ring.segments) * Math.PI * 2

        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${ring.alpha * (0.5 + pulseIntensity)})`
        ctx.lineWidth = ring.width

        for (let i = 0; i < ring.segments; i++) {
          const start = ring.rotation + i * segAngle
          const end = start + segAngle - gapAngle
          ctx.beginPath()
          ctx.arc(cx, cy, reactiveRadius, start, end)
          ctx.stroke()
        }
      }

      // tick marks on outermost ring
      const tickRing = 220 + (state === 'speaking' ? audio * 10 : 0)
      ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, 0.15)`
      ctx.lineWidth = 0.5
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2 + t * 0.05
        const inner = tickRing - (i % 6 === 0 ? 8 : 4)
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        ctx.lineTo(cx + Math.cos(a) * tickRing, cy + Math.sin(a) * tickRing)
        ctx.stroke()
      }

      // particles
      for (const p of particlesRef.current) {
        const speedMult = state === 'thinking' ? 2.5 :
                          state === 'speaking' ? 1.5 + audio :
                          state === 'listening' ? 1.2 :
                          state === 'executing' ? 2 : 1

        p.angle += p.orbitSpeed * dt * speedMult * 0.02
        const wobble = state === 'speaking'
          ? Math.sin(t * 5 + p.angle * 3) * audio * 15
          : Math.sin(t * 2 + p.angle * 2) * 3

        const r = p.orbitRadius + wobble
        p.x = cx + Math.cos(p.angle) * r
        p.y = cy + Math.sin(p.angle) * r

        const pa = p.alpha * (0.5 + pulseIntensity * 0.5)
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${pa})`
        ctx.fill()

        if (p.layer === 0 && p.radius > 1) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.radius + 2, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${pa * 0.2})`
          ctx.fill()
        }
      }

      // core orb
      const coreRadius = 50 + (state === 'speaking' ? audio * 10 : Math.sin(t * 2) * 3)

      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius)
      coreGrad.addColorStop(0, `rgba(${Math.min(255, color.r + 100)}, ${Math.min(255, color.g + 100)}, ${Math.min(255, color.b + 100)}, ${0.3 + pulseIntensity * 0.3})`)
      coreGrad.addColorStop(0.4, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.15 + pulseIntensity * 0.15})`)
      coreGrad.addColorStop(0.7, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.05 + pulseIntensity * 0.05})`)
      coreGrad.addColorStop(1, 'transparent')
      ctx.fillStyle = coreGrad
      ctx.beginPath()
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2)
      ctx.fill()

      // inner glow rings
      for (let i = 0; i < 3; i++) {
        const iR = 30 + i * 15 + Math.sin(t * (3 - i) + i) * 5
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${(0.15 - i * 0.04) * (0.5 + pulseIntensity)})`
        ctx.lineWidth = 0.5
        ctx.beginPath()
        ctx.arc(cx, cy, iR, 0, Math.PI * 2)
        ctx.stroke()
      }

      // center bright point
      const dotGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 8)
      dotGrad.addColorStop(0, `rgba(255, 255, 255, ${0.6 + pulseIntensity * 0.4})`)
      dotGrad.addColorStop(0.5, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.3 + pulseIntensity * 0.2})`)
      dotGrad.addColorStop(1, 'transparent')
      ctx.fillStyle = dotGrad
      ctx.beginPath()
      ctx.arc(cx, cy, 8, 0, Math.PI * 2)
      ctx.fill()

      // scanline effect
      if (state === 'thinking' || state === 'executing') {
        const scanY = cy + Math.sin(t * 2) * coreRadius
        const scanGrad = ctx.createLinearGradient(cx - 200, scanY, cx + 200, scanY)
        scanGrad.addColorStop(0, 'transparent')
        scanGrad.addColorStop(0.5, `rgba(${color.r}, ${color.g}, ${color.b}, 0.08)`)
        scanGrad.addColorStop(1, 'transparent')
        ctx.fillStyle = scanGrad
        ctx.fillRect(cx - 200, scanY - 1, 400, 2)
      }

    }

    animRef.current = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(animRef.current)
      window.removeEventListener('resize', resize)
    }
  }, [initParticles, initRings])

  const stateLabel = {
    idle: 'SYSTEMS NOMINAL',
    listening: 'VOICE INPUT ACTIVE',
    thinking: 'PROCESSING REQUEST',
    speaking: 'AUDIO OUTPUT',
    executing: 'EXECUTING TASK',
  }[aiState]

  return (
    <div className="ai-core-container">
      <canvas ref={canvasRef} className="ai-core-canvas" />
      <div className="ai-core-label">
        <span className={`core-state core-state-${aiState}`}>{stateLabel}</span>
      </div>
    </div>
  )
}
