import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  openPath: (path: string) => ipcRenderer.invoke('open-path', path),

  // System monitoring
  getVitals: () => ipcRenderer.invoke('get-vitals'),
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  getTopProcesses: (n: number) => ipcRenderer.invoke('get-top-processes', n),
  getRunningApps: () => ipcRenderer.invoke('get-running-apps'),

  // App launcher
  launchApp: (name: string) => ipcRenderer.invoke('launch-app', name),
  closeApp: (name: string) => ipcRenderer.invoke('close-app', name),

  // File management
  openFolder: (path: string) => ipcRenderer.invoke('open-folder', path),
  listFiles: (path: string, sortBy?: string) => ipcRenderer.invoke('list-files', path, sortBy),
  searchFiles: (root: string, pattern: string) => ipcRenderer.invoke('search-files', root, pattern),
  createFolder: (path: string) => ipcRenderer.invoke('create-folder', path),
  renameFile: (oldPath: string, newName: string) => ipcRenderer.invoke('rename-file', oldPath, newName),
  moveFile: (src: string, dst: string) => ipcRenderer.invoke('move-file', src, dst),
  copyFile: (src: string, dst: string) => ipcRenderer.invoke('copy-file', src, dst),
  findLargestFiles: (path: string, n: number) => ipcRenderer.invoke('find-largest-files', path, n),

  // AI Chat
  aiChat: (message: string) => ipcRenderer.invoke('ai-chat', message),
  aiClearHistory: () => ipcRenderer.invoke('ai-clear-history'),

  // ElevenLabs TTS
  elevenlabsTTS: (text: string, apiKey: string, voiceId?: string) =>
    ipcRenderer.invoke('elevenlabs-tts', text, apiKey, voiceId),

  // Local voice
  localTTS: (text: string, voice: string, speed: number) =>
    ipcRenderer.invoke('local-tts', text, voice, speed),

  // Hearing (runs on this PC)
  speechToText: (samples: Float32Array) =>
    ipcRenderer.invoke('speech-to-text', samples),
  detectVoice: (samples: Float32Array) =>
    ipcRenderer.invoke('detect-voice', samples),

  // Settings
  loadSettings: () => ipcRenderer.invoke('load-settings'),
  saveSettings: (settings: any) => ipcRenderer.invoke('save-settings', settings),

  // Emergency stop
  emergencyStop: () => ipcRenderer.send('emergency-stop'),

  // Event listeners
  onSystemVitals: (callback: (vitals: any) => void) => {
    ipcRenderer.on('system-vitals', (_event, vitals) => callback(vitals))
  },
  onAIState: (callback: (state: string) => void) => {
    ipcRenderer.on('ai-state', (_event, state) => callback(state))
  },
  onAnnounce: (callback: (text: string) => void) => {
    const listener = (_event: unknown, text: string) => callback(text)
    ipcRenderer.on('announce', listener)
    return () => { ipcRenderer.removeListener('announce', listener) }
  },
  onTaskLog: (callback: (log: any) => void) => {
    ipcRenderer.on('task-log', (_event, log) => callback(log))
  },
})
