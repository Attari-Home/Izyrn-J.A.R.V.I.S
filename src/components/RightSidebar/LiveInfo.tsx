import { useEffect, useState } from 'react'
import { useStore } from '../../store/useStore'

const ICONS: Record<string, string> = {
  clear: '☀', 'partly cloudy': '⛅', cloudy: '☁', foggy: '🌫', drizzly: '🌦', rainy: '🌧', snowy: '❄', showery: '🌧', stormy: '⛈', changeable: '⛅',
}

function timeLeft(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((at - now) / 1000))
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`
}

export default function LiveInfo() {
  const { weather, homeKnown, timers, media } = useStore((s) => s.dashboard)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!timers.length) return
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [timers])

  return (
    <div className="glass-panel sidebar-panel live-panel">
      <div className="section-title">Live</div>

      {weather ? (
        <div className="live-weather">
          <span className="live-weather-icon">{ICONS[weather.sky]}</span>
          <span className="live-temperature">{weather.temperature}°</span>
          <span className="live-place">
            {weather.place}
            <small>{weather.sky} · {weather.days[0].high}° / {weather.days[0].low}°</small>
          </span>
          <div className="live-days">
            {weather.days.slice(1, 5).map((d) => (
              <span key={d.name} title={`${d.rain}% chance of rain`}>
                <small>{d.name.slice(0, 3)}</small>
                {ICONS[d.sky]}
                <small>{d.high}°</small>
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="live-empty">{homeKnown ? 'Weather unavailable' : 'Say "I live in..." for your weather'}</p>
      )}

      <div className="live-row">
        <span className="live-label">TIMERS</span>
        {timers.length ? timers.slice(0, 3).map((t) => (
          <span key={t.at} className="live-timer"><b>{timeLeft(t.at, now)}</b><span>{t.message}</span></span>
        )) : <span className="live-empty">None running</span>}
      </div>

      <div className="live-row">
        <span className="live-label">{media && !media.playing ? 'PAUSED' : 'NOW PLAYING'}</span>
        {media ? (
          <span className="live-media"><b>{media.title}</b>{media.artist && <span>{media.artist}</span>}</span>
        ) : <span className="live-empty">Nothing playing</span>}
      </div>
    </div>
  )
}
