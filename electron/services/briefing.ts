import { homeTown } from './memory'
import { describeTimers, getTimers } from './timers'
import { getNews, getWeather } from './web-info'

export function greeting(): string {
  const hour = new Date().getHours()
  return `Good ${hour < 5 ? 'evening' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, sir.`
}

export async function briefing(): Promise<string> {
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  // Whatever can't be fetched is simply left out
  const [weather, news] = await Promise.all([
    homeTown() ? getWeather().then((r) => r.say, () => '') : Promise.resolve("Tell me where you live, and I'll include the weather."),
    getNews().then((r) => r.say, () => ''),
  ])
  return [greeting(), `It's ${date}.`, weather, getTimers().length ? describeTimers() : '', news].filter(Boolean).join(' ')
}
