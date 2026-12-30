// Lasting facts about the user, kept on this PC
import { load, save } from './storage'

const FILE = 'memory.json'
const MAX_FACTS = 40

let enabled = true
export const setMemoryEnabled = (on: boolean) => { enabled = on }

export const getFacts = (): string[] => enabled ? load<string[]>(FILE, []) : []

export function remember(fact: string) {
  if (!enabled) return { error: 'Memory is turned off in Settings' }
  const facts = getFacts().filter((f) => f.toLowerCase() !== fact.toLowerCase())
  save(FILE, [...facts, fact].slice(-MAX_FACTS))
  return { success: true }
}

export function forget(about: string) {
  const facts = load<string[]>(FILE, [])
  const words = about.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []
  const kept = /^(?:everything|all)\b/i.test(about) ? [] : facts.filter((f) => !words.length || !words.every((w) => f.toLowerCase().includes(w)))
  if (kept.length === facts.length) return { error: `Nothing remembered about ${about}` }
  save(FILE, kept)
  return { success: true }
}

/** The newest place the user said they live in */
export function homeTown(): string | undefined {
  for (const fact of getFacts().reverse()) {
    const place = fact.match(/\b(?:lives?|living|based|located|home(?: ?town| city)?(?: is)?)\s+(?:in\s+)?([\p{Lu}][\p{L}' -]*)/u)?.[1]
    if (place) return place.trim()
  }
}
