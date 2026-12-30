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

export interface DiagnosticStatus {
  ai: 'connected' | 'disconnected' | 'error'
  microphone: 'active' | 'inactive' | 'error'
  backend: 'connected' | 'disconnected' | 'starting'
  permissions: 'granted' | 'partial' | 'denied'
}

export interface Subtitle { you: string; jarvis: string }

export interface Dashboard {
  weather: {
    place: string
    temperature: number
    sky: string
    days: { name: string; sky: string; high: number; low: number; rain: number }[]
  } | null
  homeKnown: boolean
  timers: { at: number; message: string }[]
  media: { title: string; artist: string; playing: boolean } | null
}

/** What the floating window shows */
export interface MiniState extends Subtitle {
  aiState: AIState
  level: number
  theme: Theme
  muted: boolean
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
  elevenlabsApiKey: string
  elevenlabsVoiceId: string
  conversationMemory: boolean
  alwaysSpeak: boolean
  microphoneId: string
  speakerId: string
  localVoice: string
  speechSpeed: number
  wakeWord: boolean
  theme: Theme
  animationQuality: 'low' | 'medium' | 'high'
  particleDensity: number
  startWithWindows: boolean
  runInBackground: boolean
  miniWindow: boolean
  permissions: Permissions
}

interface JarvisStore {
  subtitle: Subtitle
  setSubtitle: (subtitle: Partial<Subtitle>) => void

  dashboard: Dashboard
  setDashboard: (dashboard: Dashboard) => void

  windowVisible: boolean
  setWindowVisible: (visible: boolean) => void

  muted: boolean
  setMuted: (muted: boolean) => void

  aiState: AIState
  setAIState: (state: AIState) => void

  systemVitals: SystemVitals
  setSystemVitals: (vitals: Partial<SystemVitals>) => void

  logs: LogEntry[]
  addLog: (log: Omit<LogEntry, 'id' | 'timestamp'>) => void
  clearLogs: () => void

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
  aiProvider: 'local',
  aiModel: 'qwen2.5:3b',
  apiKey: '',
  elevenlabsApiKey: '',
  elevenlabsVoiceId: '',
  conversationMemory: true,
  alwaysSpeak: true,
  microphoneId: 'default',
  speakerId: 'default',
  localVoice: 'alan',
  speechSpeed: 1.25,
  wakeWord: true,
  theme: 'cyan',
  animationQuality: 'high',
  particleDensity: 100,
  startWithWindows: false,
  runInBackground: true,
  miniWindow: true,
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
  subtitle: { you: '', jarvis: '' },
  setSubtitle: (subtitle) => set((s) => ({ subtitle: { ...s.subtitle, ...subtitle } })),

  dashboard: { weather: null, homeKnown: false, timers: [], media: null },
  setDashboard: (dashboard) => set({ dashboard }),

  windowVisible: true,
  setWindowVisible: (windowVisible) => set({ windowVisible }),

  muted: false,
  setMuted: (muted) => set({ muted }),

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
