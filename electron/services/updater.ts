import { autoUpdater } from 'electron-updater'
import { load, save } from './storage'

const RELAUNCH_FILE = 'relaunch.json'
const CHECK_EVERY_MS = 4 * 3600000
let ready = false

/** Installs a downloaded update now and starts again in the background. Returns false if there is none. */
export function installUpdate(): boolean {
  if (!ready) return false
  save(RELAUNCH_FILE, { hidden: true })
  autoUpdater.quitAndInstall(true, true)
  return true
}

/** True once, right after installUpdate restarted the app. */
export function wasRelaunched(): boolean {
  const { hidden } = load(RELAUNCH_FILE, { hidden: false })
  if (hidden) save(RELAUNCH_FILE, { hidden: false })
  return hidden
}

/** Downloads newer releases in the background, now and every few hours. They install when the app closes. */
export function checkForUpdates(log: (message: string) => void, onReady: () => void) {
  autoUpdater.on('update-available', ({ version }) => log(`Downloading update ${version}`))
  autoUpdater.on('update-downloaded', ({ version }) => {
    ready = true
    log(`Update ${version} is ready and installs when you close me`)
    onReady()
  })
  autoUpdater.on('error', (e) => console.error('Update failed:', e))
  const check = () => { if (!ready) autoUpdater.checkForUpdates().catch(() => {}) } // already reported by the error event
  check()
  setInterval(check, CHECK_EVERY_MS)
}
