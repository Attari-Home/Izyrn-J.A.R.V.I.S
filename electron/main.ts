import { app, ipcMain, session, shell } from 'electron'
import { getSystemVitals, getTopProcesses, getSystemInfo, getRunningApps } from './services/system-monitor'
import { launchApp, closeApp } from './services/app-launcher'
import {
  openFolder, listFiles, searchFiles, createFolder,
  renameFile, moveFile, copyFile, findLargestFiles, expandPath,
} from './services/file-manager'
import { chat, clearHistory, warmUp, AIConfig } from './services/ai-service'
import { setMemoryEnabled } from './services/memory'
import { load, save } from './services/storage'
import { restoreTimers } from './services/timers'
import { greeting } from './services/briefing'
import { startDashboard } from './services/dashboard'
import { getRoutines, saveRoutines } from './services/routines'
import { checkForUpdates, installUpdate, wasRelaunched } from './services/updater'
import { createMainWindow, getMainWindow, isMainVisible, miniAction, sendToMini, setWindowOptions, showMain } from './services/windows'
import { detectVoice, loadSpeechModel, synthesize, transcribe } from './services/speech'

let vitalsTimer: ReturnType<typeof setInterval> | null = null

const send = (channel: string, ...args: unknown[]) => getMainWindow()?.webContents.send(channel, ...args)

const loadSettings = () => load<Record<string, any>>('settings.json', {})

function applySettings(settings: Record<string, any>) {
  setMemoryEnabled(settings.conversationMemory !== false)
  setWindowOptions({ runInBackground: settings.runInBackground !== false, miniWindow: settings.miniWindow !== false })
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!settings.startWithWindows, args: ['--hidden'] })
}

function getAIConfig(settings: Record<string, any>): AIConfig {
  return {
    provider: settings.aiProvider || 'local',
    model: settings.aiModel || 'qwen2.5:3b',
    apiKey: settings.apiKey || '',
    permissions: settings.permissions || { modifyFiles: false, controlWindows: false },
  }
}

function startVitalsLoop() {
  const sendVitals = async () => {
    if (!isMainVisible()) return
    try {
      const vitals = await getSystemVitals()
      send('system-vitals', vitals)
    } catch (e) {
      console.error('Vitals error:', e)
    }
  }
  sendVitals()
  vitalsTimer = setInterval(sendVitals, 4000)
}

// Window controls
ipcMain.on('window-minimize', () => getMainWindow()?.minimize())
ipcMain.on('window-maximize', () => {
  const window = getMainWindow()
  if (window?.isMaximized()) window.unmaximize()
  else window?.maximize()
})
ipcMain.on('window-close', () => getMainWindow()?.close())
ipcMain.on('mini-state', (_event, state, spokenTo: boolean) => sendToMini(state, spokenTo))
ipcMain.on('mini-action', (_event, action: string) => miniAction(action))

ipcMain.handle('get-routines', () => getRoutines())
ipcMain.handle('save-routines', (_event, routines) => saveRoutines(routines))

ipcMain.handle('open-external', async (_event, url: string) => {
  await shell.openExternal(url)
})

ipcMain.handle('open-path', async (_event, path: string) => {
  await shell.openPath(path)
})

// System monitoring
ipcMain.handle('get-vitals', async () => {
  return await getSystemVitals()
})

ipcMain.handle('get-system-info', async () => {
  return await getSystemInfo()
})

ipcMain.handle('get-top-processes', async (_event, n: number) => {
  return await getTopProcesses(n)
})

ipcMain.handle('get-running-apps', async () => {
  return await getRunningApps()
})

// App launcher
ipcMain.handle('launch-app', async (_event, name: string) => {
  return await launchApp(name)
})

ipcMain.handle('close-app', async (_event, name: string) => {
  return await closeApp(name)
})

// File management
ipcMain.handle('open-folder', async (_event, path: string) => {
  return openFolder(path)
})

ipcMain.handle('list-files', async (_event, path: string, sortBy?: string) => {
  return listFiles(path, sortBy)
})

ipcMain.handle('search-files', async (_event, root: string, pattern: string) => {
  return searchFiles(root, pattern)
})

ipcMain.handle('create-folder', async (_event, path: string) => {
  return createFolder(path)
})

ipcMain.handle('rename-file', async (_event, oldPath: string, newName: string) => {
  return renameFile(oldPath, newName)
})

