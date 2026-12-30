import { useStore } from '../../store/useStore'
import OrbCanvas from './OrbCanvas'
import './AICore.css'

const STATE_LABELS = {
  idle: 'SYSTEMS NOMINAL',
  listening: 'LISTENING',
  thinking: 'THINKING',
  speaking: 'SPEAKING',
  executing: 'WORKING ON IT',
}
const PARTICLES = { low: 40, medium: 90, high: 150 }

const readOrb = () => {
  const { aiState, audioLevel, windowVisible } = useStore.getState()
  return { state: aiState, level: audioLevel, visible: windowVisible }
}

export default function AICore() {
  const aiState = useStore((s) => s.aiState)
  const quality = useStore((s) => s.settings.animationQuality)
  const density = useStore((s) => s.settings.particleDensity)
  const subtitle = useStore((s) => s.subtitle)

  return (
    <div className="ai-core-container">
      <OrbCanvas className="ai-core-canvas" particles={Math.round((PARTICLES[quality] * density) / 100)} centerY={0.42} read={readOrb} />
      <div className="ai-core-text">
        <span className={`core-state core-state-${aiState}`}>{STATE_LABELS[aiState]}</span>
        {(subtitle.you || subtitle.jarvis) && (
          // The key restarts the fade-out for each new sentence
          <div className={`subtitle ${aiState === 'idle' ? 'subtitle-done' : ''}`} key={subtitle.you + subtitle.jarvis}>
            {subtitle.you && <p className="subtitle-you">{subtitle.you}</p>}
            {subtitle.jarvis && <p className="subtitle-jarvis">{subtitle.jarvis}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
