// What Windows says is playing. One long-lived script: starting PowerShell each time would be far heavier.
import { ChildProcess, spawn } from 'child_process'
import { createInterface } from 'readline'
import { WINRT } from './powershell'

export interface Media { title: string; artist: string; playing: boolean }

const WATCH = `${WINRT}
$type = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$properties = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$manager = Await ($type::RequestAsync()) $type
$last = ''
while (Get-Process -Id $env:JARVIS_PID -ErrorAction SilentlyContinue) {
  $now = 'null'
  try {
    $session = $manager.GetCurrentSession()
    if ($session) {
      $media = Await ($session.TryGetMediaPropertiesAsync()) $properties
      if ($media.Title) { $now = @{ title = $media.Title; artist = $media.Artist; playing = ($session.GetPlaybackInfo().PlaybackStatus -eq 'Playing') } | ConvertTo-Json -Compress }
    }
  } catch {}
  if ($now -ne $last) { [Console]::WriteLine($now); $last = $now }
  Start-Sleep -Seconds 2
}`

let watcher: ChildProcess | null = null
let current: Media | null = null
export const nowPlaying = () => current

export function watchMedia(onChange: (media: Media | null) => void) {
  watcher = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WATCH], {
    env: { ...process.env, JARVIS_PID: String(process.pid) },
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  })
  watcher.on('error', (e) => console.error('Could not watch media:', e))
  createInterface({ input: watcher.stdout! }).on('line', (line) => {
    try {
      current = JSON.parse(line)
      onChange(current)
    } catch {}
  })
}

export const stopWatchingMedia = () => { watcher?.kill() }
