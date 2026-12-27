import test from 'node:test'
import assert from 'node:assert/strict'
import { TypingTest } from '../src/core/engine.ts'
import { precision, Rhythm, speed } from '../src/core/metrics.ts'
import {
  generate,
  levels,
  makePassage,
  normalizeText,
  sources,
  type Config,
} from '../src/core/passages.ts'
import { defaults } from '../src/core/storage.ts'

const create = (text: string, options: Partial<Config> = {}) =>
  new TypingTest({ ...defaults, mode: 'Text', ...options }, text.split(' '))
const type = (engine: TypingTest, keys: string, start = 0, step = 100) => {
  for (const key of keys) {
    engine.type(key, start)
    start += step
  }
}

test('leading whitespace, backspace, empty or bulk input cannot start the clock', () => {
  const t = create('hello world', { mode: 'Time' })
  for (const key of ['', ' ', '\n', '\t', 'bulk']) assert.equal(t.type(key, 10), 'ignored')
  t.backspace(20)
  t.tick(999999)
  assert.equal(t.status, 'idle')
  assert.equal(t.stats.total, 0)
  t.type('h', 1234567)
  assert.equal(t.elapsed, 0)
  assert.equal(t.status, 'running')
})

test('timed test clamps to deadline even with missing callbacks and ignores late input', () => {
  const t = create('hello world', { mode: 'Time', seconds: 10 })
  type(t, 'hello wo', 100)
  t.tick(5099)
  t.tick(4900)
  assert.equal(t.elapsed, 4999)
  assert.equal(t.type('r', 10100), 'ignored')
  t.tick(999999)
  t.backspace(999999)
  assert.equal(t.status, 'completed')
  assert.equal(t.stats.ms, 10000)
  assert.equal(t.stats.total, 8)
  assert.equal(t.stats.correct, 8)
  assert.equal(t.stats.wpm, 10)
  assert.equal(t.stats.correctWords, 1)
  assert.equal(t.stats.incorrectWords, 0)
  assert.equal(t.progress, 1)
  assert.equal(t.samples.length, 10)
  assert.equal(t.samples.at(-1)?.ms, 10000)
})

test('counts a complete final word without a trailing space in timed mode', () => {
  const t = create('red fox', { mode: 'Time', seconds: 10 })
  type(t, 'red fox')
  t.tick(12000)
  assert.equal(t.stats.correctWords, 2)
  assert.equal(t.stats.correct, 7)
})

test('five-character standard, safe denominators and rounding', () => {
  assert.equal(speed(250, 60000), 50)
  assert.equal(speed(250, 30000), 100)
  assert.equal(speed(2, 0), null)
  assert.equal(speed(20, 1999), null)
  assert.equal(precision(0, 0, 0), 0)
  assert.equal(precision(5, 1, 0), 80)
  assert.equal(precision(11000, 1, 0), 99.9)
  const t = create('z')
  t.type('z', 0)
  assert.equal(t.stats.wpm, null)
  assert.equal(t.stats.consistency, null)
  assert.equal(t.status, 'completed')
})

test('corrected mistakes reduce accuracy while raw speed retains retries', () => {
  const t = create('hello')
  type(t, 'helx', 0, 1000)
  t.backspace(3500)
  t.type('l', 4000)
  t.type('o', 5000)
  assert.deepEqual(t.stats, {
    ms: 5000,
    wpm: 12,
    raw: 14,
    accuracy: 83.3,
    correct: 5,
    total: 6,
    errors: 1,
    corrected: 1,
    incorrect: 0,
    skipped: 0,
    correctWords: 1,
    incorrectWords: 0,
    consistency: 100,
  })
  assert.equal(t.misses.get('l'), 1)
  assert.equal(t.samples.at(-1)?.wpm, 12)
  assert.equal(t.samples.length, 5)
})

test('word boundaries are reversible and extra spaces have no score', () => {
  const t = create('hello there')
  type(t, 'he  ')
  assert.equal(t.index, 1)
  assert.equal(t.stats.total, 3)
  assert.equal(t.stats.skipped, 3)
  assert.equal(t.stats.incorrectWords, 1)
  assert.equal(t.stats.accuracy, 50)
  t.backspace(400)
  assert.equal(t.index, 0)
  assert.equal(t.stats.correct, 2)
  assert.equal(t.stats.skipped, 0)
  type(t, 'llo there', 500)
  assert.equal(t.stats.correctWords, 2)
  assert.equal(t.stats.incorrectWords, 0)
  assert.equal(t.stats.correct, 11)
  assert.equal(t.stats.total, 12)
})

