import { TypingTest, type Edit } from './core/engine.ts'
import { type Result, mergeHistory, milestones, parseHistory, resultOf } from './core/history.ts'
import { type Mode, type Level, type Source, makePassage, normalizeText } from './core/passages.ts'
import { keys, Store } from './core/storage.ts'
import { action, display, download, get, hydrateIcons, toast } from './ui/elements.ts'
import {
  apply,
  controls,
  customForm,
  difficulty,
  lengths,
  options,
  settings,
  sourceList,
} from './ui/preferences.ts'
import { achievements, liveStats, progress, results } from './ui/reports.ts'
import { clickSound, connectInput, Paper } from './ui/typing.ts'

type View = 'practice' | 'progress' | 'achievements' | 'results'
const store = new Store()
const p = store.prefs
const paper = new Paper()
const dialog = get<HTMLDialogElement>('dialog')
const panel = get('#panel')
const practice = get('#practice')
const report = get('#report')
const hint = get('#hint span')
const track = get('#track')
const bar = get('#track div')
const time = get('#time')
const accuracy = get('#accuracy')
const wpm = get('#wpm')
let test: TypingTest
let view: View = 'practice'
let custom = ''
let timer: number | undefined
let result: Result | undefined
let page = 0
let rejected = false

function show(next: View) {
  view = next
  document.body.dataset.view = view
  for (const button of document.querySelectorAll<HTMLElement>('nav button')) {
    if (button.dataset.action === (view === 'results' ? 'practice' : view))
      button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  report.hidden = view === 'practice'
  practice.hidden = !report.hidden
  if (view === 'practice') {
    report.replaceChildren()
  } else {
    if (view === 'progress') report.innerHTML = progress(store.history, page, store.temporaryHistory)
    if (view === 'achievements') report.innerHTML = achievements(store.history)
    const title = get('#report h1')
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }
  window.scrollTo(0, 0)
}

function showDialog(title: string, html: string, kind = '') {
  dialog.dataset.kind = kind
  get('#dialog-title').textContent = title
  panel.innerHTML = html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector<HTMLElement>('input[type="number"],textarea,[aria-pressed=true]')?.focus()
}

// The native close event fires asynchronously. Restore focus before the next
// keystroke so Space cannot activate the button that opened the dialog.
function dismissDialog() {
  dialog.close()
  if (view === 'practice' && !matchMedia('(pointer:coarse)').matches) paper.focus()
}

function save() {
  store.save('settings')
  apply(p)
  paper.layout()
  if (store.warning) toast(store.warning)
}

function start(repeat = false, focus = false) {
  clearInterval(timer)
  timer = undefined
  const previous = test?.words
  const words = repeat && previous ? previous : makePassage(p, custom, previous?.join(' '))
  test = new TypingTest(p, words)
  rejected = false
  result = undefined
  document.body.classList.remove('running')
  toast('')
  controls(p)
  show('practice')
  paper.reset(test)
  updateStats()
  updateHint()
  if (focus) paper.focus()
}

function configure() {
  dialog.close()
  save()
  start()
  if (!matchMedia('(pointer:coarse)').matches) paper.focus()
}

function updateStats() {
  const timed = p.mode === 'Time'
  const seconds = timed ? Math.ceil(p.seconds - test.elapsed / 1000) : Math.floor(test.elapsed / 1000)
  const stats = test.stats
  const set = (node: HTMLElement, value: string) => {
    if (value !== node.textContent) node.textContent = value
  }
  set(time, `${seconds}s`)
  set(wpm, String(stats.wpm ?? 0))
  set(accuracy, stats.total ? `${stats.accuracy}%` : '—%')
  bar.style.transform = `scaleX(${test.progress})`
  track.setAttribute('aria-valuenow', String(Math.floor(test.progress * 100)))
  if (dialog.open && dialog.dataset.kind === 'live') {
    const html = liveStats(stats, test.progress)
    if (panel.innerHTML !== html) panel.innerHTML = html
  }
}

function updateHint() {
  const lost =
    test.status === 'running' && (document.activeElement !== paper.input || !document.hasFocus())
  hint.textContent = lost
    ? 'Tap here to continue · Time is still running'
    : rejected
      ? 'Try that key again'
      : test.status === 'idle'
        ? 'Start typing to begin'
        : 'Esc to restart'
}

function complete() {
  if (result) return
  clearInterval(timer)
  timer = undefined
  dialog.close()
  paper.input.blur()
  document.body.classList.remove('running')
  result = resultOf(test.config, test.stats)
  const before = milestones(store.history)
  store.history.unshift(result)
  store.save('history')
  const earned = milestones(store.history).filter((award, i) => award.earned && !before[i].earned)
  report.innerHTML = results(result, test.samples, test.misses, store.history)
  show('results')
  if (store.warning) toast(store.warning)
  else if (earned.length)
    toast(`Unlocked ${earned[0].name}${earned.length > 1 ? ` and ${earned.length - 1} more` : ''}`)
}

function tick() {
  test.tick(performance.now())
  if (test.status === 'completed') complete()
  else updateStats()
}

function edited(edit: Edit) {
  if (test.status === 'completed') return complete()
  if (edit === 'ignored') return
  if (timer === undefined) {
    document.body.classList.add('running')
    timer = window.setInterval(tick, 80)
  }
  rejected = edit === 'rejected'
  if (p.sound && edit !== 'backspace') clickSound(p.volume, rejected || edit === 'incorrect')
  paper.update(rejected)
  updateStats()
  updateHint()
}

function enter(text: string) {
  if (view !== 'practice' || dialog.open) return
  for (const char of text) {
    edited(test.type(char, performance.now()))
    if (result) break
  }
}

async function share(row: Result, native: boolean) {
  const summary = `Typing Test · ${row.mode} · ${row.level}\n${display(row.wpm)} WPM · ${row.accuracy}% accuracy · ${display(row.consistency, '%')} consistency · ${Math.round(row.ms / 100) / 10}s\nhttps://vijayjangra21.github.io/Typing-Test/`
  try {
    if (native && navigator.share) {
      await navigator.share({ title: 'Typing Test', text: summary })
      return
    }
    await navigator.clipboard.writeText(summary)
    toast(native ? 'Share text copied' : 'Results copied')
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    showDialog('Copy your result', '<textarea aria-label="Result" rows="4" readonly></textarea>')
    const field = get<HTMLTextAreaElement>('#panel textarea')
    field.value = summary
    field.select()
  }
}

async function importFile(file: File) {
  try {
    if (file.size > 10_000_000) throw new Error('File too large')
    const records = parseHistory(await file.text())
    const merged = mergeHistory(store.history, records)
    const added = merged.length - store.history.length
    store.history = merged
    store.save('history')
    page = 0
    if (view === 'progress') show(view)
    dialog.close()
    toast(store.warning || `Imported ${added} new tests`)
  } catch {
    const message = document.querySelector('#import-error')
    if (message)
      message.textContent =
        'Cannot import this file. Use a v2 history export up to 10 MB. Merged history may include up to 20,000 tests.'
  }
}

function handle(name: string, value: string) {
  switch (name) {
    case 'practice':
      if (test.status === 'completed') start()
      else show('practice')
      paper.focus()
      break
    case 'progress':
    case 'achievements':
      if (test.status === 'running') {
        showDialog(
          'Leave this test?',
          `<p>This will discard your unfinished test.</p><div class="actions">${action('close', 'Keep typing')}${action(`leave-${name}`, 'Leave test', undefined, 'danger')}</div>`,
        )
        break
      }
      page = 0
      show(name)
      break
    case 'leave-progress':
    case 'leave-achievements':
      dialog.close()
      start()
      handle(name.slice(6), '')
      break
    case 'mode':
      p.mode = value as Mode
      configure()
      break
    case 'length':
      if (p.mode === 'Time') p.seconds = Number(value)
      else p.count = Number(value)
      configure()
      break
    case 'lengths':
      showDialog(p.mode === 'Time' ? 'Duration' : 'Word count', lengths(p))
      break
    case 'level':
      showDialog('Difficulty', difficulty(p))
      break
    case 'difficulty':
      p.level = value as Level
      configure()
      break
    case 'sources':
      showDialog('Text source', sourceList(p))
      break
    case 'source':
      if (value === 'Custom') {
        showDialog('Custom text', customForm())
        get<HTMLTextAreaElement>('#custom').value = custom
      } else {
        p.source = value as Source
        configure()
      }
      break
    case 'options':
      showDialog('Test options', options(p))
      break
    case 'settings':
      showDialog('Settings', settings(p), 'settings')
      break
    case 'fullscreen': {
      dismissDialog()
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      void change.catch(() => toast('Fullscreen is unavailable in this browser.'))
      break
    }
    case 'close':
      dismissDialog()
      break
    case 'live':
      showDialog('Live statistics', liveStats(test.stats, test.progress), 'live')
      break
    case 'theme':
      p.theme = document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark'
      save()
      break
    case 'sound':
      p.sound = !p.sound
      save()
      if (p.sound) clickSound(p.volume)
      break
    case 'focus':
      p.focus = !p.focus
      save()
      paper.focus()
      break
    case 'new':
      if (p.mode === 'Text' && p.source === 'Custom') handle('sources', '')
      else start(false, true)
      break
    case 'repeat':
      start(true, true)
      break
    case 'restart':
      start(false, true)
      break
    case 'copy':
    case 'share':
      if (result) void share(result, name === 'share')
      break
    case 'csv':
      if (result)
        download(
          'typing-result.csv',
          `${Object.keys(result).join(',')}\r\n${Object.values(result).join(',')}\r\n`,
        )
      break
    case 'json':
      if (result)
        download('typing-result.json', JSON.stringify({ ...result, samples: test.samples }, null, 2))
      break
    case 'prev':
    case 'next':
      page += name === 'prev' ? -1 : 1
      show('progress')
      break
    case 'export':
      download('typing-history.json', JSON.stringify(store.history))
      break
    case 'import':
      showDialog(
        'Import history',
        '<p>Merge a Typing Test history JSON file. Duplicate tests are skipped.</p><input aria-label="History file" id="file" type="file" accept=".json,application/json"><p role="alert" id="import-error"></p>',
      )
      break
    case 'reset':
      showDialog(
        'Reset history?',
        `<p>Permanently delete all tests, records and achievements from this browser? Settings will be kept.</p><div class="actions">${action('close', 'Cancel')}${action('confirm', 'Delete history', undefined, 'danger')}</div>`,
      )
      break
    case 'confirm':
      store.history = []
      store.save('history')
      dialog.close()
      page = 0
      show('progress')
      toast(store.warning || 'History cleared')
      break
  }
}

hydrateIcons()
apply(p)
start()
if (store.warning) toast(store.warning)
connectInput(paper.input, enter, () => edited(test.backspace(performance.now())))
paper.input.addEventListener('focus', updateHint)
paper.input.addEventListener('blur', updateHint)
get('#hint').addEventListener('click', () => paper.focus())
window.addEventListener('blur', () => setTimeout(updateHint, 0))
window.addEventListener('focus', () => {
  tick()
  updateHint()
})
document.addEventListener('visibilitychange', tick)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply(p))
window.addEventListener('storage', (e) => {
  if (e.key !== keys.history) return
  try {
    store.history = parseHistory(e.newValue ?? '[]')
    if (view === 'progress' || view === 'achievements') {
      page = 0
      show(view)
    }
  } catch {
    toast('History from another tab was unreadable.')
  }
})
document.addEventListener('pointerdown', () => document.body.classList.remove('keyboard'))
document.addEventListener('keydown', (e) => {
  document.body.classList.toggle('keyboard', e.key === 'Tab')
  if (dialog.open || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'Escape' && (view === 'practice' || view === 'results')) {
    e.preventDefault()
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (!e.repeat) start(false, true)
  } else if (view === 'practice' && e.target !== paper.input && e.key.length === 1 && e.key !== ' ') {
    paper.focus()
    // Default text insertion follows the newly focused input in browsers.
  }
})
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>('button[data-action]')
  if (button?.dataset.action) handle(button.dataset.action, button.dataset.value ?? '')
})
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
    dismissDialog()
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismissDialog()
})
panel.addEventListener('submit', (e) => {
  e.preventDefault()
  if ((e.target as HTMLFormElement).id === 'custom-form') {
    const field = get<HTMLTextAreaElement>('#custom')
    const text = normalizeText(field.value)
    if (!text || text.length > 50000) {
      field.setCustomValidity('Enter 1 to 50,000 visible characters.')
      field.reportValidity()
      return
    }
    custom = text
    p.source = 'Custom'
    p.mode = 'Text'
    configure()
  } else handle('length', get<HTMLInputElement>('#quantity').value)
})
panel.addEventListener('input', (e) => {
  const field = e.target as HTMLInputElement
  field.setCustomValidity('')
  if (field.type === 'range') {
    if (field.previousElementSibling) field.previousElementSibling.textContent = field.value
    if (field.name === 'size') p.size = Number(field.value)
    else p.volume = Number(field.value)
    apply(p)
  }
})
panel.addEventListener('change', (e) => {
  const field = e.target as HTMLInputElement
  if (field.files?.[0]) return void importFile(field.files[0])
  if (!Object.hasOwn(p, field.name)) return
  if (field.type !== 'range')
    Object.assign(p, { [field.name]: field.type === 'checkbox' ? field.checked : field.value })
  save()
  if (
    ['mode', 'level', 'numbers', 'punctuation', 'strict', 'sensitive', 'correction'].includes(
      field.name,
    )
  )
    start()
  if (p.sound && ['sound', 'volume'].includes(field.name)) clickSound(p.volume)
})
