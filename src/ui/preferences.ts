import { levels, modes, sources, type Mode, type Source } from '../core/passages.ts'
import { choices, type Preferences } from '../core/storage.ts'
import { get, icon, type Icon, action } from './elements.ts'

const system = matchMedia('(prefers-color-scheme: dark)')
const modeIcons: Record<Mode, Icon> = { Time: 'Clock3', Words: 'Type', Text: 'FileText' }
const sourceIcons: Record<Source, Icon> = {
  Practice: 'BookOpen',
  Quotes: 'Quote',
  Code: 'CodeXml',
  Custom: 'Pencil',
}

function tool(id: string, symbol: Icon, label: string) {
  const button = get(id)
  button.innerHTML = icon(symbol)
  button.setAttribute('aria-label', label)
  button.dataset.tip = label
}

export function apply(p: Preferences) {
  const root = document.documentElement
  const dark = p.theme === 'Dark' || (p.theme === 'System' && system.matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.accent = p.accent
  root.dataset.caret = p.caret
  root.classList.toggle('reduced', p.reduced)
  root.classList.toggle('instant', !p.smooth)
  root.style.setProperty('--type-size', `${p.size / 16}rem`)
  root.style.setProperty(
    '--type-font',
    {
      'IBM Plex Mono': 'Plex, monospace',
      'DM Sans': 'DM, sans-serif',
      Serif: 'Georgia, serif',
      'System mono': 'monospace',
    }[p.font],
  )
  get<HTMLMetaElement>('meta[name="theme-color"]').content = dark ? '#161725' : '#fcf8f2'
  document.body.classList.toggle('focused', p.focus)
  get('#live').hidden = !p.stats
  get('#timer').hidden = !p.timer
  get('#track').style.visibility = !p.timer && p.mode === 'Time' ? 'hidden' : ''
  tool('#sound', p.sound ? 'Volume2' : 'VolumeX', p.sound ? 'Mute typing sound' : 'Enable typing sound')
  tool('#theme', dark ? 'Sun' : 'Moon', dark ? 'Switch to light theme' : 'Switch to dark theme')
  tool('#focus', p.focus ? 'Minimize' : 'Maximize', p.focus ? 'Exit focus mode' : 'Focus mode')
}

function choice(name: string, value: string | number, selected: boolean, label: string) {
  return `<button type="button" data-action="${name}" data-value="${value}" aria-pressed="${selected}">${label}</button>`
}
export function controls(p: Preferences) {
  const timed = p.mode === 'Time'
  const text = p.mode === 'Text'
  get('#modes').innerHTML = modes
    .map((m) => choice('mode', m, m === p.mode, icon(modeIcons[m]) + m))
    .join('')
  const selected = timed ? p.seconds : p.count
  const presets = timed ? [15, 30, 60, 120] : [10, 25, 50, 100]
  const suffix = timed ? 's' : ''
  if (!presets.includes(selected)) {
    presets.splice(3, 1, selected)
    presets.sort((a, b) => a - b)
  }
  get('#presets').innerHTML = text
    ? `<button data-action="sources" aria-haspopup="dialog">${icon(sourceIcons[p.source])}${p.source}${icon('ChevronDown')}</button>`
    : presets.map((n) => choice('length', n, selected === n, n + suffix)).join('') +
      `<button data-action="lengths" aria-haspopup="dialog"><span class="sr">More ${timed ? 'durations' : 'word counts'}</span><span class="short-length">${selected}${suffix}</span>${icon('ChevronDown')}</button>`
  get('#level').hidden = text && p.source === 'Custom'
  get('#level').innerHTML = `${icon('ChartNoAxesColumnIncreasing')}${p.level}${icon('ChevronDown')}`
  get('#level').setAttribute('aria-label', `Difficulty, ${p.level}`)
  const toggled = p.sensitive || p.strict || !p.correction || (!text && (p.numbers || p.punctuation))
  get('#options').classList.toggle('changed', toggled)
  get('#timer').setAttribute('aria-label', timed ? 'Time remaining' : 'Time elapsed')
}

export function lengths(p: Preferences) {
  const timed = p.mode === 'Time'
  const selected = timed ? p.seconds : p.count
  return `<div class="choices">${(timed ? [10, 15, 30, 60, 120, 180, 300] : [10, 25, 50, 100]).map((n) => choice('length', n, n === selected, n + (timed ? 's' : ''))).join('')}</div>
  <form id="length-form"><label for="quantity">Custom ${timed ? 'duration in seconds' : 'word count'}</label>
  <div class="actions"><input type="number" id="quantity" min="1" max="${timed ? 3600 : 5000}" required value="${selected}"><button class="btn primary">Apply</button></div></form>`
}

export function sourceList(p: Preferences) {
  return `<div class="choices stack">${sources.map((source) => choice('source', source, p.source === source, icon(sourceIcons[source]) + { Practice: 'Practice paragraphs', Quotes: 'Public-domain quotes', Code: 'Programming & technical text', Custom: 'Your own text' }[source])).join('')}</div>`
}
export function customForm() {
  return `<form id="custom-form"><label for="custom">Practice text</label>
  <textarea id="custom" rows="6" required maxlength="50000" placeholder="Type or paste a passage here" spellcheck="false"></textarea>
  <p>Up to 50,000 characters. Line breaks and repeated spaces become single spaces. Your text stays in this tab.</p>
  <button class="btn primary">Use this text</button></form>`
}
export function difficulty(p: Preferences) {
  return `<div class="choices stack">${levels.map((level) => choice('difficulty', level, p.level === level, icon('ChartNoAxesColumnIncreasing') + level)).join('')}</div>`
}

function toggle(p: Preferences, key: keyof Preferences, label: string, help = '') {
  return `<label class="setting"><span>${label}${help ? `<small>${help}</small>` : ''}</span><input type="checkbox" role="switch" name="${key}" ${p[key] ? 'checked' : ''}></label>`
}
function select(p: Preferences, key: keyof typeof choices, label: string) {
  return `<label class="setting">${label}<select name="${key}">${choices[key].map((value) => `<option ${p[key] === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label>`
}
function range(p: Preferences, key: 'size' | 'volume', label: string) {
  return `<label class="setting">${label}<span class="range"><output>${p[key]}</output><input type="range" name="${key}" ${key === 'size' ? 'min="18" max="40"' : 'min="0" max="100"'} value="${p[key]}"></span></label>`
}

export function options(p: Preferences) {
  const generated = p.mode !== 'Text'
  return (
    (generated
      ? toggle(p, 'numbers', 'Numbers') + toggle(p, 'punctuation', 'Punctuation')
      : '<p>Text mode keeps the original numbers and punctuation.</p>') +
    toggle(
      p,
      'sensitive',
      'Case-sensitive',
      generated ? 'Include capitals and require exact case.' : 'Require exact case.',
    ) +
    toggle(
      p,
      'strict',
      'Strict typing',
      'Only correct keys advance the caret. Mistakes still affect accuracy.',
    ) +
    toggle(p, 'correction', 'Error correction', 'Allow Backspace, including across words.') +
    '<p>Changing a test option starts a fresh exercise.</p>' +
    action('close', 'Done', 'Check', 'primary')
  )
}

export function settings(p: Preferences) {
  return `<div class="settings-grid"><div><h3>Appearance</h3>${select(p, 'theme', 'Theme')}${select(p, 'accent', 'Accent color')}
    ${select(p, 'font', 'Typing font')}${range(p, 'size', 'Font size')}${select(p, 'caret', 'Caret style')}
    ${toggle(p, 'smooth', 'Smooth caret')}${toggle(p, 'reduced', 'Reduce motion')}</div>
    <div><h3>Workspace</h3>${toggle(p, 'stats', 'Live statistics')}${toggle(p, 'timer', 'Show timer')}
    ${toggle(p, 'focus', 'Focus mode', 'Hide navigation and scenery during practice.')}
    ${toggle(p, 'sound', 'Typing sound')}${range(p, 'volume', 'Volume')}
    ${document.fullscreenEnabled ? action('fullscreen', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen', document.fullscreenElement ? 'Minimize' : 'Maximize') : ''}
    <h3>Test defaults</h3><p>These selections apply immediately and on your next visit.</p>
    ${select(p, 'mode', 'Mode')}${select(p, 'level', 'Difficulty')}</div></div>
    ${action('close', 'Done', 'Check', 'primary')}`
}
