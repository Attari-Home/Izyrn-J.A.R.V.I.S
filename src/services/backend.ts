import { useStore } from '../store/useStore'
import type { AIState } from '../store/useStore'

const DEMO_RESPONSES: Record<string, string> = {
  default: 'I\'m running in demo mode. For full functionality, run J.A.R.V.I.S. as a desktop app with Electron.',
  hello: 'Hello! I\'m J.A.R.V.I.S., your personal AI assistant. How can I help you today?',
  hi: 'Good day. I\'m at your service. What would you like me to do?',
  'how are you': 'All systems are nominal. Running at peak efficiency, as always.',
  help: 'I can launch applications, manage files, monitor your system, and have conversations. Try asking me to open an app or check system stats.',
  status: 'All systems operational. CPU, memory, and network are within normal parameters.',
}

function startDemoMode() {
  const store = useStore.getState()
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

  api.onTaskLog((log) => {
    useStore.getState().addLog(log)
  })

  api.loadSettings().then((saved) => {
    if (saved && Object.keys(saved).length > 0) {
      useStore.getState().updateSettings(saved)
      const hasKey = !!saved.apiKey
      useStore.getState().setDiagnostics({ ai: hasKey ? 'connected' : 'disconnected' })
    }
  }).catch(() => {})
}

export async function sendChatMessage(message: string): Promise<string> {
  const store = useStore.getState()
  store.addChatMessage({ role: 'user', content: message })
  store.addLog({ type: 'command', message })

  const api = window.electronAPI
  if (!api) {
    store.setAIState('thinking')
    await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200))

    const lower = message.toLowerCase().trim()
    let response = DEMO_RESPONSES.default
    for (const [key, val] of Object.entries(DEMO_RESPONSES)) {
      if (lower.includes(key)) { response = val; break }
    }

    store.addChatMessage({ role: 'assistant', content: response })
    store.setAIState('speaking')
    store.addLog({ type: 'task', message: 'Response generated' })
    setTimeout(() => useStore.getState().setAIState('idle'), 2500)
    return response
  }

  store.setAIState('thinking')

  try {
    const result = await api.aiChat(message)
    if (result.success && result.content) {
      store.addChatMessage({ role: 'assistant', content: result.content })
      store.setAIState('speaking')
      setTimeout(() => useStore.getState().setAIState('idle'), 2000)
      return result.content
    } else {
      const error = result.error || 'Unknown error'
      store.addChatMessage({ role: 'assistant', content: error })
      store.setAIState('idle')
      store.addLog({ type: 'error', message: error })
      return error
    }
  } catch (e: any) {
    store.setAIState('idle')
    store.addLog({ type: 'error', message: e.message })
    return e.message
  }
}

export async function saveSettingsToBackend() {
  const api = window.electronAPI
  if (!api) return

  const settings = useStore.getState().settings
  await api.saveSettings(settings)
  const hasKey = !!settings.apiKey
  useStore.getState().setDiagnostics({ ai: hasKey ? 'connected' : 'disconnected' })
}
