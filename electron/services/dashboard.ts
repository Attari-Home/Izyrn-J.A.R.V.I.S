// Live information for the panel on the main window
import { homeTown } from './memory'
import { Media, stopWatchingMedia, watchMedia } from './media'
import { getTimers, onTimersChange } from './timers'
import { Forecast, getForecast } from './web-info'

const WEATHER_EVERY_MS = 15 * 60000
const CHECK_EVERY_MS = 10000

export interface Dashboard {
  weather: Forecast | null
  /** False until the user has said where they live */
  homeKnown: boolean
  timers: { at: number; message: string }[]
  media: Media | null
}

export function startDashboard(send: (dashboard: Dashboard) => void, internetAllowed: () => boolean): () => void {
  const state: Dashboard = { weather: null, homeKnown: false, timers: getTimers(), media: null }
  let weatherFor: string | undefined
  let weatherAt = 0

  const updateWeather = async () => {
    const home = homeTown()
    if (home === weatherFor && (!home || Date.now() - weatherAt < WEATHER_EVERY_MS)) return
    if (home && !internetAllowed()) return
    if (home !== weatherFor) state.weather = null
    weatherFor = home
    weatherAt = Date.now()
    state.homeKnown = !!home
    if (home) state.weather = await getForecast(home).catch(() => state.weather)
    send(state)
  }

  onTimersChange((timers) => { state.timers = timers; send(state) })
  watchMedia((media) => { state.media = media; send(state) })
  updateWeather()
  const timer = setInterval(updateWeather, CHECK_EVERY_MS)
  send(state)

  return () => {
    clearInterval(timer)
    stopWatchingMedia()
  }
}
