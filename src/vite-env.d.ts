/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    minimize: () => void
    maximize: () => void
    close: () => void
    openExternal: (url: string) => Promise<void>
    openPath: (path: string) => Promise<void>

    getVitals: () => Promise<any>
    getSystemInfo: () => Promise<any>
    getTopProcesses: (n: number) => Promise<any>
    getRunningApps: () => Promise<any>

    launchApp: (name: string) => Promise<any>
    closeApp: (name: string) => Promise<any>

    openFolder: (path: string) => Promise<any>
    listFiles: (path: string, sortBy?: string) => Promise<any>
    searchFiles: (root: string, pattern: string) => Promise<any>
    createFolder: (path: string) => Promise<any>
    renameFile: (oldPath: string, newName: string) => Promise<any>
    moveFile: (src: string, dst: string) => Promise<any>
    copyFile: (src: string, dst: string) => Promise<any>
    findLargestFiles: (path: string, n: number) => Promise<any>

    aiChat: (message: string) => Promise<{ success: boolean; text?: string; detail?: string; caption?: string; listenMs?: number; error?: string }>
    aiClearHistory: () => Promise<any>

    elevenlabsTTS: (text: string, apiKey: string, voiceId?: string) => Promise<string>
    localTTS: (text: string, voice: string, speed: number) => Promise<{ samples: Float32Array; sampleRate: number }>
    speechToText: (samples: Float32Array) => Promise<string>
    detectVoice: (samples: Float32Array) => Promise<number>

    loadSettings: () => Promise<any>
    saveSettings: (settings: any) => Promise<any>

    emergencyStop: () => void

    onSystemVitals: (callback: (vitals: any) => void) => void
    onAIState: (callback: (state: string) => void) => void
    onAnnounce: (callback: (text: string) => void) => () => void
    onGreet: (callback: (text: string) => void) => () => void
    onDashboard: (callback: (dashboard: any) => void) => void
    onWindowVisible: (callback: (visible: boolean) => void) => void
    onSetMuted: (callback: (muted: boolean) => void) => void

    sendMiniState: (state: any, spokenTo: boolean) => void
    onMiniState: (callback: (state: any) => void) => void
    miniAction: (action: string) => void

    getRoutines: () => Promise<{ name: string; actions: string }[]>
    saveRoutines: (routines: { name: string; actions: string }[]) => Promise<void>

    onTaskLog: (callback: (log: any) => void) => void
  }
}
