// Arithmetic done in code, because small AI models get it wrong

export interface Sum { a: number; b: number; op: '+' | '-' | '*' | '/' | '%'; answer: number }

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const WORD = [...SMALL, ...TENS, 'hundred'].join('|')
const OP_WORDS: Record<Sum['op'], string> = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '%': 'percent of' }

/** "twenty four times seven" becomes "24 times 7" */
export function digits(text: string): string {
  return text
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(new RegExp(`\\b(?:${WORD})(?:(?:[ -]|\\s+and\\s+)(?:${WORD}))*\\b`, 'gi'), (phrase) => {
      let total = 0
      for (const word of phrase.toLowerCase().split(/[ -]+/)) {
        if (word === 'hundred') total = (total || 1) * 100
        else if (word !== 'and') total += SMALL.includes(word) ? SMALL.indexOf(word) : (TENS.indexOf(word) + 2) * 10
      }
      return String(total)
    })
}

/** Every two-number sum in the text. */
export function findSums(text: string): Sum[] {
  const plain = digits(text)
    .replace(/\s*(?:multiplied by|times|[x×])\s*(?=\d)/gi, ' * ')
    .replace(/\s*(?:divided by|÷)\s*/gi, ' / ')
    .replace(/\s*\bplus\b\s*/gi, ' + ')
    .replace(/\s*(?:\bminus\b|take away|subtract|[−–])\s*/gi, ' - ')
    .replace(/\s*(?:percent|per cent|%) of\s*/gi, ' % ')
  return [...plain.matchAll(/(?<![\d.*/+-] ?)(\d+(?:\.\d+)?) ?([*/+%-]) ?(\d+(?:\.\d+)?)(?! ?[*/+%-] ?\d|[\d/-])/g)].flatMap(([, x, op, y]) => {
    const [a, b] = [Number(x), Number(y)]
    if (op === '/' && !b) return []
    const answer = { '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': (a * b) / 100 }[op as Sum['op']]
    return [{ a, b, op: op as Sum['op'], answer }]
  })
}

export const saySum = ({ a, b, op }: Sum) => `${a} ${OP_WORDS[op]} ${b}`

/** The number the user gave as their answer, if they gave one. */
export function givenAnswer(message: string): { value: number; remainder?: number } | null {
  const match = digits(message).replace(/[.!?]+$/, '').match(
    /^(?:(?:um|uh|so|ok|okay|well|is|is it|is the answer|i think|i got|i get|it's|it is|that's|the answer is|my answer is|answer is|equals|maybe|,)\s*,?\s*)*(-?\d+(?:\.\d+)?)(?: (?:remainder|r) (\d+))?(?: (?:right|correct|sir|jarvis))?$/i)
  return match && { value: Number(match[1]), remainder: match[2] ? Number(match[2]) : undefined }
}

export function isRight(sum: Sum, given: { value: number; remainder?: number }): boolean {
  if (sum.op === '/' && given.remainder !== undefined) return given.value === Math.floor(sum.a / sum.b) && given.remainder === sum.a % sum.b
  return Math.abs(given.value - sum.answer) < 0.006
}

/** Up to three hints, each giving a little more away but never the answer. */
export function hintsFor(sum: Sum): string[] {
  // In a sum like 12 - 11, a step on the way can happen to equal the answer
  const safe = methodFor(sum).filter((hint) => {
    const numbers = (hint.match(/\d+(?:\.\d+)?/g) || []).map(Number)
    return !numbers.includes(sum.answer) || sum.answer === sum.a || sum.answer === sum.b
  })
  return safe.length ? safe : ['Use a number line. Start at the first number and count along in small steps.']
}

function methodFor(sum: Sum): string[] {
  const { a, b, op, answer } = sum
  const whole = Number.isInteger(a) && Number.isInteger(b)
  if (op === '%') {
    return a === 10
      ? ['Percent means out of a hundred. Ten percent is one tenth of the number.', `So share ${b} into ten equal parts. How big is one part?`]
      : ['Start with ten percent. You get that by dividing the number by ten.', `Ten percent of ${b} is ${b / 10}. How many lots of ten percent make ${a} percent?`]
  }
  if (!whole) return ['Work it out as if the decimal points weren\'t there, then put the point back.', 'Estimate first by rounding both numbers. Your answer should be close to that.']
  if (op === '*') {
    const [big, small] = [Math.max(a, b), Math.min(a, b)]
    if (small <= 1) return [small ? 'Think about one lot of a number. How much is that?' : 'Think about no lots of a number. How much is that?']
    if (big <= 12) {
      return small > 5
        ? [`Start with five times ${big}, which is easier, then count on.`, `Five times ${big} is ${5 * big}. Now add ${small - 5} more ${small === 6 ? 'lot' : 'lots'} of ${big}.`]
        : [`Count up in ${big}s, ${small} times. Use your fingers to keep track.`, `The first ones are ${big}${small > 2 ? ` and ${2 * big}` : ''}. Keep going.`]
    }
    const ones = big % 10
    const rest = big - ones
    return ones
      ? [`Split ${big} into ${rest} and ${ones}. Multiply each part by ${small}, then add them.`, `Start with ${rest} times ${small}. What do you get?`, `${rest} times ${small} is ${rest * small}. Now work out ${ones} times ${small} and add it on.`]
      : [`Take the zero off ${big} for now, multiply, then put it back.`, `So first work out ${big / 10} times ${small}.`]
  }
  if (op === '/') {
    const half = Math.max(1, Math.floor(answer / 2))
    return [
      `How many ${b}s fit into ${a}? Think of the ${b} times table.`,
      ...(half > 1 && half < answer ? [`${half} times ${b} is ${half * b}. How many more ${b}s to get to ${a}?`] : []),
      ...(Number.isInteger(answer) ? [] : ["It doesn't go exactly, so there will be something left over."]),
    ]
  }
  const ones = b % 10
  const rest = b - ones
  if (!ones || !rest) return [op === '+' ? `Start at ${a} and count on ${b}.` : `Start at ${a} and count back ${b}.`, 'Look at the ones first, then the tens.']
  const [verb, half] = op === '+' ? ['add', a + rest] : ['take away', a - rest]
  return [`Split ${b} into ${rest} and ${ones}. Deal with the ${rest} first, then the ${ones}.`, `First ${verb} ${rest} ${op === '+' ? 'to' : 'from'} ${a}. What do you get?`, `That gives ${half}. Now ${verb} ${ones}.`]
}
