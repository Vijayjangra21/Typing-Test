import { type Result, parseHistory } from './history.ts'
import { type Config, levels, modes, sources } from './passages.ts'

export const choices = {
  theme: ['Light', 'Dark', 'System'],
  font: ['IBM Plex Mono', 'DM Sans', 'System mono', 'Serif'],
  accent: ['Vermilion', 'Jade', 'Indigo', 'Plum'],
  caret: ['Line', 'Block', 'Underline'],
  mode: modes,
  level: levels,
  source: sources,
} as const

export interface Preferences extends Config {
  theme: (typeof choices.theme)[number]
  font: (typeof choices.font)[number]
  accent: (typeof choices.accent)[number]
  caret: (typeof choices.caret)[number]
  size: number
  smooth: boolean
  reduced: boolean
  sound: boolean
  volume: number
  focus: boolean
  stats: boolean
  timer: boolean
}

export const defaults: Preferences = {
  mode: 'Time',
  level: 'Easy',
  source: 'Practice',
  seconds: 60,
  count: 25,
  numbers: false,
  punctuation: false,
  sensitive: false,
  strict: false,
  correction: true,
  theme: 'Light',
  accent: 'Vermilion',
  font: 'IBM Plex Mono',
  size: 28,
  caret: 'Line',
  smooth: true,
  reduced: false,
  sound: false,
  volume: 35,
  focus: false,
  stats: true,
  timer: true,
}

function preferences(raw: string) {
  const data = JSON.parse(raw)
  if (!data || typeof data !== 'object') throw new Error()
  const result = { ...defaults }
  for (const [key, values] of Object.entries(choices)) {
    if ((values as readonly string[]).includes(data[key])) Object.assign(result, { [key]: data[key] })
  }
  for (const [key, val] of Object.entries(defaults)) {
    if (typeof val === 'boolean' && typeof data[key] === 'boolean')
      Object.assign(result, { [key]: data[key] })
  }
  for (const [key, min, max] of [
    ['size', 18, 40],
    ['volume', 0, 100],
    ['seconds', 1, 3600],
    ['count', 1, 5000],
  ] as const) {
    const n = data[key]
    if (Number.isInteger(n) && n >= min && n <= max) result[key] = n
  }
  // Custom text lives in memory only.
  if (result.source === 'Custom') result.source = 'Practice'
  return result
}

export const keys = { settings: 'typing-test.settings.v2', history: 'typing-test.history.v2' }

export class Store {
  prefs = { ...defaults }
  history: Result[] = []
  private warnings = { history: '', settings: '' }
  get warning() {
    return this.warnings.history || this.warnings.settings
  }
  get temporaryHistory() {
    return !!this.warnings.history
  }
  constructor() {
    try {
      const json = localStorage.getItem(keys.settings)
      if (json) this.prefs = preferences(json)
    } catch {
      this.warnings.settings = 'Settings unavailable. Using defaults.'
    }
    try {
      const json = localStorage.getItem(keys.history)
      if (json) this.history = parseHistory(json)
    } catch {
      this.warnings.history = 'Could not load history. You can still practice and export new results.'
    }
  }
  save(which: keyof typeof keys) {
    try {
      localStorage.setItem(keys[which], JSON.stringify(which === 'history' ? this.history : this.prefs))
      this.warnings[which] = ''
    } catch {
      this.warnings[which] =
        'Browser storage unavailable or full. Changes are temporary. Export your history before leaving.'
    }
  }
}
