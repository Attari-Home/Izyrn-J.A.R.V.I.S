import { useStore } from '../../store/useStore'
import './LeftSidebar.css'

export default function LeftSidebar() {
  const { systemVitals, logs } = useStore()

  return (
    <aside className="left-sidebar">
      <SystemVitals vitals={systemVitals} />
      <Telemetry logs={logs} />
    </aside>
  )
}

function SystemVitals({ vitals }: { vitals: ReturnType<typeof useStore>['systemVitals'] }) {
  return (
    <div className="glass-panel sidebar-panel">
      <div className="section-title">System Vitals</div>
      <div className="vitals-grid">
        <VitalBar label="CPU" value={vitals.cpu} unit="%" color="var(--accent)" />
        <VitalBar label="RAM" value={vitals.ram} unit="%" color="var(--accent-secondary)" />
        <VitalBar label="DISK" value={vitals.disk} unit="%" color="var(--accent-tertiary)" />
        <VitalBar
          label="GPU"
          value={vitals.gpuUsage}
          unit="%"
          color="var(--accent-warning)"
          subtext={vitals.gpu !== 'N/A' ? vitals.gpu : undefined}
        />
      </div>

      <div className="vitals-stats">
        <div className="vital-stat">
          <span className="stat-label">RAM</span>
          <span className="stat-value-sm">
            {(vitals.ramUsed / 1024).toFixed(1)} / {(vitals.ramTotal / 1024).toFixed(1)} GB
          </span>
        </div>
        <div className="vital-stat">
          <span className="stat-label">DISK</span>
          <span className="stat-value-sm">
            {(vitals.diskUsed / 1024).toFixed(0)} / {(vitals.diskTotal / 1024).toFixed(0)} GB
          </span>
        </div>
        <div className="vital-stat">
          <span className="stat-label">NET ↑</span>
          <span className="stat-value-sm">{formatBytes(vitals.networkSent)}/s</span>
        </div>
        <div className="vital-stat">
          <span className="stat-label">NET ↓</span>
          <span className="stat-value-sm">{formatBytes(vitals.networkRecv)}/s</span>
        </div>
        {vitals.battery >= 0 && (
          <div className="vital-stat">
            <span className="stat-label">BATTERY</span>
            <span className="stat-value-sm">
              {vitals.battery}% {vitals.batteryCharging ? '⚡' : ''}
            </span>
          </div>
        )}
        <div className="vital-stat">
          <span className="stat-label">UPTIME</span>
          <span className="stat-value-sm">{vitals.uptime}</span>
        </div>
      </div>
    </div>
  )
}

function VitalBar({
  label, value, unit, color, subtext,
}: {
  label: string; value: number; unit: string; color: string; subtext?: string
}) {
  const clamped = Math.min(100, Math.max(0, value))
  const isHigh = clamped > 85

  return (
    <div className="vital-bar">
      <div className="vital-bar-header">
        <span className="vital-bar-label">{label}</span>
        <span className="vital-bar-value" style={{ color: isHigh ? 'var(--accent-danger)' : color }}>
          {value.toFixed(1)}{unit}
        </span>
      </div>
      <div className="vital-bar-track">
        <div
          className="vital-bar-fill"
          style={{
            width: `${clamped}%`,
            background: isHigh
              ? 'linear-gradient(90deg, var(--accent-warning), var(--accent-danger))'
              : `linear-gradient(90deg, ${color}44, ${color})`,
            boxShadow: `0 0 8px ${color}40`,
          }}
        />
      </div>
      {subtext && <span className="vital-bar-subtext">{subtext}</span>}
    </div>
  )
}

function Telemetry({ logs }: { logs: ReturnType<typeof useStore>['logs'] }) {
  return (
    <div className="glass-panel sidebar-panel telemetry-panel">
      <div className="section-title">Telemetry</div>
      <div className="telemetry-list">
        {logs.length === 0 ? (
          <div className="telemetry-empty">No activity recorded</div>
        ) : (
          logs.slice(0, 30).map((log) => (
            <div key={log.id} className={`telemetry-entry telemetry-${log.type}`}>
              <span className="telemetry-time">
                {new Date(log.timestamp).toLocaleTimeString('en-US', { hour12: false })}
              </span>
              <span className={`telemetry-type telemetry-type-${log.type}`}>
                {log.type.toUpperCase()}
              </span>
              <span className="telemetry-msg">{log.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toFixed(0)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
