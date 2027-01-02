import { app, clipboard } from 'electron'
import { existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { getSystemVitals, getTopProcesses, getRunningApps } from './system-monitor'
import { launchApp, openInBrowser } from './app-launcher'
import { briefing } from './briefing'
import { nowPlaying } from './media'
import { forget, remember } from './memory'
import { powershell } from './powershell'
import { addRoutine, deleteRoutine } from './routines'
import { captureScreen, readScreen } from './screen-reader'
import { addTimer, cancelTimers, describeTimers } from './timers'
import { fixTypos } from './typo-fixer'
import { windowCommand } from './windows'
import { DAYS, getNews, getWeather, lookUp } from './web-info'
import {
  openFolder, listFiles, searchFiles, createFolder,
  renameFile, moveFile, copyFile, findLargestFiles, expandPath, isSafePath,
} from './file-manager'

type Args = Record<string, any>
type Permission = 'readFiles' | 'modifyFiles' | 'launchApps' | 'controlWindows' | 'systemInfo' | 'internet'

interface Tool {
  description: string
  parameters: Record<string, { type: string; description?: string; enum?: string[] }>
  optional?: string[]
  permission?: Permission
  /** Ask the user first, whatever the permission settings say */
  alwaysConfirm?: (args: Args) => boolean
  /** Finishes the sentence "Shall I ...?" */
  describe: (args: Args) => string
  /** What to say on success when there is nothing more to work out */
  done?: (args: Args, result: any) => string
  run: (args: Args) => any
  /** Only used for requests recognised without the AI, which is quicker with fewer tools to consider */
  hiddenFromAI?: boolean
}

const sendKeys = (keys: string) =>
  powershell('Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait($env:JARVIS_KEYS)', { JARVIS_KEYS: keys })

const pressMediaKey = (code: number, times = 1) =>
  powershell(`$shell = New-Object -ComObject WScript.Shell; 1..${times} | ForEach-Object { $shell.SendKeys([char]${code}) }`)

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const cleanAppName = (name: string) => String(name).replace(/[^\p{L}\p{N} .+#-]/gu, '').trim()

async function openWebsite(address: string) {
  const url = new URL(/^[a-z]+:\/\//i.test(address) ? address : `https://${address.replace(/\s+/g, '')}`)
  if (!/^https?:$/.test(url.protocol)) throw new Error('Only web addresses can be opened')
  if (!url.hostname.includes('.')) url.hostname += '.com'
  await openInBrowser(url.href)
  return { success: true }
}

const WEB_ONLY = /^(?:youtube|google|gmail|facebook|instagram|twitter|reddit|netflix|amazon|wikipedia|tiktok|chatgpt|github|twitch|ebay|linkedin|pinterest)$/i

const MEDIA_KEYS: Record<string, [number, number?]> = {
  play_pause: [179], next: [176], previous: [177], mute: [173], volume_up: [175, 5], volume_down: [174, 5],
}

const POWER: Record<string, string> = {
  lock: 'rundll32.exe user32.dll,LockWorkStation',
  sleep: 'rundll32.exe powrprof.dll,SetSuspendState 0,1,0',
  shutdown: 'shutdown /s /t 10',
  restart: 'shutdown /r /t 10',
  sign_out: 'shutdown /l',
  cancel: 'shutdown /a',
}

const TOOLS: Record<string, Tool> = {
  open_website: {
    description: 'Open the home page of a website. To play, watch, listen to or look up something, use web_search instead',
    parameters: { url: { type: 'string' } },
    permission: 'internet',
    describe: (a) => `open ${a.url}`,
    done: (a) => `Opening ${a.url.replace(/^https?:\/\/(?:www\.)?|\.com\b.*$/g, '')}, sir.`,
    run: (a) => openWebsite(a.url),
  },
  web_search: {
    description: 'Show search results in the browser. Use for prices, shopping, videos, songs, or when the user wants to see results',
    parameters: { query: { type: 'string' }, site: { type: 'string', enum: ['google', 'youtube', 'maps', 'amazon'] } },
    optional: ['site'],
    permission: 'internet',
    describe: (a) => `search for ${a.query}`,
    done: (a) => `Here's what I found for ${a.query}, sir.`,
    run: (a) => {
      const q = encodeURIComponent(a.query)
      const pages: Record<string, string> = {
        youtube: `https://www.youtube.com/results?search_query=${q}`,
        maps: `https://www.google.com/maps/search/${q}`,
        amazon: `https://www.amazon.com/s?k=${q}`,
      }
      return openWebsite(pages[a.site] || `https://www.google.com/search?q=${q}`)
    },
  },
  open_app: {
    description: 'Open a program installed on this PC',
    parameters: { name: { type: 'string' } },
    permission: 'launchApps',
    describe: (a) => `open ${a.name}`,
    done: (a) => `${a.name} is open, sir.`,
    run: async (a) => {
      if (WEB_ONLY.test(a.name)) return openWebsite(a.name)
      const result = await launchApp(cleanAppName(a.name))
      // Give the window time to appear, in case the next step types into it
      if (result.success) await wait(1200)
      return result
    },
  },
  close_app: {
    description: 'Close an open program',
    parameters: { name: { type: 'string' } },
    permission: 'launchApps',
    describe: (a) => `close ${a.name}`,
    done: (a) => `${a.name} is closed, sir.`,
    run: async (a) => {
      const name = cleanAppName(a.name)
      if (name.length < 2) return { error: 'Which app?' }
      const closed = await powershell(
        `Get-Process | Where-Object { $_.Id -ne ${process.pid} -and $_.MainWindowHandle -ne 0 -and ($_.ProcessName -like "*$env:JARVIS_APP*" -or $_.Description -like "*$env:JARVIS_APP*") } | ForEach-Object { [void]$_.CloseMainWindow(); $_.ProcessName }`,
        { JARVIS_APP: name },
      )
      return closed ? { success: true, closed } : { error: `${name} is not open` }
    },
  },
  type_text: {
    description: 'Type text into the window the user has focused, for example a message or document',
    parameters: { text: { type: 'string' }, press_enter: { type: 'boolean', description: 'Press Enter afterwards, for example to send a message' } },
    optional: ['press_enter'],
    permission: 'controlWindows',
    describe: (a) => `type "${a.text}"${a.press_enter ? ' and press enter' : ''}`,
    done: (a) => a.press_enter ? 'Sent, sir.' : 'Typed, sir.',
    run: async (a) => {
      const escaped = String(a.text).replace(/[+^%~(){}[\]]/g, '{$&}').replace(/\r?\n/g, '+{ENTER}')
      await sendKeys(escaped + (a.press_enter ? '{ENTER}' : ''))
      return { success: true }
    },
  },
  fix_typos: {
    description: 'Correct spelling, typing and punctuation mistakes in the text the user has selected',
    parameters: {},
    permission: 'controlWindows',
    describe: () => 'correct the text you selected',
    done: (_a, r) => r.say,
    run: fixTypos,
    hiddenFromAI: true,
  },
  press_keys: {
    description: 'Press a keyboard shortcut in the focused window, in SendKeys format: ^c is Ctrl+C, %{F4} is Alt+F4, +{TAB} is Shift+Tab, {ENTER}',
    parameters: { keys: { type: 'string' } },
    permission: 'controlWindows',
    describe: (a) => `press ${a.keys}`,
    done: () => 'Done, sir.',
    run: async (a) => { await sendKeys(a.keys); return { success: true } },
  },
  media_control: {
    description: 'Play or pause, skip, mute, or make the sound a bit louder (volume_up) or quieter (volume_down)',
    parameters: { action: { type: 'string', enum: Object.keys(MEDIA_KEYS) } },
    describe: (a) => a.action,
    done: () => 'Done, sir.',
    run: async (a) => {
      const [code, times] = MEDIA_KEYS[a.action]
      await pressMediaKey(code, times)
      return { success: true }
    },
  },
  set_volume: {
    description: 'Set the volume to an exact number the user said. For "louder", "turn it up" or "quieter" use media_control',
    parameters: { percent: { type: 'integer' } },
    describe: (a) => `set the volume to ${a.percent} percent`,
    done: (a) => `Volume at ${a.percent} percent, sir.`,
    run: async (a) => {
      const steps = Math.round(Math.min(100, Math.max(0, Number(a.percent))) / 2)
      await pressMediaKey(174, 50)
      if (steps) await pressMediaKey(175, steps)
      return { success: true }
    },
  },
  open_folder: {
    description: 'Open a folder in File Explorer. Paths may be names like Downloads, or start with ~',
    parameters: { path: { type: 'string' } },
    permission: 'readFiles',
    describe: (a) => `open the folder ${a.path}`,
    done: () => "It's open, sir.",
    run: (a) => openFolder(a.path),
  },
  list_files: {
    description: 'List the files in a folder',
    parameters: { path: { type: 'string' }, sort_by: { type: 'string', enum: ['name', 'size', 'modified'] } },
    optional: ['sort_by'],
    permission: 'readFiles',
    describe: (a) => `look in ${a.path}`,
    run: (a) => {
      const result: any = listFiles(a.path, a.sort_by)
      return result.files ? { count: result.count, files: result.files.slice(0, 25).map((f: any) => f.name) } : result
    },
  },
  find_files: {
    description: 'Find files by part of their name, or the largest files if name is empty',
    parameters: { folder: { type: 'string' }, name: { type: 'string' } },
    permission: 'readFiles',
    describe: (a) => `search ${a.folder}`,
    run: (a) => {
      const result: any = a.name ? searchFiles(a.folder, a.name, 15) : findLargestFiles(a.folder, 10)
      return result.error ? result : (result.results || result.files).map((f: any) => ({ path: f.path, mb: Math.round(f.size / 104857.6) / 10 }))
    },
  },
  create_folder: {
    description: 'Create a folder',
    parameters: { path: { type: 'string', description: 'For example ~/Desktop/Holiday' } },
    permission: 'modifyFiles',
    describe: (a) => `create the folder ${a.path}`,
    done: () => 'Folder created, sir.',
    run: (a) => createFolder(a.path),
  },
  write_file: {
    description: 'Save text as a new file, for example a note, list, letter or story',
    parameters: { path: { type: 'string', description: 'For example ~/Desktop/shopping.txt' }, text: { type: 'string' } },
    permission: 'modifyFiles',
    describe: (a) => `save a file called ${a.path}`,
    done: () => 'Saved, sir.',
    run: (a) => {
      const path = expandPath(a.path)
      if (!isSafePath(path) || !['.txt', '.md', '.csv', '.html'].includes(extname(path).toLowerCase())) {
        return { error: 'Only .txt, .md, .csv and .html files in Desktop, Documents, Downloads, Pictures, Videos or Music' }
      }
      if (existsSync(path)) return { error: 'A file with that name already exists. Choose another name' }
      writeFileSync(path, a.text, 'utf-8')
      return { success: true, path }
    },
  },
  move_file: {
    description: 'Move or rename a file or folder',
    parameters: { source: { type: 'string' }, destination: { type: 'string', description: 'Full new path' } },
    permission: 'modifyFiles',
    describe: (a) => `move ${a.source} to ${a.destination}`,
    done: () => 'Moved, sir.',
    run: (a) => existsSync(expandPath(a.destination)) ? { error: 'Destination already exists. Give the full new path' } : moveFile(a.source, a.destination),
  },
  copy_file: {
    description: 'Copy a file or folder',
    parameters: { source: { type: 'string' }, destination: { type: 'string', description: 'Full new path' } },
    permission: 'modifyFiles',
    describe: (a) => `copy ${a.source} to ${a.destination}`,
    done: () => 'Copied, sir.',
    run: (a) => existsSync(expandPath(a.destination)) ? { error: 'Destination already exists. Give the full new path' } : copyFile(a.source, a.destination),
  },
  take_screenshot: {
    description: 'Save a picture of the screen to the Pictures folder',
    parameters: {},
    permission: 'controlWindows',
    describe: () => 'take a screenshot',
    done: () => 'Screenshot saved to your Pictures, sir.',
    run: async () => {
      const path = join(app.getPath('pictures'), `JARVIS ${new Date().toISOString().replace(/[:.]/g, '-')}.png`)
      writeFileSync(path, await captureScreen())
      return { success: true, path }
    },
  },
  read_screen: {
    description: 'Read the text on the screen, when the user asks about something they are looking at, such as an error message',
    parameters: {},
    permission: 'systemInfo',
    describe: () => 'look at your screen',
    run: readScreen,
  },
  clipboard: {
    description: 'Read the clipboard, or copy text to it',
    parameters: { text: { type: 'string', description: 'Text to copy. Leave out to read' } },
    optional: ['text'],
    permission: 'controlWindows',
    describe: (a) => a.text ? 'copy that to the clipboard' : 'read your clipboard',
    run: (a) => {
      if (!a.text) return { text: clipboard.readText().slice(0, 2000) }
      clipboard.writeText(a.text)
      return { success: true }
    },
  },
  system_status: {
    description: 'Get CPU, memory, disk and graphics use, and the busiest programs',
    parameters: {},
    permission: 'systemInfo',
    describe: () => 'check the system',
    run: async () => {
      const [v, processes, apps] = await Promise.all([getSystemVitals(), getTopProcesses(5), getRunningApps()])
      return {
        cpu_percent: v.cpu, ram_percent: v.ram, disk_percent: v.disk, graphics: v.gpu, uptime: v.uptime,
        busiest: processes.map((p: any) => p.name), running: apps.slice(0, 15).map((a) => a.name),
      }
    },
  },
  set_timer: {
    description: 'Set a timer or reminder',
    parameters: { amount: { type: 'number', description: 'The number the user said' }, unit: { type: 'string', enum: ['seconds', 'minutes', 'hours'] }, message: { type: 'string', description: 'What to say when it ends, for example "Sir, time to check the oven"' } },
    optional: ['message'],
    describe: () => 'set a timer',
    done: (a) => `Timer set for ${a.amount} ${a.unit}, sir.`,
    run: (a) => {
      const unit = { seconds: 1000, minutes: 60000, hours: 3600000 }[a.unit as 'seconds' | 'minutes' | 'hours']
      addTimer(Number(a.amount) * unit, a.message || 'Your timer is up.')
      return { success: true, rings_in: `${a.amount} ${a.unit}` }
    },
  },
  running_timers: {
    description: 'Say how long is left on the timers, or cancel them',
    parameters: { action: { type: 'string', enum: ['time_left', 'cancel'] } },
    describe: (a) => a.action === 'cancel' ? 'cancel your timers' : 'check your timers',
    done: (_a, r) => r.say,
    run: (a) => ({ success: true, say: a.action === 'cancel' ? (cancelTimers() ? 'Timer cancelled, sir.' : 'No timers are running, sir.') : describeTimers() }),
  },
  weather: {
    description: 'Get the weather. Leave out place if the user did not name one',
    parameters: { place: { type: 'string', description: 'City' }, day: { type: 'string', enum: ['today', 'tomorrow', ...DAYS] } },
    optional: ['place', 'day'],
    permission: 'internet',
    describe: () => 'check the weather',
    done: (_a, r) => r.say,
    run: (a) => getWeather(a.place, a.day),
  },
  news: {
    description: 'Get the latest news headlines, in general or about a topic',
    parameters: { topic: { type: 'string' } },
    optional: ['topic'],
    permission: 'internet',
    describe: () => 'check the news',
    done: (_a, r) => r.say,
    run: (a) => getNews(a.topic),
  },
  look_up: {
    description: 'Look up facts about a person, place, event or thing in Wikipedia, when you are not certain or they may have changed',
    parameters: { subject: { type: 'string' } },
    permission: 'internet',
    describe: (a) => `look up ${a.subject}`,
    run: (a) => lookUp(a.subject),
  },
  remember: {
    description: 'Remember a lasting fact when the user tells you something about themselves or asks you to remember it',
    parameters: { fact: { type: 'string', description: 'For example "The user lives in Paris"' } },
    describe: (a) => `remember that ${a.fact}`,
    done: () => "I'll remember that, sir.",
    run: (a) => remember(a.fact),
  },
  forget: {
    description: 'Forget something remembered about the user',
    parameters: { about: { type: 'string', description: 'One or two key words, or "everything"' } },
    describe: (a) => `forget ${a.about}`,
    done: () => 'Forgotten, sir.',
    run: (a) => forget(a.about),
  },
  briefing: {
    description: 'Date, weather, timers and news in one go',
    parameters: {},
    permission: 'internet',
    describe: () => 'fetch your briefing',
    done: (_a, r) => r.say,
    run: async () => ({ success: true, say: await briefing() }),
    hiddenFromAI: true,
  },
  now_playing: {
    description: 'Say what is playing',
    parameters: {},
    describe: () => 'check what is playing',
    done: (_a, r) => r.say,
    run: () => {
      const media = nowPlaying()
      return { success: true, say: media ? `That's ${media.title}${media.artist ? ` by ${media.artist}` : ''}, sir.` : 'Nothing is playing, sir.' }
    },
    hiddenFromAI: true,
  },
  add_routine: {
    description: 'Save a phrase that sets off several actions',
    parameters: { name: { type: 'string' }, actions: { type: 'string' } },
    describe: (a) => `create the routine ${a.name}`,
    done: (a) => `Understood, sir. Say "${a.name}" and I'll see to it.`,
    run: (a) => { addRoutine({ name: a.name, actions: a.actions }); return { success: true } },
    hiddenFromAI: true,
  },
  delete_routine: {
    description: 'Delete a routine',
    parameters: { name: { type: 'string' } },
    describe: (a) => `delete the routine ${a.name}`,
    done: (a) => `The ${a.name} routine is gone, sir.`,
    run: (a) => deleteRoutine(a.name) ? { success: true } : { error: `There is no routine called ${a.name}` },
    hiddenFromAI: true,
  },
  jarvis_window: {
    description: "Show, hide or quit JARVIS's own window",
    parameters: { action: { type: 'string', enum: ['show', 'hide', 'quit'] } },
    describe: (a) => `${a.action} my window`,
    done: (a) => ({ show: 'Here I am, sir.', hide: "I'll be in the background, sir.", quit: 'Goodbye, sir.' })[a.action as 'show' | 'hide' | 'quit'],
    run: (a) => { windowCommand(a.action); return { success: true } },
    hiddenFromAI: true,
  },
  power: {
    description: 'Lock, sleep, shut down, restart or sign out of the PC, or cancel a shutdown',
    parameters: { action: { type: 'string', enum: Object.keys(POWER) } },
    alwaysConfirm: (a) => !['lock', 'cancel'].includes(a.action),
    describe: (a) => `${String(a.action).replace('_', ' ')} the computer`,
    done: () => 'Very good, sir.',
    run: async (a) => { await powershell(POWER[a.action]); return { success: true } },
  },
  run_powershell: {
    description: 'Run a Windows PowerShell command. Only for things no other tool can do, such as changing settings, deleting files or installing programs',
    parameters: { command: { type: 'string' }, purpose: { type: 'string', description: 'Plain words starting with a verb, for example "delete the file notes.txt"' } },
    alwaysConfirm: () => true,
    describe: (a) => `run a system command to ${a.purpose}`,
    run: async (a) => ({ output: await powershell(a.command) }),
  },
}

export const TOOL_DEFINITIONS = Object.entries(TOOLS).filter(([, tool]) => !tool.hiddenFromAI).map(([name, tool]) => ({
  type: 'function' as const,
  function: {
    name,
    description: tool.description,
    parameters: {
      type: 'object',
      properties: tool.parameters,
      required: Object.keys(tool.parameters).filter((p) => !tool.optional?.includes(p)),
    },
  },
}))

export function needsConfirmation(name: string, args: Args, permissions: Record<string, boolean>): string | null {
  const tool = TOOLS[name]
  if (!tool) return null
  const allowed = !tool.permission || permissions[tool.permission] !== false
  return allowed && !tool.alwaysConfirm?.(args) ? null : tool.describe(args)
}

export async function runTool(name: string, args: Args): Promise<any> {
  const tool = TOOLS[name]
  if (!tool) return { error: `There is no tool called ${name}` }
  const missing = Object.keys(tool.parameters).filter((p) => !tool.optional?.includes(p) && args[p] === undefined)
  if (missing.length) return { error: `Missing: ${missing.join(', ')}` }
  for (const [key, { enum: choices }] of Object.entries(tool.parameters)) {
    if (choices && args[key] !== undefined && !choices.includes(args[key])) return { error: `${key} must be one of ${choices.join(', ')}` }
  }
  try {
    return await tool.run(args)
  } catch (e: any) {
    return { error: e.message }
  }
}

export function doneMessage(name: string, args: Args, result: any): string | null {
  return (result?.success && TOOLS[name].done?.(args, result)) || null
}
