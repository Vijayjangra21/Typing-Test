import { matches, type TypingTest } from '../core/engine.ts'
import { get } from './elements.ts'

const span = (text: string, className = '') => {
  const node = document.createElement('span')
  node.textContent = text
  node.className = className
  return node
}

// Only words near the cursor are mounted. Within that window just the active
// word needs character nodes, and an ordinary edit changes only the affected key.
export class Paper {
  private lines = get('#lines')
  private paper = get('#paper')
  private desk = get('#desk')
  private caret = get('#caret')
  private prompt = get('#prompt')
  input = get<HTMLTextAreaElement>('#input')
  private from = 0
  private until = 0
  private index = -1
  private chunk = 0
  private active!: HTMLElement
  private previous = 0
  private frame = 0
  private viewportFrame = 0
  private safeTop = 0
  private safeBottom = 0
  private test!: TypingTest

  constructor() {
    const reflow = () => {
      this.paper.classList.add('reset')
      this.layout()
    }
    new ResizeObserver(reflow).observe(this.paper)
    document.fonts.addEventListener('loadingdone', reflow)
    const viewport = window.visualViewport
    const resize = () => {
      if (this.viewportFrame) return
      this.viewportFrame = requestAnimationFrame(() => {
        this.viewportFrame = 0
        // Some keyboards resize only the visual viewport. Keep pinch zoom
        // independent of the layout and let CSS size ordinary windows.
        const overlay = viewport && viewport.scale === 1 && viewport.height < innerHeight - 1
        const style = document.documentElement.style
        style.setProperty('--visible-height', overlay ? `${viewport.height}px` : '')
        style.setProperty('--visible-top', overlay ? `${viewport.offsetTop}px` : '')
        const body = getComputedStyle(document.body)
        this.safeTop = Number.parseFloat(body.paddingTop)
        this.safeBottom = Number.parseFloat(body.paddingBottom)
        reflow()
      })
    }
    if (viewport) {
      viewport.addEventListener('resize', resize)
      viewport.addEventListener('scroll', () => {
        if (viewport.scale === 1 && viewport.height < innerHeight - 1) resize()
      })
    } else window.addEventListener('resize', resize)
    document.addEventListener('fullscreenchange', resize)
    resize()
    this.input.addEventListener('focus', () => this.schedule())
    this.paper.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this.focus()
    })
  }

  focus() {
    this.input.focus({ preventScroll: true })
    this.input.setSelectionRange(this.input.value.length, this.input.value.length)
    this.schedule()
  }

  private schedule() {
    if (!this.frame) this.frame = requestAnimationFrame(() => this.layout())
  }

  private reveal(center: number, lineHeight: number) {
    const viewport = window.visualViewport
    const top = (viewport?.offsetTop ?? 0) + this.safeTop + 6
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - this.safeBottom - 6
    const rect = this.paper.getBoundingClientRect()
    // Show the entire exercise if possible. In a shallow or zoomed window
    // prioritize the active line and leave manual scrolling alone otherwise.
    const fits = rect.height <= bottom - top
    const above = (fits ? rect.top : rect.top + center - lineHeight / 2) - top
    const below = (fits ? rect.bottom : rect.top + center + lineHeight / 2) - bottom
    if (above >= -1 && below <= 1) return
    const desk = this.desk.getBoundingClientRect()
    const showStats = rect.bottom - desk.top <= bottom - top
    window.scrollBy(0, showStats ? desk.top - top : above < -1 ? above : below)
  }

  reset(test: TypingTest) {
    this.test = test
    this.index = -1
    this.from = this.until = 0
    this.input.value = ' '
    this.lines.style.transform = ''
    this.update()
  }

  private word(i: number) {
    const target = this.test.words[i]
    const entered = this.test.entries[i]
    const node = span('', 'word')
    if (!entered || i === this.test.index) {
      node.textContent = target.slice(0, 256)
    } else {
      const sensitive = this.test.config.sensitive
      if (matches(entered.join(''), target, sensitive)) {
        node.classList.add('right')
        node.textContent = target.slice(-256)
      } else {
        const chars = Array.from(target)
        const start = Math.max(0, Math.max(chars.length, entered.length) - 256)
        for (let j = start; j < Math.max(chars.length, entered.length); j++) {
          const ok = entered[j] && matches(entered[j], chars[j], sensitive)
          node.append(span(chars[j] ?? entered[j], ok ? 'right' : 'wrong'))
        }
      }
    }
    return node
  }

  private mount() {
    this.from = Math.max(0, this.test.index - 20)
    this.until = Math.min(this.test.words.length, this.test.index + 90)
    const fragment = document.createDocumentFragment()
    for (let i = this.from; i < this.until; i++) fragment.append(this.word(i))
    this.lines.replaceChildren(fragment)
  }

  update(rejected = false) {
    const { index, current, target, config } = this.test
    const chunk = Math.max(0, Math.floor(current.length / 128) * 128 - 64)
    const move = this.index !== index
    const remount =
      index < this.from ||
      (index >= this.until - 25 && this.until < this.test.words.length) ||
      !this.until
    if (move) {
      if (remount) {
        this.mount()
      } else if (this.index >= 0) {
        this.active.replaceWith(this.word(this.index))
      }
      this.active = this.lines.children[index - this.from] as HTMLElement
      this.index = index
      this.prompt.textContent = this.test.words.slice(index, index + 6).join(' ')
    }
    if (remount || chunk !== this.chunk) {
      // A new window has a different origin. Never animate through the discarded lines.
      this.paper.classList.add('reset')
    }
    if (move || chunk !== this.chunk) {
      this.chunk = chunk
      this.active.className = 'word active'
      this.active.replaceChildren(
        ...target.slice(chunk, chunk + 256).map((c) => span(c)),
        span('\u200b'),
      )
      this.previous = chunk
    }
    const nodes = this.active.children
    const start = Math.min(this.previous, current.length)
    const end = Math.max(this.previous, current.length)
    for (let i = start; i <= end; i++) {
      const j = i - chunk
      if (!nodes[j]) break
      if (i < current.length) {
        if (i >= target.length) {
          nodes[j].textContent = current[i]
          if (!nodes[j + 1]) this.active.append(span('\u200b'))
        }
        nodes[j].className = matches(current[i], target[i], config.sensitive) ? 'right' : 'wrong'
      } else if (i === current.length) {
        if (i >= target.length) {
          nodes[j].textContent = '\u200b'
          while (nodes.length > j + 1) nodes[nodes.length - 1].remove()
        }
        nodes[j].className = rejected ? 'current wrong' : 'current'
      } else nodes[j].className = ''
    }
    this.previous = current.length
    this.schedule()
  }

  layout() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    if (!this.test || !this.paper.clientHeight) return
    const current = this.active.children[this.test.current.length - this.chunk] as HTMLElement
    const lineHeight = Number.parseFloat(getComputedStyle(this.lines).lineHeight)
    const top = this.active.offsetTop + current.offsetTop
    const center = top + current.offsetHeight / 2
    const row = Math.floor(center / lineHeight)
    const rows = Math.max(1, Math.round(this.paper.clientHeight / lineHeight))
    const offset = Math.max(0, row - (rows > 2 ? 1 : 0)) * lineHeight
    const x = this.active.offsetLeft + current.offsetLeft
    const cell = current.offsetWidth || lineHeight / 3
    if (document.activeElement === this.input) this.reveal(center - offset, lineHeight)
    this.lines.style.transform = `translateY(${-offset}px)`
    this.caret.style.transform = `translate(${x}px, ${center - offset}px) translateY(-50%)`
    this.caret.style.setProperty('--cell', `${cell}px`)
    this.input.style.top = `${center - offset}px`
    this.input.style.left = `${x}px`
    if (this.paper.classList.contains('reset')) {
      requestAnimationFrame(() => this.paper.classList.remove('reset'))
    }
  }
}

