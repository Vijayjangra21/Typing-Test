import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  Clock3,
  CodeXml,
  Copy,
  Download,
  FileText,
  Flame,
  Gauge,
  Keyboard,
  LockKeyhole,
  Maximize,
  Medal,
  Minimize,
  Moon,
  Pencil,
  Quote,
  RotateCcw,
  Settings,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Target,
  Timer,
  Trophy,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
  createElement,
} from 'lucide'

export function get<T extends HTMLElement = HTMLElement>(selector: string) {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element ${selector}`)
  return element
}

const icons = {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  Clock3,
  CodeXml,
  Copy,
  Download,
  FileText,
  Flame,
  Gauge,
  Keyboard,
  LockKeyhole,
  Maximize,
  Medal,
  Minimize,
  Moon,
  Pencil,
  Quote,
  RotateCcw,
  Settings,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Target,
  Timer,
  Trophy,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
}
export type Icon = keyof typeof icons

export function icon(key: Icon) {
  return createElement(icons[key], { 'aria-hidden': 'true', 'stroke-width': 1.85 }).outerHTML
}

export function hydrateIcons() {
  for (const el of document.querySelectorAll<HTMLElement>('i[data-icon]')) {
    el.outerHTML = icon(el.dataset.icon as Icon)
  }
}

export function action(name: string, label: string, symbol?: Icon, kind = '') {
  return `<button type="button" class="btn ${kind}" data-action="${name}">${symbol ? icon(symbol) : ''}${label}</button>`
}

export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return `${Math.round(ms / 100) / 10}s`
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

export function display(value: number | null, unit = '') {
  return value === null ? '—' : value + unit
}

export function escapeText(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

let timeout = 0
export function toast(message: string) {
  const node = get('#toast')
  clearTimeout(timeout)
  node.textContent = message
  timeout = window.setTimeout(() => {
    node.textContent = ''
  }, 4500)
}

export function download(filename: string, text: string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(
    new Blob([text], { type: filename.endsWith('csv') ? 'text/csv' : 'application/json' }),
  )
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
