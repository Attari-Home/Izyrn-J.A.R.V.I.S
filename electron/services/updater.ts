import { autoUpdater } from 'electron-updater'

/** Downloads a newer release in the background; it installs when the app closes, so the next launch is up to date. */
export function checkForUpdates(log: (message: string) => void) {
  autoUpdater.on('update-available', ({ version }) => log(`Downloading update ${version}`))
  autoUpdater.on('update-downloaded', ({ version }) => log(`Update ${version} is ready and installs when you close me`))
  autoUpdater.on('error', (e) => console.error('Update failed:', e))
  autoUpdater.checkForUpdates().catch(() => {}) // already reported by the error event
}
