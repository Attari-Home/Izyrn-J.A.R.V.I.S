import { exec, spawn } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import { promisify } from 'util'
import { shell } from 'electron'

const execAsync = promisify(exec)

const COMMON_APPS: Record<string, string[]> = {
  minecraft: [
    join(process.env.PROGRAMFILES || '', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
  ],
  discord: [
    join(process.env.LOCALAPPDATA || '', 'Discord', 'Update.exe'),
  ],
  chrome: [
    join(process.env.PROGRAMFILES || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ],
  firefox: [
    join(process.env.PROGRAMFILES || '', 'Mozilla Firefox', 'firefox.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Mozilla Firefox', 'firefox.exe'),
    join(process.env.LOCALAPPDATA || '', 'Mozilla Firefox', 'firefox.exe'),
  ],
  edge: [
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.PROGRAMFILES || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ],
  notepad: ['notepad.exe'],
  calculator: ['calc.exe'],
  'file explorer': ['explorer.exe'],
  explorer: ['explorer.exe'],
  settings: ['ms-settings:'],
  'task manager': ['taskmgr.exe'],
  paint: ['mspaint.exe'],
  terminal: ['wt.exe'],
  powershell: ['powershell.exe'],
  cmd: ['cmd.exe'],
  spotify: [
    join(process.env.APPDATA || '', 'Spotify', 'Spotify.exe'),
  ],
  steam: [
    join(process.env['ProgramFiles(x86)'] || '', 'Steam', 'steam.exe'),
    join(process.env.PROGRAMFILES || '', 'Steam', 'steam.exe'),
  ],
  'visual studio code': [
    join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
  ],
  vscode: [
    join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
  ],
  'vs code': [
    join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
  ],
  ollama: [
    join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe'),
  ],
}

async function findInStartMenu(name: string): Promise<string | null> {
  const searchDirs = [
    join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs',
  ]

  try {
    const { stdout } = await execAsync(
      `powershell -NoProfile -Command "Get-ChildItem '${searchDirs[0]}','${searchDirs[1]}' -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -match '${name.replace(/'/g, "''")}' } | Select-Object -First 1 -ExpandProperty FullName"`,
      { timeout: 5000 },
    )
    const lnkPath = stdout.trim()
    if (lnkPath) return lnkPath
  } catch {}

  return null
}

async function findInRegistry(name: string): Promise<string | null> {
  try {
    const { stdout } = await execAsync(
      `reg query "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths" /s /f "${name}" 2>nul`,
      { timeout: 5000 },
    )
    const match = stdout.match(/\(Default\)\s+REG_SZ\s+(.+)/i)
    if (match?.[1]) {
      const p = match[1].trim()
      if (existsSync(p)) return p
    }
  } catch {}
  return null
}

export async function findApp(name: string): Promise<string | null> {
  const lower = name.toLowerCase().trim()

  if (COMMON_APPS[lower]) {
    for (const p of COMMON_APPS[lower]) {
      if (p.startsWith('ms-') || p === 'notepad.exe' || p === 'calc.exe' ||
          p === 'explorer.exe' || p === 'taskmgr.exe' || p === 'mspaint.exe' ||
          p === 'wt.exe' || p === 'powershell.exe' || p === 'cmd.exe') {
        return p
      }
      if (existsSync(p)) return p
    }
  }

  const startMenuResult = await findInStartMenu(lower)
  if (startMenuResult) return startMenuResult

  const registryResult = await findInRegistry(lower)
  if (registryResult) return registryResult

  return null
}

export async function launchApp(name: string): Promise<{ success: boolean; path?: string; error?: string }> {
  const path = await findApp(name)
  if (!path) {
    return { success: false, error: `Could not find application: ${name}` }
  }

  try {
    if (path.startsWith('ms-')) {
      await shell.openExternal(path)
    } else if (path.endsWith('.lnk')) {
      await shell.openPath(path)
    } else if (name.toLowerCase().includes('discord') && path.includes('Update.exe')) {
      spawn(path, ['--processStart', 'Discord.exe'], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn(path, [], { detached: true, stdio: 'ignore' }).unref()
    }
    return { success: true, path }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

/** Opens a web page in Firefox, or in the default browser if Firefox is missing or won't start */
export async function openInBrowser(url: string): Promise<void> {
  const firefox = COMMON_APPS.firefox.find((p) => existsSync(p))
  if (firefox) {
    const started = await new Promise<boolean>((resolve) => {
      const child = spawn(firefox, ['-new-tab', url], { detached: true, stdio: 'ignore' })
      child.once('error', () => resolve(false))
      child.once('spawn', () => {
        child.unref()
        resolve(true)
      })
    }).catch(() => false)
    if (started) return
  }
  await shell.openExternal(url)
}

export async function closeApp(name: string): Promise<{ success: boolean; closed?: string[]; error?: string }> {
  const lower = name.toLowerCase().trim()
  try {
    const { stdout } = await execAsync(
      `powershell -NoProfile -Command "Get-Process | Where-Object { $_.ProcessName -match '${lower.replace(/'/g, "''")}' } | Select-Object -ExpandProperty ProcessName -Unique"`,
      { timeout: 5000 },
    )
    const procs = stdout.trim().split('\n').filter(Boolean)
    if (procs.length === 0) {
      return { success: false, error: `No running process found matching: ${name}` }
    }

    await execAsync(
      `powershell -NoProfile -Command "Get-Process | Where-Object { $_.ProcessName -match '${lower.replace(/'/g, "''")}' } | Stop-Process -Force -ErrorAction SilentlyContinue"`,
      { timeout: 10000 },
    )
    return { success: true, closed: procs }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}