ipcMain.handle('move-file', async (_event, src: string, dst: string) => {
  return moveFile(src, dst)
})

ipcMain.handle('copy-file', async (_event, src: string, dst: string) => {
  return copyFile(src, dst)
})

ipcMain.handle('find-largest-files', async (_event, path: string, n: number) => {
  return findLargestFiles(path, n)
})

// AI Chat
ipcMain.handle('ai-chat', async (_event, message: string) => {
  const settings = loadSettings()
  const config = getAIConfig(settings)

  send('ai-state', 'thinking')

  try {
    const response = await chat(message, config, (action) => {
      send('ai-state', 'executing')
      send('task-log', { type: 'task', message: action })
    })

    return { success: true, ...response }
  } catch (e: any) {
    send('ai-state', 'idle')
    return { success: false, error: e.message }
  }
})

ipcMain.handle('ai-clear-history', () => {
  clearHistory()
  return { success: true }
})

// Settings
ipcMain.handle('load-settings', () => {
  return loadSettings()
})

ipcMain.handle('save-settings', (_event, settings: Record<string, any>) => {
  save('settings.json', settings)
  applySettings(settings)
  return { success: true }
})

// ElevenLabs TTS
ipcMain.handle('elevenlabs-tts', async (_event, text: string, apiKey: string, voiceId?: string) => {
  const { net } = require('electron')
  const voice = voiceId || 'onwK4e9ZLuTAKqWW03F9' // Daniel, British
  return new Promise((resolve, reject) => {
    const req = net.request({
      url: `https://api.elevenlabs.io/v1/text-to-speech/${voice}`,
      method: 'POST',
    })
    req.setHeader('Content-Type', 'application/json')
    req.setHeader('xi-api-key', apiKey)
    const chunks: Buffer[] = []
    req.on('response', (response: any) => {
      if (response.statusCode !== 200) {
        let errData = ''
        response.on('data', (c: Buffer) => { errData += c.toString() })
        response.on('end', () => reject(new Error(`ElevenLabs error ${response.statusCode}: ${errData.slice(0, 200)}`)))
        return
      }
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => {
        const buffer = Buffer.concat(chunks)
        resolve(buffer.toString('base64'))
      })
    })
    req.on('error', reject)
    req.write(JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }))
    req.end()
  })
})

// Local voice
ipcMain.handle('local-tts', (_event, text: string, voice: string, speed: number) => synthesize(text, voice, speed))

// Speech-to-text
ipcMain.handle('speech-to-text', (_event, samples: Float32Array) => transcribe(samples))
ipcMain.handle('detect-voice', (_event, samples: Float32Array) => detectVoice(samples))

// Emergency stop
ipcMain.on('emergency-stop', () => {
  clearHistory()
  send('ai-state', 'idle')
})

// Two copies would both listen and answer
if (!app.requestSingleInstanceLock()) app.exit()
app.on('second-instance', () => {
  showMain()
})

const log = (message: string) => send('task-log', { type: 'system', message })
let stopDashboard = () => {}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(true))
  session.defaultSession.setPermissionCheckHandler(() => true)

  const startHidden = process.argv.includes('--hidden') || wasRelaunched()
  applySettings(loadSettings())
  createMainWindow(startHidden, installUpdate)
  getMainWindow()!.webContents.once('did-finish-load', () => {
    if (!startHidden) send('greet', greeting())
    restoreTimers((message) => {
      send('announce', message)
      getMainWindow()?.flashFrame(true)
    })
    stopDashboard = startDashboard((dashboard) => send('dashboard', dashboard), () => loadSettings().permissions?.internet !== false)
    // Nobody is looking, so an update can go straight in
    if (app.isPackaged) checkForUpdates(log, () => { if (!isMainVisible()) installUpdate() })
  })
  startVitalsLoop()
  warmUp(getAIConfig(loadSettings()), log).catch((e) => console.error('AI failed to start:', e))
  const { localVoice = 'alan', speechSpeed = 1.25 } = loadSettings()
  // The voice first: it greets the user while the rest loads
  synthesize(greeting(), localVoice, speechSpeed)
    .then(() => loadSpeechModel())
    .then(() => synthesize('Yes, sir?', localVoice, speechSpeed))
    .catch((e) => console.error('Speech models failed to load:', e))
})

app.on('will-quit', () => {
  if (vitalsTimer) clearInterval(vitalsTimer)
  stopDashboard()
})
