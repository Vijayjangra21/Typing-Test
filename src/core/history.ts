import { type Metrics, precision, speed } from './metrics.ts'
import { type Config, levels, modes, sources } from './passages.ts'

export interface Result extends Metrics {
  id: string
  date: number
  mode: Config['mode']
  level: Config['level']
  source: Config['source']
  size: number
}

export function resultOf(config: Config, stats: Metrics): Result {
  // crypto.randomUUID requires HTTPS. A random identifier also works on
  // a local HTTP preview accessed from a phone on the same network.
  const id =
    crypto.randomUUID?.() ??
    'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
      (crypto.getRandomValues(new Uint8Array(1))[0] % 16).toString(16),
    )
  return {
    ...stats,
    date: Date.now(),
    id,
    mode: config.mode,
    level: config.level,
    source: config.source,
    size: config.mode === 'Time' ? config.seconds : config.mode === 'Words' ? config.count : 0,
  }
}

const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 1e8

// Accept only our numeric summaries and known identifiers, never HTML, URLs or passage text.
export function parseHistory(json: string): Result[] {
  const rows = JSON.parse(json)
  const invalid = new Error('Invalid history. Use a Typing Test v2 history JSON file.')
  if (!Array.isArray(rows)) throw invalid
  const unique = new Map<string, Result>()
  for (const row of rows) {
    if (!row || typeof row !== 'object') throw invalid
    const {
      id,
      date,
      mode,
      level,
      source,
      size,
      ms,
      correct,
      incorrect,
      corrected,
      skipped,
      total,
      errors,
      correctWords,
      incorrectWords,
      consistency,
      wpm,
      raw,
      accuracy,
    } = row
    if (
      typeof id !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
      !Number.isSafeInteger(date) ||
      date < 0 ||
      date > Date.now() + 60000 ||
      !modes.includes(mode) ||
      !levels.includes(level) ||
      !sources.includes(source) ||
      ![
        size,
        correct,
        incorrect,
        corrected,
        skipped,
        total,
        errors,
        correctWords,
        incorrectWords,
      ].every(validCount) ||
      !Number.isFinite(ms) ||
      ms < 0 ||
      ms > 31536000000 ||
      (mode === 'Time' && (size < 1 || size > 3600 || ms !== size * 1000)) ||
      (mode === 'Words' && (size < 1 || size > 5000 || correctWords + incorrectWords !== size)) ||
      (mode === 'Text' && size !== 0) ||
      !total ||
      correct + errors > total ||
      errors !== incorrect + corrected ||
      correctWords + incorrectWords > total ||
      (consistency !== null && (!validCount(consistency) || consistency > 100 || ms < 2000)) ||
      wpm !== speed(correct, ms) ||
      raw !== speed(total, ms) ||
      accuracy !== precision(total, errors, skipped)
    )
      throw invalid
    unique.set(id, {
      id,
      date,
      mode,
      level,
      source,
      size,
      ms,
      correct,
      incorrect,
      corrected,
      skipped,
      total,
      errors,
      correctWords,
      incorrectWords,
      consistency,
      wpm,
      raw,
      accuracy,
    })
  }
  return [...unique.values()].sort((a, b) => b.date - a.date)
}

export function mergeHistory(current: Result[], incoming: Result[]) {
  const byId = new Map(incoming.map((r) => [r.id, r]))
  for (const r of current) byId.set(r.id, r)
  if (byId.size > 20000) throw new Error('Too many tests to merge.')
  return [...byId.values()].sort((a, b) => b.date - a.date)
}

export function localDay(timestamp: number) {
  const d = new Date(timestamp)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
}

export function daysOfPractice(history: Result[]) {
  const days = new Map<number, Result[]>()
  for (const row of history) {
    const d = localDay(row.date)
    if (!days.has(d)) days.set(d, [])
    days.get(d)?.push(row)
  }
  let last = -Infinity,
    count = 0,
    longest = 0
  for (const day of [...days.keys()].sort((a, b) => a - b)) {
    count = day === last + 1 ? count + 1 : 1
    longest = Math.max(longest, count)
    last = day
  }
  const today = localDay(Date.now())
  return { days, today: days.get(today) ?? [], streak: last >= today - 1 ? count : 0, longest }
}

export function average(rows: Result[], field: 'accuracy' | 'wpm') {
  const values = rows.flatMap((r) => r[field] ?? [])
  return values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : null
}

export function best(history: Result[]) {
  return history.reduce<number | null>(
    (max, r) => (r.wpm !== null && (max === null || r.wpm > max) ? r.wpm : max),
    null,
  )
}

export function milestones(history: Result[]) {
  const byMode = new Map<string, number>()
  let gain = 0,
    record = false
  const records = new Map<string, number>()
  const eligible = history.filter((r) => r.wpm !== null && r.total >= 10)
  for (const { mode, wpm } of [...eligible].reverse()) {
    const previous = byMode.get(mode)
    const high = records.get(mode)
    if (previous !== undefined) gain = Math.max(gain, Number(wpm) - previous)
    if (high !== undefined && Number(wpm) > high) record = true
    byMode.set(mode, Number(wpm))
    records.set(mode, Math.max(high ?? 0, Number(wpm)))
  }
  const max = best(eligible) ?? 0
  const streak = daysOfPractice(history).longest
  return [
    { name: 'First steps', goal: 'Finish your first test', earned: history.length > 0 },
    ...[30, 50, 70, 90, 120].map((n, i) => ({
      name: ['Picking up speed', 'Quick hands', 'Fast fingers', 'Full throttle', 'Lightning'][i],
      goal: `Reach ${n} WPM`,
      earned: max >= n,
    })),
    { name: 'Sharp eye', goal: 'Reach 95% accuracy', earned: eligible.some((r) => r.accuracy >= 95) },
    { name: 'Flawless', goal: 'Reach 100% accuracy', earned: eligible.some((r) => r.accuracy === 100) },
    {
      name: 'Steady rhythm',
      goal: 'Reach 85% consistency over 10 seconds',
      earned: eligible.some((r) => r.ms >= 10000 && (r.consistency ?? 0) >= 85),
    },
    { name: 'Personal best', goal: 'Beat your record in one mode', earned: record },
    { name: 'Level up', goal: 'Improve by 10 WPM over your last test in a mode', earned: gain >= 10 },
    { name: 'On a roll', goal: 'Practice 3 days in a row', earned: streak >= 3 },
    { name: 'Daily ritual', goal: 'Practice 7 days in a row', earned: streak >= 7 },
    { name: 'Dedicated', goal: 'Complete 10 tests', earned: history.length >= 10 },
    { name: 'Century', goal: 'Complete 100 tests', earned: history.length >= 100 },
  ]
}
