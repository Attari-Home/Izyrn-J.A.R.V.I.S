import { useStore } from '../store/useStore'
import type { AIState } from '../store/useStore'

export function initBackendListeners() {
  const api = window.electronAPI
  if (!api) {
    console.warn('Not running in Electron — backend features unavailable')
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
  const api = window.electronAPI
  if (!api) return 'Backend not available. Please run inside Electron.'

  const store = useStore.getState()
  store.addChatMessage({ role: 'user', content: message })
  store.addLog({ type: 'command', message })
  store.setAIState('thinking')

  try {
    const result = await api.aiChat(message)
    if (result.success && result.content) {
      store.addChatMessage({ role: 'assistant', content: result.content })
      store.setAIState('speaking')

      setTimeout(() => {
        useStore.getState().setAIState('idle')
      }, 2000)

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
