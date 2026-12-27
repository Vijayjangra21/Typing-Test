export interface Sample {
  ms: number
  wpm: number | null
  raw: number | null
  accuracy: number
  errors: number
}

export interface Metrics extends Sample {
  correct: number
  incorrect: number
  corrected: number
  skipped: number
  total: number
  correctWords: number
  incorrectWords: number
  consistency: number | null
}

export function speed(characters: number, ms: number) {
  return ms < 2000 ? null : Math.round((characters * 12000) / ms)
}

export function precision(total: number, errors: number, skipped: number) {
  if (!total) return 0
  // Never round a miss up to a perfect score.
  return Math.floor((1000 * (total - errors)) / (total + skipped)) / 10
}

// Online variance of the number of attempts in each complete second.
export class Rhythm {
  private count = 0
  private mean = 0
  private squares = 0
  add(attempts: number) {
    this.count++
    const delta = attempts - this.mean
    this.mean += delta / this.count
    this.squares += delta * (attempts - this.mean)
  }
  get value() {
    if (this.count < 2 || this.mean === 0) return null
    const variation = Math.sqrt(this.squares / this.count) / this.mean
    return Math.round(100 * Math.max(0, 1 - variation))
  }
}
