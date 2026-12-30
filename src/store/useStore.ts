import { create } from 'zustand'

export type AIState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'executing'
export type Theme = 'cyan' | 'blue' | 'purple' | 'red'

export interface SystemVitals {
  cpu: number
  ram: number
  ramTotal: number
  ramUsed: number
  disk: number
  diskTotal: number
  diskUsed: number
  networkSent: number
  networkRecv: number
  gpu: string
  gpuUsage: number
  battery: number
  batteryCharging: boolean
  uptime: string
}

export interface LogEntry {
  id: string
  timestamp: string
  type: 'command' | 'task' | 'system' | 'error' | 'info'
  message: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface DiagnosticStatus {
  ai: 'connected' | 'disconnected' | 'error'
  microphone: 'active' | 'inactive' | 'error'
  backend: 'connected' | 'disconnected' | 'starting'
  permissions: 'granted' | 'partial' | 'denied'
}

export interface Permissions {
  readFiles: boolean
  modifyFiles: boolean
  launchApps: boolean
  controlWindows: boolean
  microphone: boolean
  systemInfo: boolean
  internet: boolean
}

export interface Settings {
  aiProvider: string
  aiModel: string
  apiKey: string
  conversationMemory: boolean
  microphoneId: string
  speakerId: string
  voiceId: string
  speechSpeed: number
  wakeWord: boolean
  voiceActivation: boolean
  theme: Theme
  animationQuality: 'low' | 'medium' | 'high'
  particleDensity: number
  startWithWindows: boolean
  permissions: Permissions
}

interface JarvisStore {
  aiState: AIState
  setAIState: (state: AIState) => void

  systemVitals: SystemVitals
  setSystemVitals: (vitals: Partial<SystemVitals>) => void

  logs: LogEntry[]
  addLog: (log: Omit<LogEntry, 'id' | 'timestamp'>) => void
  clearLogs: () => void

  chatMessages: ChatMessage[]
  addChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void
  clearChat: () => void

  diagnostics: DiagnosticStatus
  setDiagnostics: (d: Partial<DiagnosticStatus>) => void

  settings: Settings
  updateSettings: (s: Partial<Settings>) => void

  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void

  audioLevel: number
  setAudioLevel: (level: number) => void

  backendConnected: boolean
  setBackendConnected: (connected: boolean) => void

  emergencyStop: () => void
}

const defaultSettings: Settings = {
  aiProvider: 'openai',
  aiModel: 'gpt-4',
  apiKey: '',
  conversationMemory: true,
  microphoneId: 'default',
  speakerId: 'default',
  voiceId: '',
  speechSpeed: 1.0,
  wakeWord: false,
  voiceActivation: false,
  theme: 'cyan',
  animationQuality: 'high',
  particleDensity: 100,
  startWithWindows: false,
  permissions: {
    readFiles: true,
    modifyFiles: false,
    launchApps: true,
    controlWindows: false,
    microphone: true,
    systemInfo: true,
    internet: true,
  },
}

export const useStore = create<JarvisStore>((set, get) => ({
  aiState: 'idle',
  setAIState: (aiState) => set({ aiState }),

  systemVitals: {
    cpu: 0, ram: 0, ramTotal: 0, ramUsed: 0,
    disk: 0, diskTotal: 0, diskUsed: 0,
    networkSent: 0, networkRecv: 0,
    gpu: 'N/A', gpuUsage: 0,
    battery: -1, batteryCharging: false,
    uptime: '0:00:00',
  },
  setSystemVitals: (vitals) =>
    set((s) => ({ systemVitals: { ...s.systemVitals, ...vitals } })),

  logs: [],
  addLog: (log) =>
    set((s) => ({
      logs: [
        { ...log, id: crypto.randomUUID(), timestamp: new Date().toISOString() },
        ...s.logs,
      ].slice(0, 200),
    })),
  clearLogs: () => set({ logs: [] }),

  chatMessages: [],
  addChatMessage: (msg) =>
    set((s) => ({
      chatMessages: [
        ...s.chatMessages,
        { ...msg, id: crypto.randomUUID(), timestamp: new Date().toISOString() },
      ],
    })),
  clearChat: () => set({ chatMessages: [] }),

  diagnostics: {
    ai: 'disconnected',
    microphone: 'inactive',
    backend: 'starting',
    permissions: 'partial',
  },
  setDiagnostics: (d) =>
    set((s) => ({ diagnostics: { ...s.diagnostics, ...d } })),

  settings: defaultSettings,
  updateSettings: (s) =>
    set((state) => ({ settings: { ...state.settings, ...s } })),

  settingsOpen: false,
  setSettingsOpen: (open) => set({ settingsOpen: open }),

  audioLevel: 0,
  setAudioLevel: (level) => set({ audioLevel: level }),

  backendConnected: false,
  setBackendConnected: (connected) => set({ backendConnected: connected }),

  emergencyStop: () => {
    set({ aiState: 'idle', audioLevel: 0 })
    get().addLog({ type: 'system', message: 'EMERGENCY STOP activated' })
    window.electronAPI?.emergencyStop()
  },
}))
