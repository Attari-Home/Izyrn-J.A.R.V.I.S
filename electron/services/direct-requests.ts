// Requests plain enough to act on without the AI: instant, and small models sometimes claim these are done when they aren't.
// Anything not matched here goes to the AI as usual.

import { parseNewRoutine } from './routines'

interface Call { name: string; args: Record<string, any> }

const MEDIA: [RegExp, string][] = [
  [/^(?:pause|resume|unpause)(?: (?:it|this|that|the (?:music|song|video|movie)|music))?$/i, 'play_pause'],
  [/^(?:next|skip)(?: (?:it|this|song|track|video|this (?:song|one)|the song))?$/i, 'next'],
  [/^(?:previous (?:song|track)|play the (?:last|previous) (?:song|track))$/i, 'previous'],
  [/^(?:mute|unmute)(?: (?:it|this|that|the (?:sound|volume|music|computer|pc)))?$/i, 'mute'],
  [/^(?:turn (?:it|the (?:volume|sound|music)|that) up|turn up the (?:volume|sound|music)|volume up|louder|make it louder)(?: a (?:bit|little))?$/i, 'volume_up'],
  [/^(?:turn (?:it|the (?:volume|sound|music)|that) down|turn down the (?:volume|sound|music)|volume down|quieter|make it quieter)(?: a (?:bit|little))?$/i, 'volume_down'],
]

