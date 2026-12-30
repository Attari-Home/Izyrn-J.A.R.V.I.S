import type { AIState } from '../../store/useStore'

type RGB = [number, number, number]

const STATE_COLOR: Record<AIState, string> = {
  idle: '--accent',
  listening: '--accent-secondary',
  thinking: '--accent-tertiary',
  speaking: '--accent',
  executing: '--accent-warning',
}
// How fast everything turns
const STATE_SPEED: Record<AIState, number> = { idle: 1, listening: 1.6, thinking: 6, speaking: 2, executing: 4.5 }
const WAVES = [
  { radius: 118, size: 1, turns: 5, speed: 1.7, alpha: 0.9, width: 2 },
  { radius: 122, size: 0.75, turns: 7, speed: -2.3, alpha: 0.5, width: 1.4 },
  { radius: 126, size: 0.5, turns: 9, speed: 2.9, alpha: 0.3, width: 1 },
]
const ARCS = [
  { radius: 160, parts: 3, fill: 0.55, speed: 0.35, alpha: 0.55, width: 2.5 },
  { radius: 178, parts: 24, fill: 0.5, speed: -0.18, alpha: 0.3, width: 5 },
  { radius: 200, parts: 2, fill: 0.7, speed: -0.5, alpha: 0.35, width: 1.2 },
  { radius: 222, parts: 5, fill: 0.8, speed: 0.12, alpha: 0.2, width: 1 },
]
const RIPPLE_EVERY_S = 0.28
const FULL_SIZE = 250

function readColor(name: string): RGB {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
}

/** The glowing circle. It follows the sound level, and takes its colours from the theme. */
export class Orb {
  private time = 0
  private turn = 0
  private speed = 1
  private level = 0
  private color: RGB | null = null
  private ripples: number[] = []
  private sinceRipple = 0
  private particles: { angle: number; radius: number; speed: number; size: number; alpha: number }[] = []

  constructor(particleCount: number) {
    this.particles = Array.from({ length: particleCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 90 + Math.random() * 155,
      speed: (0.03 + Math.random() * 0.12) * (Math.random() > 0.5 ? 1 : -1),
      size: 0.5 + Math.random() * 1.6,
      alpha: 0.2 + Math.random() * 0.6,
    }))
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, state: AIState, soundLevel: number, dt: number) {
    // Everything eases towards its target, so changes of state look smooth
    const ease = Math.min(1, dt * 5)
    const sound = state === 'speaking' || state === 'listening' ? soundLevel : 0
    this.level += (sound - this.level) * Math.min(1, dt * (sound > this.level ? 18 : 6))
    this.speed += (STATE_SPEED[state] - this.speed) * ease
    const target = readColor(STATE_COLOR[state])
    this.color = this.color ? this.color.map((c, i) => c + (target[i] - c) * ease) as RGB : target
    this.time += dt
    this.turn += dt * this.speed

    const { level, time, turn } = this
    const rgb = this.color.map(Math.round).join(',')
    const color = (alpha: number) => `rgba(${rgb},${alpha})`
    const breath = Math.sin(time * 1.6)

    ctx.save()
    ctx.translate(x, y)
    ctx.scale(radius / FULL_SIZE, radius / FULL_SIZE)

    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, FULL_SIZE)
    glow.addColorStop(0, color(0.16 + level * 0.25))
    glow.addColorStop(0.5, color(0.05 + level * 0.08))
    glow.addColorStop(1, color(0))
    ctx.fillStyle = glow
    ctx.fillRect(-FULL_SIZE, -FULL_SIZE, FULL_SIZE * 2, FULL_SIZE * 2)

    // Ripples run outwards from loud moments
    this.sinceRipple += dt
    if (level > 0.25 && this.sinceRipple > RIPPLE_EVERY_S) {
      this.ripples.push(0)
      this.sinceRipple = 0
    }
    this.ripples = this.ripples.map((r) => r + dt * 0.9).filter((r) => r < 1)
    for (const r of this.ripples) {
      ctx.strokeStyle = color((1 - r) * 0.35)
      ctx.lineWidth = 2 * (1 - r) + 0.3
      ctx.beginPath()
      ctx.arc(0, 0, 125 + r * 120, 0, Math.PI * 2)
      ctx.stroke()
    }

    for (const arc of ARCS) {
      const part = (Math.PI * 2) / arc.parts
      ctx.strokeStyle = color(arc.alpha * (0.7 + level * 0.6))
      ctx.lineWidth = arc.width
      for (let i = 0; i < arc.parts; i++) {
        const start = turn * arc.speed + i * part
        ctx.beginPath()
        ctx.arc(0, 0, arc.radius + level * 10, start, start + part * arc.fill)
        ctx.stroke()
      }
    }

    for (const p of this.particles) {
      p.angle += p.speed * dt * this.speed
      const distance = p.radius + Math.sin(time * 2 + p.angle * 3) * 3 + level * 18
      ctx.fillStyle = color(p.alpha * (0.6 + level * 0.4))
      ctx.beginPath()
      ctx.arc(Math.cos(p.angle) * distance, Math.sin(p.angle) * distance, p.size, 0, Math.PI * 2)
      ctx.fill()
    }

    // The voice rings
    const wobble = 2.5 + level * 34 + (state === 'thinking' || state === 'executing' ? 4 : 0)
    for (const wave of WAVES) {
      ctx.strokeStyle = color(wave.alpha)
      ctx.lineWidth = wave.width
      ctx.beginPath()
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2
        const shape = Math.sin(a * wave.turns + time * wave.speed * 2) * 0.6 + Math.sin(a * 3 - time * wave.speed * 3) * 0.4
        const r = wave.radius + shape * wobble * wave.size
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.closePath()
      ctx.stroke()
    }

    const coreRadius = 62 + breath * 3 + level * 26
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, coreRadius)
    core.addColorStop(0, `rgba(255,255,255,${0.75 + level * 0.25})`)
    core.addColorStop(0.18, color(0.75))
    core.addColorStop(0.55, color(0.22 + level * 0.2))
    core.addColorStop(1, color(0))
    ctx.fillStyle = core
    ctx.beginPath()
    ctx.arc(0, 0, coreRadius, 0, Math.PI * 2)
    ctx.fill()

    ctx.restore()
  }
}