export function connectInput(
  input: HTMLTextAreaElement,
  enter: (text: string) => void,
  back: () => void,
) {
  const reset = () => {
    input.value = ' '
  }
  let composing = false
  for (const name of ['cut', 'drop', 'dragover'])
    input.addEventListener(name, (e) => e.preventDefault())
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || composing) return
    if (e.key === 'Backspace' || e.key === 'Enter') {
      e.preventDefault()
      if (e.key === 'Backspace') back()
      else if (!e.repeat) enter(' ')
    }
  })
  input.addEventListener('compositionstart', () => {
    composing = true
  })
  input.addEventListener('compositionend', (e) => {
    composing = false
    if (e.data) enter(e.data.normalize('NFC'))
    reset()
  })
  input.addEventListener('beforeinput', (e) => {
    if (e.isComposing || composing) return
    if (/paste|drop|replacement|history/i.test(e.inputType)) e.preventDefault()
  })
  input.addEventListener('input', (event) => {
    const e = event as InputEvent
    if (e.isComposing || composing) return
    if (e.inputType === 'deleteContentBackward') back()
    else if (e.inputType === 'insertLineBreak') enter(' ')
    else if (e.inputType === 'insertText' && e.data && Array.from(e.data).length === 1) enter(e.data)
    reset()
  })
}

let context: AudioContext | undefined
export function clickSound(volume: number, error = false) {
  if (!volume || !window.AudioContext) return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
    const t = context.currentTime
    const osc = context.createOscillator()
    const gain = context.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(error ? 180 : 740, t)
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.035)
    gain.gain.setValueAtTime(volume * 0.0018, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
    osc.connect(gain).connect(context.destination)
    osc.start(t)
    osc.stop(t + 0.05)
  } catch {
    /* A disabled audio device should never block typing. */
  }
}
