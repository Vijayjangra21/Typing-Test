import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  average,
  best,
  daysOfPractice,
  mergeHistory,
  milestones,
  parseHistory,
  resultOf,
} from '../src/core/history.ts'
import { defaults, Store } from '../src/core/storage.ts'
import { TypingTest } from '../src/core/engine.ts'

function entry(ago: number, words: number) {
  const t = new TypingTest({ ...defaults, seconds: 10 }, Array(50).fill('word'))
  for (const key of 'word '.repeat(words)) t.type(key, 0)
  t.tick(10000)
  const date = new Date()
  date.setDate(date.getDate() - ago)
  return { ...resultOf(t.config, t.stats), date: date.getTime() }
}

test('local dates, streaks, averages and best records', () => {
  const rows = [entry(0, 5), entry(0, 10), entry(1, 8), entry(2, 3), entry(5, 2)]
  const days = daysOfPractice(rows)
  assert.equal(days.streak, 3)
  assert.equal(days.today.length, 2)
  assert.equal(best(rows), 60)
  assert.equal(average(days.today, 'wpm'), 45)
  assert.equal(average([], 'accuracy'), null)
  assert.equal(daysOfPractice(rows.slice(3)).streak, 0)
})

test('achievements persist across export/import and exclude tiny samples', () => {
  const rows = [entry(0, 10), entry(1, 3), entry(2, 2)]
  const awards = milestones(rows)
    .filter((a) => a.earned)
    .map((a) => a.name)
  for (const name of [
    'First steps',
    'Picking up speed',
    'Flawless',
    'Personal best',
    'Level up',
    'On a roll',
  ])
    assert.ok(awards.includes(name))
  const restored = parseHistory(JSON.stringify(rows))
  assert.deepEqual(milestones(restored), milestones(rows))
  assert.deepEqual(mergeHistory(rows, restored), rows)
  assert.equal(milestones([entry(0, 1)]).filter((a) => a.earned).length, 1)
})

test('reject malformed or inconsistent history and strip unknown fields', () => {
  const row = entry(0, 5)
  for (const invalid of [
    '{',
    '{}',
    '[false]',
    ...[
      { mode: '<script>' },
      { wpm: 888 },
      { accuracy: 0 },
      { total: -1 },
      { date: 1e20 },
      { id: 'bad' },
      { ms: '10000' },
    ].map((bad) => JSON.stringify([{ ...row, ...bad }])),
  ])
    assert.throws(() => parseHistory(invalid))
  assert.deepEqual(parseHistory(JSON.stringify([{ ...row, html: '<svg>' }])), [row])
})

test('storage failure allows memory-only practice', () => {
  const store = new Store()
  assert.deepEqual(store.prefs, defaults)
  store.history.push(entry(0, 4))
  store.save('history')
  assert.match(store.warning, /storage unavailable/)
  assert.equal(store.history.length, 1)
})
