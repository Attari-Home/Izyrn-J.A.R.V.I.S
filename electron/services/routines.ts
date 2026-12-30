import { load, save } from './storage'

const FILE = 'routines.json'
export interface Routine { name: string; actions: string }

const EXAMPLES: Routine[] = [
  { name: 'gaming mode', actions: 'open Steam, open Discord, set the volume to 60' },
  { name: 'work mode', actions: 'open Chrome, open gmail, set the volume to 30' },
]
const ACTION_START = '(?:open|close|play|search|turn|set|mute|pause|start|launch|lock|tell|give|type|write|remind|put)'

export const getRoutines = () => load<Routine[]>(FILE, EXAMPLES)
export const saveRoutines = (routines: Routine[]) =>
  save(FILE, routines.map((r) => ({ name: r.name.trim(), actions: r.actions.trim() })).filter((r) => r.name && r.actions))

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim()

export function addRoutine(routine: Routine) {
  saveRoutines([...getRoutines().filter((r) => plain(r.name) !== plain(routine.name)), routine])
}

export function deleteRoutine(name: string): boolean {
  const all = getRoutines()
  const kept = all.filter((r) => plain(r.name) !== plain(name))
  if (kept.length < all.length) saveRoutines(kept)
  return kept.length < all.length
}

/** "When I say movie time, close Chrome and set the volume to 80" */
export function parseNewRoutine(message: string): Routine | null {
  const match = message.match(new RegExp(`^(?:when(?:ever)?|if) i say ["']?(.+?)["']?[,:]? (?:then |you should |please |i want you to )*(${ACTION_START}\\b.+)$`, 'i'))
  return match && { name: plain(match[1]), actions: match[2].replace(/[.!?]+$/, '') }
}

/** The steps of the routine the user asked for, if they asked for one. */
export function routineSteps(message: string): string[] | null {
  const said = plain(message).replace(/^(?:start|activate|run|begin|turn on|switch to|its|it is|time for) (?:the |my )?/, '').replace(/ routine$/, '')
  const routine = getRoutines().find((r) => [said, plain(message)].includes(plain(r.name)))
  if (!routine) return null
  return routine.actions
    .split(new RegExp(`(?:,?\\s+and(?:\\s+then)?|,?\\s+then|,|\\.)\\s+(?=${ACTION_START}\\b)`, 'i'))
    // "open Steam and Discord" is two jobs
    .flatMap((step) => {
      const apps = step.match(/^open (.+)$/i)?.[1].split(/\s*,\s*(?:and )?|\s+and\s+/)
      return apps && apps.length > 1 ? apps.map((name) => `open ${name}`) : [step]
    })
}
