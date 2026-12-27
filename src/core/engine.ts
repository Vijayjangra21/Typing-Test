import { type Metrics, precision, Rhythm, type Sample, speed } from './metrics.ts'
import { type Config, generate } from './passages.ts'

type Status = 'idle' | 'running' | 'completed'
export type Edit = 'correct' | 'incorrect' | 'rejected' | 'backspace' | 'ignored'

export function matches(typed: string, expected: string | undefined, sensitive: boolean) {
  return typed === expected || (!sensitive && typed.toLowerCase() === expected?.toLowerCase())
}

export class TypingTest {
  readonly config: Config
  readonly words: string[]
  readonly samples: Sample[] = []
  readonly misses = new Map<string, number>()
  readonly entries: string[][] = [[]]
  private readonly rhythm = new Rhythm()
  private readonly limit: number
  private readonly length: number
  private readonly previousWordErrors: number[] = []
  private start = 0
  private nextSample = 1000
  private previousTotal = 0
  private total = 0
  private errors = 0
  private incorrect = 0
  private correct = 0
  private skipped = 0
  private correctWords = 0
  private incorrectWords = 0
  private wordErrors = 0
  private position = 0
  status: Status = 'idle'
  elapsed = 0
  target: string[]

  constructor(config: Config, words: string[]) {
    if (!words.length || words.some((word) => !word)) throw new Error('Missing practice text')
    this.config = { ...config }
    this.words = [...words]
    if (config.mode === 'Time' && words.length < 2) {
      this.words.push(...generate(config, 100, words[0]))
    }
    this.limit = config.mode === 'Time' ? config.seconds * 1000 : Infinity
    this.length = Array.from(words.join(' ')).length
    this.target = Array.from(words[0])
  }

  get index() {
    return this.entries.length - 1
  }
  get current() {
    return this.entries[this.index]
  }
  get progress() {
    if (this.config.mode === 'Time') return this.elapsed / this.limit
    return (this.position + Math.min(this.current.length, this.target.length)) / this.length
  }

  private sample(ms: number): Sample {
    return {
      ms,
      wpm: speed(this.correct, ms),
      raw: speed(this.total, ms),
      accuracy: precision(this.total, this.errors, this.skipped),
      errors: this.errors,
    }
  }

  get stats(): Metrics {
    const full = this.current.length >= this.target.length
    return {
      ...this.sample(this.elapsed),
      total: this.total,
      correct: this.correct,
      incorrect: this.incorrect,
      skipped: this.skipped,
      corrected: this.errors - this.incorrect,
      correctWords: this.correctWords + Number(full && !this.wordErrors),
      incorrectWords: this.incorrectWords + Number(full && !!this.wordErrors),
      consistency: this.rhythm.value,
    }
  }

  // Called before every edit as well as by the display clock. Background tabs
  // may miss UI frames, but they cannot extend the test or accept late keys.
  tick(now: number) {
    if (this.status !== 'running') return
    this.elapsed = Math.min(this.limit, Math.max(this.elapsed, now - this.start))
    while (this.nextSample <= this.elapsed) {
      this.samples.push(this.sample(this.nextSample))
      this.rhythm.add(this.total - this.previousTotal)
      this.previousTotal = this.total
      this.nextSample += 1000
    }
    if (this.elapsed === this.limit) this.finish()
  }

  private finish() {
    this.status = 'completed'
    const last = this.samples.at(-1)
    if (last?.ms === this.elapsed) this.samples.pop()
    this.samples.push(this.sample(this.elapsed))
  }

  type(key: string, now: number): Edit {
    this.tick(now)
    if (this.status === 'completed' || Array.from(key).length !== 1 || /[\p{Cc}]/u.test(key))
      return 'ignored'
    if (key === ' ' && (!this.current.length || this.index === this.words.length - 1)) return 'ignored'
    if (this.status === 'idle') {
      this.status = 'running'
      this.start = now
    }
    const expected = this.target[this.current.length] ?? ' '
    const advance = key === ' ' && this.index + 1 < this.words.length
    const valid = (advance && !this.config.strict) || matches(key, expected, this.config.sensitive)
    this.total++
    if (!valid) {
      this.errors++
      this.misses.set(expected, (this.misses.get(expected) ?? 0) + 1)
      if (this.config.strict) return 'rejected'
      this.incorrect++
      this.wordErrors++
    } else this.correct++

    if (advance) {
      const omitted = Math.max(0, this.target.length - this.current.length)
      this.skipped += omitted
      if (this.wordErrors || omitted) this.incorrectWords++
      else this.correctWords++
      this.previousWordErrors.push(this.wordErrors)
      this.position += this.target.length + 1
      this.wordErrors = 0
      this.entries.push([])
      this.target = Array.from(this.words[this.index])
      if (this.config.mode === 'Time' && this.words.length - this.index < 40) {
        this.words.push(...generate(this.config, 100, this.words.at(-1)))
      }
      return omitted ? 'incorrect' : 'correct'
    }

    this.current.push(key)
    if (this.index === this.words.length - 1 && this.current.length === this.target.length)
      this.finish()
    return valid ? 'correct' : 'incorrect'
  }

  backspace(now: number): Edit {
    this.tick(now)
    if (!this.config.correction || this.status !== 'running') return 'ignored'
    if (!this.current.length) {
      if (!this.index) return 'ignored'
      this.entries.pop()
      this.target = Array.from(this.words[this.index])
      this.position -= this.target.length + 1
      this.wordErrors = this.previousWordErrors.pop() ?? 0
      const omitted = Math.max(0, this.target.length - this.current.length)
      this.skipped -= omitted
      if (this.wordErrors || omitted) this.incorrectWords--
      else this.correctWords--
      this.correct--
    } else {
      const char = this.current.pop() as string
      if (matches(char, this.target[this.current.length], this.config.sensitive)) this.correct--
      else {
        this.incorrect--
        this.wordErrors--
      }
    }
    return 'backspace'
  }
}