const WINDOW: [RegExp, string][] = [
  [/^(?:show yourself|come back|come here|open yourself|open (?:the|your) (?:main )?window|maximi[sz]e(?: yourself)?)$/i, 'show'],
  [/^(?:hide(?: yourself)?|go away|minimi[sz]e(?: yourself)?|(?:go|run) (?:to|in) the background|close your window)$/i, 'hide'],
  [/^(?:quit|exit|close yourself|turn yourself off|shut yourself down|shut down jarvis|quit jarvis|close jarvis)$/i, 'quit'],
]
const BRIEFING = /^(?:(?:good )?morning(?: jarvis| sir)?|brief me|(?:give me |what's |read me )?(?:my|the|a) (?:morning |daily )?briefing)$/i
// "Check my email" is about the inbox, so "check" also needs a word like "spelling"
const TYPOS = /^(?!check\b(?!.*\b(?:typo|typing|spelling|grammar|punctuation|mistake|error)))(?:fix|correct|check|clean up|sort out)(?: (?:all|up))?(?: (?:my|the|this|these|any|of|all))* (?:typos?|typing|spellings?|grammar|punctuation|text|sentence|paragraph|message|email|writing|(?:spelling |typing |grammar )?(?:mistakes?|errors?))(?: (?:and|in|for|of|this|my|the|that|please|spelling|grammar|punctuation|typos|text|message|email|mistakes|errors|sentence|paragraph))*$|^(?:proof ?read|spell ?check)(?: (?:this|my|the|that|it|text|message|email))*$/i
const SCREEN = /\b(?:read|look at|see|check|explain|what(?:'s| is| does| do)|help)\b.*\b(?:my|the|this) screen\b(?!shot)|\bwhat (?:does|is) (?:this|that) (?:error|message|warning|pop ?up|window)\b|^explain (?:this|that) (?:error|message|warning|page|text)|^what does (?:this|that|it) say$/i
// Not folders, files or parts of a program, which need more thought
const PROGRAM = /^(open|launch|close|quit)(?: up)? (?!.*\b(?:and|then|folder|file|files|tab|window|page|downloads|documents|desktop|pictures|videos|music|for|to|in|on|with|my|a|an|new|it|that|this|me)\b)([\p{L}\p{N}][\p{L}\p{N} .+-]{1,30})$/iu

const WEATHER = /\b(?:weather|forecast|umbrella|(?:will|is|going to|gonna)\b.*\b(?:rain|snow)(?:ing)?|how (?:hot|cold|warm) is it|(?:hot|cold|warm|sunny) (?:outside|today|tomorrow))\b/i
const DAY = /\b(tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i
const SEARCHING = /\b(?:search|open|show|google|website|video|write|type)\b/i

const WHEN = /\s*\b(?:(?:on |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|right now|now|today|tonight|tomorrow|currently|at the moment|please)\b/gi

function facts(text: string): Call[] | null {
  const calls = text.split(/,?\s+and\s+(?=(?:my name|i live|i'm called)\b)/i).map((part) => {
    const name = part.match(/^(?:my name is|my name's|i'm called|call me) ([\p{L}'-]+(?: [\p{Lu}][\p{L}'-]+)?)$/iu)
    if (name) return `The user's name is ${name[1]}`
    const home = part.match(/^i live in (.+)$/i)
    return home ? `The user lives in ${home[1].replace(/^./, (c) => c.toUpperCase())}` : null
  })
  return calls.every(Boolean) ? calls.map((fact) => ({ name: 'remember', args: { fact } })) : null
}

export function directCalls(message: string): Call[] {
  const text = message.replace(/[.!?]+$/, '').trim()

  const routine = parseNewRoutine(text)
  if (routine) return [{ name: 'add_routine', args: routine }]
  const oldRoutine = text.match(/^(?:delete|remove|forget) (?:the |my )?(.+?) routine$/i)
  if (oldRoutine) return [{ name: 'delete_routine', args: { name: oldRoutine[1] } }]
  const window = WINDOW.find(([pattern]) => pattern.test(text))
  if (window) return [{ name: 'jarvis_window', args: { action: window[1] } }]
  if (BRIEFING.test(text)) return [{ name: 'briefing', args: {} }]
  if (/^(?:what(?:'s| is) (?:playing|this song|this music|that song)|what song is (?:this|that|playing)|who (?:sings|is singing) this)(?: now| right now)?$/i.test(text)) return [{ name: 'now_playing', args: {} }]
  if (TYPOS.test(text)) return [{ name: 'fix_typos', args: {} }]
  if (SCREEN.test(text)) return [{ name: 'read_screen', args: {} }]

  const media = MEDIA.find(([pattern]) => pattern.test(text))
  if (media) return [{ name: 'media_control', args: { action: media[1] } }]
  const volume = text.match(/^(?:set |turn |put )?(?:the )?volume (?:up |down )?(?:to |at )(\d{1,3})(?: ?%| percent)?$/i)
  if (volume) return [{ name: 'set_volume', args: { percent: Number(volume[1]) } }]

  const timer = text.match(/^(?:set|start) (?:a |an )?(?:timer|alarm) for (\d+|an?|one) (second|minute|hour)s?$/i)
  if (timer) return [{ name: 'set_timer', args: { amount: Number(timer[1]) || 1, unit: `${timer[2].toLowerCase()}s` } }]
  if (/^(?:cancel|stop|delete|clear|remove) (?:my |the |all |all my |all the )?(?:timers?|alarms?|reminders?)$/i.test(text)) return [{ name: 'running_timers', args: { action: 'cancel' } }]
  if (/\b(?:how (?:long|much time)|time (?:is )?left)\b.*\b(?:timers?|alarm)\b|\b(?:timer|alarm)\b.*\bleft\b/i.test(text)) return [{ name: 'running_timers', args: { action: 'time_left' } }]

  const toRemember = text.match(/^(?:please )?remember (?:that )?(\S+ \S+ .+)$/i)?.[1] || text.match(/^(\S+ \S+.*?),?(?: and| so)? (?:please )?remember (?:that|this|it)$/i)?.[1]
  if (toRemember) return facts(toRemember) || [{ name: 'remember', args: { fact: `The user said "${toRemember}"` } }]
  const remembered = facts(text)
  if (remembered) return remembered

  const [, verb, program] = text.match(PROGRAM) || []
  if (program) {
    const name = program.replace(/^the /i, '').replace(/ (?:app|please)$/i, '')
    if (/close|quit/i.test(verb)) return [{ name: 'close_app', args: { name } }]
    return [/\.[a-z]{2,}$/i.test(name) ? { name: 'open_website', args: { url: name } } : { name: 'open_app', args: { name } }]
  }

  if (text.split(' ').length > 14 || SEARCHING.test(text)) return []

  if (WEATHER.test(text) && !/\b(?:week|weekend)\b/i.test(text)) {
    const place = text.replace(WHEN, '').match(/\b(?:in|for|at) (?:the )?([\p{Lu}][\p{L}' -]*)$/u)?.[1]
    return [{ name: 'weather', args: { ...(place && { place }), day: text.match(DAY)?.[1].toLowerCase() || 'today' } }]
  }
  if (/\b(?:news|headlines)\b/i.test(text) && !/\b(?:good|bad|great|my|have|got|i) (?:some )?news\b/i.test(text)) {
    const topic = text.replace(WHEN, '').match(/\b(?:news|headlines|latest)\b.*?\b(?:about|on|in|from) (?:the )?(?!news\b)(.+)$/i)?.[1]
    return [{ name: 'news', args: topic ? { topic } : {} }]
  }
  return []
}
