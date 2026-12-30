import { useEffect, useRef } from 'react'
import type { AIState } from '../../store/useStore'
import { Orb } from './orb'

const FRAME_MS = 1000 / 30

interface Props {
  className: string
  particles: number
  /** How far down the middle of the circle sits, 0 to 1 */
  centerY?: number
  read: () => { state: AIState; level: number; visible: boolean }
}

export default function OrbCanvas({ className, particles, centerY = 0.5, read }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const readRef = useRef(read)
  readRef.current = read

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const orb = new Orb(particles)
    let width = 0
    let height = 0
    let frame = 0
    let last = performance.now()

    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const { state, level, visible } = readRef.current()
      if (!visible || now - last < FRAME_MS - 2) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, width, height)
      const y = height * centerY
      orb.draw(ctx, width / 2, y, Math.min(width / 2, y, 330) * 0.96, state, level, dt)
    }
    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [particles, centerY])

  return <canvas ref={canvasRef} className={className} />
}
