// Answers from free public services, so JARVIS can say them instead of opening a browser
import { app } from 'electron'
import { homeTown } from './memory'

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { headers: { 'User-Agent': 'JARVIS-Desktop' }, signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new Error(`The service answered with error ${response.status}`)
  return response
}

const SKIES: [number, string][] = [
  [0, 'clear'], [2, 'partly cloudy'], [3, 'cloudy'], [48, 'foggy'], [57, 'drizzly'], [67, 'rainy'],
  [77, 'snowy'], [82, 'showery'], [86, 'snowy'], [99, 'stormy'],
]
const sky = (code: number) => SKIES.find(([max]) => code <= max)?.[1] ?? 'changeable'

export const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export interface Forecast {
  place: string
  temperature: number
  sky: string
  /** Today and the next six days */
  days: { name: string; sky: string; high: number; low: number; rain: number }[]
}

export async function getForecast(town: string): Promise<Forecast | null> {
  // The service finds "London" but not "London, UK"
  const { results } = await (await get(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(town.split(',')[0].trim())}`)).json() as any
  if (!results?.length) return null
  const { latitude, longitude, name } = results[0]
  const unit = app.getLocaleCountryCode() === 'US' ? 'fahrenheit' : 'celsius'
  const { current, daily } = await (await get(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=auto&temperature_unit=${unit}`,
  )).json() as any
  return {
    place: name,
    temperature: Math.round(current.temperature_2m),
    sky: sky(current.weather_code),
    days: daily.time.map((date: string, i: number) => ({
      name: DAYS[new Date(date).getUTCDay()],
      sky: sky(daily.weather_code[i]),
      high: Math.round(daily.temperature_2m_max[i]),
      low: Math.round(daily.temperature_2m_min[i]),
      rain: Math.round(daily.precipitation_probability_max[i]),
    })),
  }
}

export async function getWeather(place?: string, day = 'today'): Promise<{ success?: boolean; say?: string; error?: string }> {
  const town = place && !/\b(?:my|your|current|here|local|location|user)\b/i.test(place) ? place : homeTown()
  if (!town) return { error: 'You do not know where the user lives. Ask which city they are in' }
  const forecast = await getForecast(town)
  if (!forecast) return { error: `No place called ${town} was found` }

  const i = day === 'tomorrow' ? 1 : Math.max(0, forecast.days.findIndex((d) => d.name === day))
  const { high, low, rain, sky: skies } = forecast.days[i]
  const rest = `a high of ${high}, a low of ${low} and a ${rain} percent chance of rain`
  return {
    success: true,
    say: i
      ? `${day[0].toUpperCase()}${day.slice(1)} in ${forecast.place} looks ${skies}, with ${rest}, sir.`
      : `It's ${forecast.temperature} degrees and ${forecast.sky} in ${forecast.place}, with ${rest}, sir.`,
  }
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", '#39': "'", lt: '<', gt: '>', nbsp: ' ' }
const plain = (xml: string) => xml.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&(#39|\w+);/g, (all, name) => ENTITIES[name] ?? all)

export async function getNews(topic?: string): Promise<{ success?: boolean; say?: string; error?: string }> {
  const general = !topic || /^(?:the )?(?:news|latest|top|today|general|world|headlines)\b/i.test(topic)
  const feed = general ? 'https://news.google.com/rss?hl=en' : `https://news.google.com/rss/search?hl=en&q=${encodeURIComponent(`${topic} when:7d`)}`
  const xml = await (await get(feed)).text()
  const headlines = [...xml.matchAll(/<item>.*?<title>(.*?)<\/title>/gs)].slice(0, 3)
    .map(([, title]) => plain(title).replace(/\s+-\s+[^-]+$/, '').replace(/[.\s]+$/, ''))
  if (!headlines.length) return { error: `No news was found about ${topic}` }
  return { success: true, say: `Here's the latest${general ? '' : ` on ${topic}`}, sir. ${headlines.join('. ')}.` }
}

export async function lookUp(question: string) {
  const { query } = await (await get(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exlimit=3&gsrsearch=${encodeURIComponent(question)}`,
  )).json() as any
  const pages = Object.values<any>(query?.pages || {}).sort((a, b) => a.index - b.index)
  return pages.length ? pages.map((p) => ({ title: p.title, text: p.extract.slice(0, 600) })) : { error: 'Nothing was found' }
}
