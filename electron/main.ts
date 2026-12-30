import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { getSystemVitals, getTopProcesses, getSystemInfo, getRunningApps } from './services/system-monitor'
import { launchApp, closeApp } from './services/app-launcher'
import {
  openFolder, listFiles, searchFiles, createFolder,
  renameFile, moveFile, copyFile, findLargestFiles, expandPath,
} from './services/file-manager'
import { chat, clearHistory, warmUp, AIConfig } from './services/ai-service'
import { checkForUpdates } from './services/updater'
import { detectVoice, loadSpeechModel, synthesize, transcribe } from './services/speech'

let mainWindow: BrowserWindow | null = null
let vitalsTimer: ReturnType<typeof setInterval> | null = null

const isDev = !app.isPackaged

const CONFIG_DIR = join(process.env.APPDATA || join(require('os').homedir(), 'AppData', 'Roaming'), 'JARVIS')
const CONFIG_FILE = join(CONFIG_DIR, 'settings.json')

function loadSettings(): Record<string, any> {
  try {
    if (existsSync(CONFIG_FILE)) {
      return JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'))
    }
  } catch {}
  return {}
}

function saveSettings(settings: Record<string, any>) {
  mkdirSync(CONFIG_DIR, { recursive: true })
  writeFileSync(CONFIG_FILE, JSON.stringify(settings, null, 2))
}

function getAIConfig(settings: Record<string, any>): AIConfig {
  return {
    provider: settings.aiProvider || 'local',
    model: settings.aiModel || 'qwen2.5:3b',
    apiKey: settings.apiKey || '',
    permissions: settings.permissions || { modifyFiles: false, controlWindows: false },
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1200,
    minHeight: 800,
    frame: false,
    transparent: false,
    backgroundColor: '#050a18',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
    icon: join(__dirname, '..', isDev ? 'public' : 'dist', 'icon.png'),
    show: false,
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(true)
  })
  mainWindow.webContents.session.setPermissionCheckHandler(() => true)

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function startVitalsLoop() {
  vitalsTimer = setInterval(async () => {
    if (!mainWindow) return
    try {
      const vitals = await getSystemVitals()
      mainWindow.webContents.send('system-vitals', vitals)
    } catch (e) {
      console.error('Vitals error:', e)
    }
  }, 4000)
}

// Window controls
ipcMain.on('window-minimize', () => mainWindow?.minimize())
ipcMain.on('window-maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize()
  } else {
    mainWindow?.maximize()
  }
})
ipcMain.on('window-close', () => mainWindow?.close())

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

  mainWindow?.webContents.send('ai-state', 'thinking')

  try {
    const response = await chat(message, config, (action) => {
      mainWindow?.webContents.send('ai-state', 'executing')
      mainWindow?.webContents.send('task-log', { type: 'task', message: action })
    })

    return { success: true, ...response }
  } catch (e: any) {
    mainWindow?.webContents.send('ai-state', 'idle')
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
  saveSettings(settings)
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
  mainWindow?.webContents.send('ai-state', 'idle')
})

// Two copies would both listen and answer
if (!app.requestSingleInstanceLock()) app.exit()
app.on('second-instance', () => {
  if (mainWindow?.isMinimized()) mainWindow.restore()
  mainWindow?.focus()
})

const log = (message: string) => mainWindow?.webContents.send('task-log', { type: 'system', message })

app.whenReady().then(() => {
  createWindow()
  startVitalsLoop()
  if (app.isPackaged) mainWindow!.webContents.once('did-finish-load', () => checkForUpdates(log))
  warmUp(getAIConfig(loadSettings()), log).catch((e) => console.error('AI failed to start:', e))
  loadSpeechModel()
    .then(() => {
      const { localVoice = 'alan', speechSpeed = 1.25 } = loadSettings()
      return synthesize('Yes, sir?', localVoice, speechSpeed)
    })
    .catch((e) => console.error('Speech models failed to load:', e))
})

app.on('window-all-closed', () => {
  if (vitalsTimer) clearInterval(vitalsTimer)
  app.quit()
})
