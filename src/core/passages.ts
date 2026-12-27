export const modes = ['Time', 'Words', 'Text'] as const
export const levels = ['Easy', 'Medium', 'Hard'] as const
export const sources = ['Practice', 'Quotes', 'Code', 'Custom'] as const
export type Mode = (typeof modes)[number]
export type Level = (typeof levels)[number]
export type Source = (typeof sources)[number]
export interface Config {
  mode: Mode
  level: Level
  source: Source
  seconds: number
  count: number
  numbers: boolean
  punctuation: boolean
  sensitive: boolean
  strict: boolean
  correction: boolean
}

const lists = {
  Easy: 'after air along apple around away back beach begin bird black blue book both bright bring brown build call came carry change clean clear close cold come cool could day deep down draw dream each earth easy end even ever eye face fall far fast feel field find fire first fish five floor fly follow food foot form four free fresh game give glass go good great green grow hand hard have hear help here high hill hold home hope house how idea into keep kind know land last late leaf learn left life light like line little live long look love low made make many mind moon more most move much music name near need never new next night north now ocean often once only open other over page paper part path people place plant play point quick quiet rain read right rise river road room run same sea see seem show side sky slow small smile snow soft song soon sound space stand star start still stone sun take tell than that then there these they thing think this time today tree turn two under up use walk water way well what when where white wide will wind wish with word work world would write year your young',
  Medium:
    'across almost answer autumn balance before behind beside between beyond blossom branch breeze bridge candle careful center chance chapter circle city climb coast color corner country create crystal daily dance decide design distant early enough evening example explore family feather forest forget forward friend garden gentle golden ground happen harbor hidden horizon island journey kitchen language later listen little matter meadow memory moment morning mountain nature nearby notice ocean office orange outside pattern picture planet pocket practice present question quick reason remember rhythm season shadow silver simple slowly smooth spring square station story strong summer surface system together travel valley village voice window winter wonder yellow',
  Hard: 'abbreviation accelerate accommodate acknowledgement algorithm architecture asynchronous atmosphere autobiography available bureaucracy catastrophe characteristic circumstance coincidence communication competition concentration conscientious consequence consistent constellation construction contemporary convention coordination creativity curiosity demonstration development dictionary difference discipline discovery distribution efficiency environment equilibrium extraordinary flexibility foundation frequently imagination implementation independence infrastructure innovation inspiration intelligence international interpretation laboratory mathematical mechanism necessary neighborhood observation opportunity organization parallel particular performance perspective phenomenon philosophy possibility preparation probability pronunciation psychology recommendation relationship representation responsibility revolution scientific simultaneous sophistication strategy technology temperature transformation transparency understanding vocabulary wilderness',
}
const pools = {
  Easy: lists.Easy.split(' '),
  Medium: lists.Medium.split(' '),
  Hard: lists.Hard.split(' '),
}
const passages = {
  Practice: {
    Easy: [
      'We left town just as the sun came up. On the far side of the hill, a thin line of light ran across the lake. A small boat moved from one bank to the other.',
      'The book on my desk has a map inside. I trace the road with my hand and try to guess how long it would take to walk home.',
    ],
    Medium: [
      'By early evening, the market was almost empty. The last few merchants weighed their remaining fruit while a small crowd gathered to watch a musician play an old wooden flute.',
      'Every morning the station clock runs a little slow. People hurry to the platform anyway, holding warm cups of coffee and checking their pockets for tickets.',
    ],
    Hard: [
      'A cartographer must reconcile two contradictory ambitions. The landscape needs to be recognizable in miniature, yet every additional detail competes with the clarity of the original composition.',
      'Beneath the observatory, a labyrinth of interconnected passageways shelters instruments from fluctuations in temperature. Even the slightest vibration can compromise a measurement.',
    ],
  },
  Quotes: {
    Easy: [
      'All that we see or seem is but a dream within a dream.',
      'To be, or not to be, that is the question.',
    ],
    Medium: [
      'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
      'There is nothing either good or bad, but thinking makes it so.',
    ],
    Hard: [
      'There is a pleasure in the pathless woods, there is a rapture on the lonely shore, there is society, where none intrudes, by the deep sea, and music in its roar.',
      'The reasonable man adapts himself to the world: the unreasonable one persists in trying to adapt the world to himself. Therefore all progress depends on the unreasonable man.',
    ],
  },
  Code: {
    Easy: ['const name = "Vijay"; console.log("Hello, " + name);', 'for i in range(10): print(i * 2)'],
    Medium: [
      'const values = [3, 5, 8, 13]; const total = values.reduce((sum, value) => sum + value, 0);',
      'SELECT city, COUNT(*) AS visits FROM journeys GROUP BY city ORDER BY visits DESC;',
    ],
    Hard: [
      'async function load<T>(url: string): Promise<T> { const response = await fetch(url); if (!response.ok) throw new Error(response.statusText); return response.json(); }',
      'const groupByYear = (events: Event[]) => Object.groupBy(events, ({ date }) => new Date(date).getFullYear());',
    ],
  },
}

function pick<T>(values: T[]): T {
  return values[Math.floor(Math.random() * values.length)]
}

export function normalizeText(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ')
}

// Keeps a rolling buffer for time mode. Replays retain the generated prefix.
export function generate(config: Config, count: number, previous = '') {
  const words: string[] = []
  for (let i = 0; i < count; i++) {
    const pool = pools[config.level]
    let word = pick(pool)
    if (word === (words.at(-1) ?? previous)) word = pool[(pool.indexOf(word) + 1) % pool.length]
    if (config.numbers && i % 7 === Math.min(3, count - 1))
      word = String(Math.floor(Math.random() * 990) + 10)
    if (config.sensitive && i % 5 === 0) word = word[0].toUpperCase() + word.slice(1)
    if (config.punctuation && i % 4 === Math.min(2, count - 1))
      word += pick([',', '.', '?', '!', ';', ':'])
    words.push(word)
  }
  return words
}

export function makePassage(config: Config, custom: string, previous?: string) {
  if (config.mode !== 'Text') return generate(config, config.mode === 'Words' ? config.count : 100)
  if (config.source === 'Custom') {
    const text = normalizeText(custom)
    if (!text || text.length > 50000) throw new RangeError('Enter 1 to 50,000 characters.')
    return text.split(' ')
  }
  const choices = passages[config.source][config.level]
  return pick(choices.filter((text) => text !== previous)).split(' ')
}
