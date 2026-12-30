import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { getSystemVitals, getTopProcesses, getSystemInfo, getRunningApps } from './services/system-monitor'
import { launchApp, closeApp } from './services/app-launcher'
import {
  openFolder, listFiles, searchFiles, createFolder,
  renameFile, moveFile, copyFile, findLargestFiles, expandPath,
} from './services/file-manager'
import { chat, clearHistory, AIConfig } from './services/ai-service'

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
    provider: settings.aiProvider || 'openai',
    model: settings.aiModel || 'gpt-4',
    apiKey: settings.apiKey || '',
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
    icon: join(__dirname, '..', 'public', 'icon.ico'),
    show: false,
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(join(__dirname, '..', 'dist', 'index.html'))
  }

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
  }, 2000)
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
    const response = await chat(message, config, (toolName) => {
      mainWindow?.webContents.send('ai-state', 'executing')
      mainWindow?.webContents.send('task-log', { type: 'task', message: `Executing: ${toolName}` })
    })

    mainWindow?.webContents.send('ai-state', 'speaking')
    return { success: true, content: response }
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

// Emergency stop
ipcMain.on('emergency-stop', () => {
  clearHistory()
  mainWindow?.webContents.send('ai-state', 'idle')
})

app.whenReady().then(() => {
  createWindow()
  startVitalsLoop()
})

app.on('window-all-closed', () => {
  if (vitalsTimer) clearInterval(vitalsTimer)
  app.quit()
})