test('strict typing blocks mismatched case, excess keys and omissions', () => {
  const t = create('Key! ok', { sensitive: true, strict: true })
  type(t, 'kK ey!x ok')
  assert.equal(t.status, 'completed')
  assert.equal(t.stats.correct, 7)
  assert.equal(t.stats.corrected, 3)
  assert.equal(t.stats.incorrect, 0)
  assert.equal(t.stats.accuracy, 70)
  assert.equal(t.stats.correctWords, 2)
})

test('case-insensitive validation and disabled correction', () => {
  const t = create('Me, too')
  type(t, 'me, TOO')
  assert.equal(t.stats.accuracy, 100)
  const locked = create('cat', { correction: false })
  locked.type('b', 0)
  assert.equal(locked.backspace(1), 'ignored')
  type(locked, 'at', 2)
  assert.equal(locked.stats.incorrectWords, 1)
  assert.equal(locked.stats.incorrect, 1)
})

test('continuous time mode retains the full test beyond 200 words', () => {
  const t = create('go up', { mode: 'Time', seconds: 300 })
  let n = 0
  for (let i = 0; i < 250; i++) {
    const input = `${t.words[i]} `
    type(t, input, n * 10, 10)
    n += input.length
  }
  t.tick(300000)
  assert.equal(t.stats.correctWords, 250)
  assert.equal(t.stats.correct, n)
  assert.equal(t.stats.wpm, speed(n, 300000))
  assert.ok(t.words.length > 250)
})

test('finite tests finish once on the final character, even if incorrect', () => {
  const t = create('one two', { mode: 'Words', count: 2 })
  type(t, 'one twx', 0, 500)
  assert.equal(t.progress, 1)
  assert.equal(t.stats.incorrectWords, 1)
  assert.equal(t.stats.accuracy, 85.7)
  const snapshot = t.stats
  type(t, 'xx  ', 5000)
  assert.deepEqual(t.stats, snapshot)
  assert.deepEqual(create('one two').stats.total, 0)
})

test('word generation honors options and text is normalized and bounded', () => {
  const words = generate(
    { ...defaults, level: 'Hard', numbers: true, punctuation: true, sensitive: true },
    15,
  )
  assert.match(words[0], /^[A-Z]/)
  assert.match(words[2], /\p{P}$/u)
  assert.match(words[3], /^\d+$/)
  assert.equal(makePassage({ ...defaults, mode: 'Words', count: 5000 }, '').length, 5000)
  for (const source of sources)
    for (const level of levels) {
      const p: Config = { ...defaults, mode: 'Text', level, source }
      assert.ok(makePassage(p, 'test').length)
    }
  assert.equal(normalizeText('  Cafe\u0301\n  test  '), 'Café test')
  const p: Config = { ...defaults, mode: 'Text', source: 'Custom' }
  assert.throws(() => makePassage(p, '  '))
  assert.throws(() => makePassage(p, 'z'.repeat(50001)))
  assert.equal(makePassage(p, 'z'.repeat(50000))[0].length, 50000)
})

test('rhythm counts idle seconds and ignores unavailable values', () => {
  const r = new Rhythm()
  assert.equal(r.value, null)
  r.add(3)
  assert.equal(r.value, null)
  r.add(3)
  assert.equal(r.value, 100)
  r.add(0)
  assert.equal(r.value, 29)
})

test('a tiny time buffer can extend and the final word cannot be filled with spaces', () => {
  const t = create('go', { mode: 'Time' })
  type(t, 'go ')
  assert.equal(t.status, 'running')
  assert.ok(t.words.length > 2)
  assert.equal(t.stats.correctWords, 1)
  const word = create('abc')
  type(word, 'a    ')
  assert.equal(word.status, 'running')
  assert.equal(word.stats.total, 1)
  const single = generate({ ...defaults, numbers: true, punctuation: true }, 1)
  assert.match(single[0], /^\d+\p{P}$/u)
})
