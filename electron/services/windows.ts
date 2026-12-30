// The main window, the small floating one shown while another app is in use, and the icon by the clock
import { app, BrowserWindow, Menu, Tray, nativeImage, screen } from 'electron'
import { join } from 'path'
import { load, save } from './storage'

const MINI_SIZE = { width: 320, height: 150 }
const MINI_POSITION_FILE = 'mini-window.json'
const isDev = !app.isPackaged
const ICON = join(__dirname, '..', '..', isDev ? 'public' : 'dist', 'icon.png')

let main: BrowserWindow | null = null
let mini: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let miniDismissed = false
let muted = false
let options = { runInBackground: true, miniWindow: true }
let onHidden = () => {}
let blurTimer: ReturnType<typeof setTimeout> | undefined

export const getMainWindow = () => main
export const isMainVisible = () => !!main && main.isVisible() && !main.isMinimized()
export const setWindowOptions = (changed: Partial<typeof options>) => {
  options = { ...options, ...changed }
  updateMini()
}

function loadPage(window: BrowserWindow, hash = '') {
  if (isDev) window.loadURL(`http://localhost:5173/#${hash}`)
  else window.loadFile(join(__dirname, '..', '..', 'dist', 'index.html'), { hash })
}

const webPreferences = {
  preload: join(__dirname, '..', 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
}

export function showMain() {
  if (!main) return
  if (main.isMinimized()) main.restore()
  main.show()
  main.focus()
}

/** `whenHidden` runs each time the user closes the window but JARVIS stays on. */
export function createMainWindow(startHidden: boolean, whenHidden: () => void) {
  onHidden = whenHidden
  miniDismissed = startHidden
  main = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1200,
    minHeight: 800,
    frame: false,
    backgroundColor: '#050a18',
    // It keeps listening and talking while hidden
    webPreferences: { ...webPreferences, backgroundThrottling: false },
    icon: ICON,
    show: false,
  })
  loadPage(main)

  main.once('ready-to-show', () => { if (!startHidden) main?.show() })
  main.on('close', (event) => {
    if (quitting || !options.runInBackground) return
    event.preventDefault()
    main?.hide()
    onHidden()
  })
  main.on('closed', () => {
    main = null
    app.quit()
  })
  main.on('focus', () => { miniDismissed = false; updateMini() })
  // A moment's delay, so passing through another window doesn't make it flicker
  main.on('blur', () => updateMini(400))
  for (const event of ['show', 'hide', 'minimize', 'restore'] as const) {
    main.on(event as 'show', () => {
      main?.webContents.send('window-visible', isMainVisible())
      updateMini()
    })
  }
  createTray()
}

function miniPosition() {
  const saved = load<{ x: number; y: number } | null>(MINI_POSITION_FILE, null)
  const onScreen = saved && screen.getAllDisplays().some(({ workArea: a }) =>
    saved.x >= a.x - 20 && saved.y >= a.y - 20 && saved.x + MINI_SIZE.width <= a.x + a.width + 20 && saved.y + MINI_SIZE.height <= a.y + a.height + 20)
  if (onScreen) return saved
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea
  return { x: x + width - MINI_SIZE.width - 16, y: y + height - MINI_SIZE.height - 16 }
}

function createMini() {
  mini = new BrowserWindow({
    ...MINI_SIZE,
    ...miniPosition(),
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    show: false,
    title: 'JARVIS mini',
    webPreferences,
  })
  mini.setAlwaysOnTop(true, 'screen-saver')
  loadPage(mini, 'mini')
  mini.on('moved', () => {
    const [x, y] = mini!.getPosition()
    save(MINI_POSITION_FILE, { x, y })
  })
  mini.on('closed', () => { mini = null })
  mini.once('ready-to-show', () => updateMini())
}

function updateMini(delay = 0) {
  clearTimeout(blurTimer)
  blurTimer = setTimeout(() => {
    if (!main || quitting) return
    const wanted = options.miniWindow && !miniDismissed && !(isMainVisible() && main.isFocused())
    if (wanted && !mini) return createMini()
    // Clicking the floating window itself takes focus from the main one, which is fine
    if (wanted && !mini!.isVisible()) mini!.showInactive()
    if (!wanted && mini?.isVisible()) mini.hide()
  }, delay)
}

/** Passes what JARVIS is doing on to the floating window. */
export function sendToMini(state: { you?: string; muted?: boolean }, spokenTo: boolean) {
  if (spokenTo && miniDismissed) {
    miniDismissed = false
    updateMini()
  }
  if (state.muted !== undefined && state.muted !== muted) {
    muted = state.muted
    updateTrayMenu()
  }
  if (mini?.isVisible()) mini.webContents.send('mini-state', state)
}

export function miniAction(action: string) {
  if (action === 'open') showMain()
  if (action === 'mute') main?.webContents.send('set-muted', !muted)
  if (action === 'close') { miniDismissed = true; updateMini() }
}

export function windowCommand(action: string) {
  if (action === 'show') showMain()
  if (action === 'hide') main?.hide()
  // Leaves time to say goodbye
  if (action === 'quit') setTimeout(() => app.quit(), 3000)
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }))
  tray.setToolTip('J.A.R.V.I.S.')
  tray.on('click', showMain)
  updateTrayMenu()
}

function updateTrayMenu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open J.A.R.V.I.S.', click: showMain },
    { label: 'Mute microphone', type: 'checkbox', checked: muted, click: () => main?.webContents.send('set-muted', !muted) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]))
}

/** Runs `capture` while JARVIS's own windows are invisible to screenshots. */
export async function hideFromCapture<T>(capture: () => Promise<T>): Promise<T> {
  const windows = [main, mini].filter((w): w is BrowserWindow => !!w)
  windows.forEach((w) => w.setContentProtection(true))
  await new Promise((resolve) => setTimeout(resolve, 150))
  try {
    return await capture()
  } finally {
    windows.forEach((w) => { if (!w.isDestroyed()) w.setContentProtection(false) })
  }
}

app.on('before-quit', () => { quitting = true })
app.on('will-quit', () => tray?.destroy())
