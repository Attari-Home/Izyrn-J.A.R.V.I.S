// Corrects the text selected in whatever app is in front, and puts it back in place
import { clipboard } from 'electron'
import { powershell } from './powershell'

const MAX_CHARACTERS = 3000
const COPY_WAIT_MS = 1000
const PASTE_WAIT_MS = 500

type Correct = (text: string) => Promise<string>
let correct: Correct = async (text) => text
/** ai-service supplies the AI, as it already depends on the tools */
export const setCorrector = (corrector: Correct) => { correct = corrector }

const FRONT_WINDOW = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Namespace Jarvis -Name Front -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);'
$window = [Jarvis.Front]::GetForegroundWindow()
`
// In a terminal Ctrl+C stops the running program instead of copying
const COPY = `${FRONT_WINDOW}
$id = [uint32]0; [void][Jarvis.Front]::GetWindowThreadProcessId($window, [ref]$id)
if ((Get-Process -Id $id).ProcessName -match '^(WindowsTerminal|cmd|powershell|pwsh|conhost|mintty|OpenConsole)$') { 'terminal'; exit }
[System.Windows.Forms.SendKeys]::SendWait('^c')
[string]$window`
const PASTE = `${FRONT_WINDOW}
if ([string]$window -ne $env:JARVIS_WINDOW) { 'moved'; exit }
[System.Windows.Forms.SendKeys]::SendWait('^v')
'pasted'`

// Links, email addresses and file paths must come back exactly as they were
const LINKS = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b[a-z]:\\\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|edu|gov|io|co|uk|app|dev)\b(?:\/\S*)?/gi

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean)

/** How many words differ between two texts. */
export function countChanges(before: string, after: string): number {
  const [a, b] = [wordsOf(before), wordsOf(after)]
  let row = b.map((_, i) => i + 1)
  a.forEach((word, i) => {
    let diagonal = i
    let left = i + 1
    row = row.map((above, j) => {
      const cost = Math.min(above + 1, left + 1, diagonal + (word === b[j] ? 0 : 1))
      diagonal = above
      left = cost
      return cost
    })
  })
  return b.length ? row[b.length - 1] : a.length
}

/** Corrects one line, or returns it untouched if the AI did more than correct it. */
async function correctLine(line: string): Promise<string> {
  const [, before, text, after] = line.match(/^(\s*(?:(?:[-*+•–>]|#+|\(?\d+[.)]|[a-z][.)])\s+)*)(.*?)(\s*)$/is)!
  if (!/\p{L}{2}/u.test(text)) return line
  let fixed = (await correct(text)).trim()
  if (!/^["“]/.test(text)) fixed = fixed.replace(/^["“](.*)["”]$/s, '$1')
  const links = text.match(LINKS) ?? []
  const linksKept = (fixed.match(LINKS) ?? []).length === links.length
  let next = 0
  if (linksKept) fixed = fixed.replace(LINKS, () => links[next++])
  const rewritten = !fixed || !linksKept || fixed.includes('\n')
    || fixed.length > text.length * 1.4 + 10 || fixed.length < text.length * 0.7 - 5
    || countChanges(text, fixed) > wordsOf(text).length * 0.6 + 2
  return rewritten ? line : before + fixed + after
}

export async function correctText(text: string): Promise<string> {
  // Line by line, so the layout stays exactly as it was
  const parts = text.split(/(\r?\n)/)
  for (let i = 0; i < parts.length; i += 2) parts[i] = await correctLine(parts[i])
  return parts.join('')
}

export async function fixTypos() {
  const saved = { text: clipboard.readText(), html: clipboard.readHTML(), rtf: clipboard.readRTF(), image: clipboard.readImage() }
  const restore = () => {
    clipboard.clear()
    if (saved.text || saved.html || saved.rtf || !saved.image.isEmpty()) clipboard.write(saved)
  }

  clipboard.clear()
  let window = ''
  let text = ''
  try {
    window = await powershell(COPY)
    for (let waited = 0; waited < COPY_WAIT_MS && !text; waited += 50) {
      text = clipboard.readText()
      if (!text) await wait(50)
    }
  } finally {
    restore()
  }
  if (window === 'terminal') return { success: true, say: "I can't fix text in a terminal, sir." }
  // Some editors copy the whole line when nothing is selected
  if (!text.trim() || /^[^\n]*\r?\n$/.test(text)) return { success: true, say: 'Select the text you want fixed first, sir, then ask me again.' }
  if (text.length > MAX_CHARACTERS) return { success: true, say: "That's too much at once, sir. Select a few paragraphs at a time." }

  const fixed = await correctText(text)
  const changes = countChanges(text, fixed)
  if (!changes) return { success: true, say: 'I found no mistakes, sir.' }

  clipboard.writeText(fixed)
  if (await powershell(PASTE, { JARVIS_WINDOW: window }) !== 'pasted') {
    return { success: true, say: "You've moved to another window, sir, so I copied the corrected text. Paste it wherever you like." }
  }
  // The app needs a moment to read the clipboard before the old contents go back
  await wait(PASTE_WAIT_MS)
  restore()
  return { success: true, say: `Fixed ${changes} ${changes === 1 ? 'word' : 'words'}, sir.` }
}
