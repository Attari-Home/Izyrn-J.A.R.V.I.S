import { BrowserWindow } from 'electron'
import { load, save } from './storage'

const FILE = 'timers.json'
interface Timer { at: number; message: string }

let timers: Timer[] = []
const handles = new Map<Timer, ReturnType<typeof setTimeout>>()

function schedule(timer: Timer) {
  handles.set(timer, setTimeout(() => {
    remove(timer)
    const window = BrowserWindow.getAllWindows()[0]
    window?.webContents.send('announce', timer.message)
    window?.flashFrame(true)
  }, Math.max(0, timer.at - Date.now())))
}

function remove(timer: Timer) {
  clearTimeout(handles.get(timer))
  handles.delete(timer)
  timers = timers.filter((t) => t !== timer)
  save(FILE, timers)
}

export function addTimer(ms: number, message: string) {
  const timer = { at: Date.now() + ms, message }
  timers.push(timer)
  save(FILE, timers)
  schedule(timer)
}

/** Picks up timers set before the app was last closed. */
export function restoreTimers() {
  if (timers.length) return
  timers = load<Timer[]>(FILE, []).map((t) => t.at < Date.now() ? { ...t, message: `While I was away, sir: ${t.message}` } : t)
  timers.forEach(schedule)
}

export function cancelTimers(): number {
  const count = timers.length
  timers.forEach(remove)
  return count
}

export function describeTimers(): string {
  if (!timers.length) return 'No timers are running, sir.'
  const left = timers.map((t) => {
    const minutes = (t.at - Date.now()) / 60000
    if (minutes < 1) return 'less than a minute'
    return minutes < 90 ? `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? '' : 's'}` : `${Math.round(minutes / 6) / 10} hours`
  })
  return left.length === 1 ? `Your timer has ${left[0]} left, sir.` : `You have ${left.length} timers, with ${left.join(', and ')} left, sir.`
}
