import { useStore } from '../store/useStore'
import type { AIState } from '../store/useStore'

function startDemoMode() {
  const store = useStore.getState()
  store.setDashboard({
    homeKnown: true,
    weather: {
      place: 'London', temperature: 14, sky: 'partly cloudy',
      days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map((name, i) => ({
        name, sky: ['partly cloudy', 'clear', 'rainy', 'cloudy', 'clear'][i], high: 16 + i, low: 8 + i, rain: [10, 0, 80, 20, 0][i],
      })),
    },
    timers: [{ at: Date.now() + 25 * 60000, message: 'Check the oven' }],
    media: { title: 'Back in Black', artist: 'AC/DC', playing: true },
  })
  store.setSubtitle({ jarvis: 'Good day, sir. All systems are ready.' })
  store.setBackendConnected(true)
  store.setDiagnostics({ backend: 'connected', ai: 'connected', microphone: 'inactive', permissions: 'granted' })
  store.addLog({ type: 'system', message: 'J.A.R.V.I.S. initialized — demo mode' })
  store.addLog({ type: 'info', message: 'System diagnostics: all nominal' })
  store.addLog({ type: 'system', message: 'Neural network online' })

  let tick = 0
  setInterval(() => {
    tick++
    const s = useStore.getState()
    const t = Date.now() / 1000
    s.setSystemVitals({
      cpu: 15 + Math.sin(t * 0.3) * 12 + Math.random() * 5,
      ram: 58 + Math.sin(t * 0.1) * 8 + Math.random() * 3,
      ramTotal: 32768,
      ramUsed: 19000 + Math.sin(t * 0.1) * 2600,
      disk: 62.4 + Math.sin(t * 0.02) * 2,
      diskTotal: 512000,
      diskUsed: 319500,
      networkSent: Math.abs(Math.sin(t * 0.5) * 1200000 + Math.random() * 500000),
      networkRecv: Math.abs(Math.sin(t * 0.4) * 2800000 + Math.random() * 800000),
      gpu: 'NVIDIA GeForce RTX 3070',
      gpuUsage: 8 + Math.sin(t * 0.2) * 6 + Math.random() * 4,
      battery: -1,
      batteryCharging: false,
      uptime: formatUptime(tick * 2 + 36000),
    })

    if (tick % 15 === 0) {
      const events = [
        { type: 'info' as const, message: 'Network throughput stable' },
        { type: 'system' as const, message: 'Memory optimization complete' },
        { type: 'info' as const, message: 'Security scan: no threats detected' },
        { type: 'system' as const, message: 'Background tasks: 3 running' },
        { type: 'task' as const, message: 'Telemetry sync completed' },
        { type: 'info' as const, message: 'CPU thermal: nominal range' },
      ]
      s.addLog(events[Math.floor(Math.random() * events.length)])
    }
  }, 2000)
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function initBackendListeners() {
  const api = window.electronAPI
  if (!api) {
    startDemoMode()
    return
  }

  const store = useStore.getState()
  store.setBackendConnected(true)
  store.setDiagnostics({ backend: 'connected' })
  store.addLog({ type: 'system', message: 'Backend initialized' })

  api.onSystemVitals((vitals) => {
    useStore.getState().setSystemVitals(vitals)
  })

  api.onAIState((state) => {
    useStore.getState().setAIState(state as AIState)
  })

  api.onDashboard((dashboard) => useStore.getState().setDashboard(dashboard))
  api.onWindowVisible((visible) => useStore.getState().setWindowVisible(visible))
  api.onSetMuted((muted) => useStore.getState().setMuted(muted))

  // Keep the floating window up to date
  useStore.subscribe((s, before) => {
    if (s.aiState === before.aiState && s.audioLevel === before.audioLevel && s.subtitle === before.subtitle
      && s.settings.theme === before.settings.theme && s.muted === before.muted && s.windowVisible === before.windowVisible) return
    const spokenTo = s.subtitle !== before.subtitle
    api.sendMiniState({ aiState: s.aiState, level: s.audioLevel, ...s.subtitle, theme: s.settings.theme, muted: s.muted }, spokenTo)
  })

  api.onTaskLog((log) => {
    useStore.getState().addLog(log)
  })

  api.loadSettings().then((saved) => {
    if (saved && Object.keys(saved).length > 0) {
      useStore.getState().updateSettings(saved)
    }
    updateAIStatus()
  }).catch(() => {})
}

export async function sendCommand(message: string): Promise<{ text: string; detail?: string; caption?: string; listenMs?: number }> {
  const { addLog } = useStore.getState()
  addLog({ type: 'command', message })
  const result = await window.electronAPI!.aiChat(message)
  if (!result.success) throw new Error(result.error)
  const { text = '', detail, caption, listenMs } = result
  if (text) addLog({ type: 'info', message: caption || text })
  return { text, detail, caption, listenMs }
}

function updateAIStatus() {
  const { settings, setDiagnostics } = useStore.getState()
  const ready = settings.aiProvider === 'local' || !!settings.apiKey
  setDiagnostics({
    ai: ready ? 'connected' : 'disconnected',
    permissions: Object.values(settings.permissions).every(Boolean) ? 'granted' : 'partial',
  })
}

export async function saveSettingsToBackend() {
  const api = window.electronAPI
  if (!api) return

  const settings = useStore.getState().settings
  await api.saveSettings(settings)
  updateAIStatus()
}
