import { average, best, daysOfPractice, milestones, type Result } from '../core/history.ts'
import type { Metrics, Sample } from '../core/metrics.ts'
import { modes } from '../core/passages.ts'
import { action, display, duration, escapeText, icon } from './elements.ts'

type Point = { label: string; values: (number | null)[]; x: number }
function chart(title: string, series: string[], data: Point[], percent = false) {
  const values = data.flatMap((point) => point.values.flatMap((n) => n ?? []))
  if (!values.length)
    return `<article><h3>${title}</h3><p>Speed appears after two seconds of practice.</p></article>`
  const ceiling = percent
    ? 100
    : Math.max(10, Math.ceil(values.reduce((a, b) => Math.max(a, b), 0) / 10) * 10)
  const end = data[data.length - 1]
  const width = end.x - data[0].x
  const plot = series
    .map((_, i) => {
      const points = data.flatMap(({ values, x }) => {
        const y = values[i]
        return y === null
          ? []
          : [[width ? 6 + ((x - data[0].x) / width) * 588 : 300, 141 - (y / ceiling) * 132]]
      })
      return `<g class="s${i}"><polyline fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${points.map((pair) => pair.join(',')).join(' ')}"/>
    ${points.length <= 35 ? points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" stroke="currentColor" stroke-width="4" vector-effect="non-scaling-stroke" fill="currentColor"/>`).join('') : ''}</g>`
    })
    .join('')
  return `<article class="chart"><h3>${title}</h3>
    <div class="legend">${series.map((name, i) => `<span class="s${i}">${name}</span>`).join('')}</div>
    <div class="plot" aria-hidden="true"><div class="yaxis"><span>${ceiling}</span><span>${ceiling / 2}</span><span>0</span></div>
    <svg viewBox="0 0 600 150" preserveAspectRatio="none"><path d="M0 9H600 M0 75H600 M0 141H600" stroke="var(--rule)"/>${plot}</svg></div>
    <div class="xaxis"><span>${data[0].label}</span><span>${width ? end.label : ''}</span></div>
    <details><summary>Chart data</summary><div class="table-wrap"><table><thead><tr><th scope="col">When</th>${series.map((name) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
    <tbody>${data.map((point) => `<tr><th scope="row">${point.label}</th>${point.values.map((n) => `<td>${display(n, percent ? '%' : '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>
  </article>`
}

const totalTime = (rows: Result[]) => rows.reduce((sum, r) => sum + r.ms, 0)
const nameOf = (row: Result) =>
  row.mode === 'Text' ? row.source : row.mode === 'Words' ? `${row.size} words` : `${row.size}s`
function cards(items: Record<string, string | number>) {
  return `<div class="cards">${Object.entries(items)
    .map(([name, value]) => `<article><span>${name}</span><strong>${value}</strong></article>`)
    .join('')}</div>`
}

function list(items: Record<string, string | number>) {
  return `<dl>${Object.entries(items)
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join('')}</dl>`
}

export function breakdown(stats: Metrics) {
  return list({
    'Typed characters': stats.total,
    'Correct characters': stats.correct,
    'Incorrect characters': stats.incorrect,
    'Corrected or blocked': stats.corrected,
    'Skipped characters': stats.skipped,
    'Correct words': stats.correctWords,
    'Incorrect words': stats.incorrectWords,
  })
}

export function liveStats(stats: Metrics, progress: number) {
  return (
    list({
      Progress: `${Math.floor(progress * 100)}%`,
      WPM: display(stats.wpm),
      'Raw WPM': display(stats.raw),
      Accuracy: stats.total ? `${stats.accuracy}%` : '—',
      Consistency: display(stats.consistency, '%'),
    }) + breakdown(stats)
  )
}

export function results(
  row: Result,
  samples: Sample[],
  misses: Map<string, number>,
  history: Result[],
) {
  const past = history.filter((test) => test.mode === row.mode && test.id !== row.id)
  const high = best(past)
  const prev = past.find((r) => r.wpm !== null)?.wpm
  const delta = row.wpm !== null && prev != null ? row.wpm - prev : null
  const comparison =
    row.wpm === null
      ? 'Tests shorter than two seconds do not receive a speed score.'
      : (high === null
          ? 'First speed score in this mode'
          : `${row.wpm > high ? 'New personal best · ' : ''}Previous best ${high} WPM`) +
        (delta === null
          ? ''
          : ` · ${delta > 0 ? '+' : ''}${delta} WPM since your last ${row.mode.toLowerCase()} test`)
  const common = [...misses].sort((a, b) => b[1] - a[1]).slice(0, 6)
  const sampleData = samples.map((s) => ({
    x: s.ms,
    label: `${Math.round(s.ms / 10) / 100}s`,
    values: [s.wpm, s.raw],
  }))
  return `<div class="heading"><div><h1>Test complete</h1><p>${nameOf(row)} · ${row.level} · ${duration(row.ms)}</p></div>
  <div class="actions">${action('repeat', 'Repeat text', 'RotateCcw')}${action('new', 'New test', 'ArrowRight', 'primary')}</div></div>
  ${cards({ WPM: display(row.wpm), 'Raw WPM': display(row.raw), Accuracy: display(row.accuracy, '%'), Consistency: display(row.consistency, '%') })}
  <p class="compare">${icon('Trophy')}${comparison}</p>
  <div class="columns">
    ${chart('Speed over time', ['WPM', 'Raw WPM'], sampleData)}
    ${chart(
      'Accuracy over time',
      ['Accuracy'],
      sampleData.map((point, i) => ({ ...point, values: [samples[i].accuracy] })),
      true,
    )}
    <article><h3>Character and word counts</h3>${breakdown(row)}</article>
    <article><h3>Error distribution</h3>
    ${[
      ['Uncorrected', row.incorrect],
      ['Corrected or blocked', row.corrected],
      ['Skipped', row.skipped],
    ]
      .map(
        ([label, n]) =>
          `<div class="bar">${label}<b>${n}</b></div><div class="meter"><div style="width:${(Number(n) / Math.max(1, row.errors + row.skipped)) * 100}%"></div></div>`,
      )
      .join('')}
    <h3>Most missed keys</h3><div class="misses">${common.map(([c, n]) => `<span><kbd>${c === ' ' ? 'Space' : escapeText(c)}</kbd> × ${n}</span>`).join('') || 'No mistyped keys'}</div></article>
  </div>
  <p>WPM uses correct characters left in the text. Raw WPM counts every typed character. Five characters equal one word. Correcting a mistake restores progress, but the original miss still affects accuracy.</p>
  <div class="actions">${action('restart', 'Restart', 'Shuffle')}${action('copy', 'Copy results', 'Copy')}${action('share', 'Share', 'Share2')}${action('csv', 'CSV', 'Download')}${action('json', 'JSON', 'Download')}</div>`
}

function historyTable(rows: Result[]) {
  const headers = ['Date', 'Test', 'Time', 'WPM', 'Accuracy']
  const body = rows
    .map((r) => {
      const cells = [
        new Date(r.date).toLocaleString(),
        `${nameOf(r)} · ${r.level}`,
        duration(r.ms),
        display(r.wpm),
        `${r.accuracy}%`,
      ]
      return `<tr>${cells.map((value, i) => `<td data-label="${headers[i]}">${value}</td>`).join('')}</tr>`
    })
    .join('')
  return `<div class="table-wrap history-wrap"><table aria-label="Test history">
    <thead><tr>${headers.map((label) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${body}</tbody></table></div>`
}

export function progress(history: Result[], page: number, temporary = false) {
  const { days, today, streak } = daysOfPractice(history)
  const sessions = history
    .slice(0, 20)
    .reverse()
    .map((row, i) => ({
      label: `Test ${history.length - Math.min(history.length, 20) + i + 1}`,
      x: i,
      values: [row.wpm, row.raw],
    }))
  const recent = [...days.entries()]
    .sort(([a], [b]) => a - b)
    .slice(-30)
    .map(([x, rows]) => ({
      x,
      label: new Date(rows[0].date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      values: [average(rows, 'wpm'), average(rows, 'accuracy')],
    }))
  return `<div class="heading"><div><h1>Progress</h1><p>${temporary ? 'Storage unavailable. Export before leaving.' : 'Saved in this browser'}</p></div>
  <div class="actions">${action('import', 'Import', 'Upload')}${action('export', 'Export history', 'Download')}</div></div>
  ${cards({ Tests: history.length, 'Average WPM': display(average(history, 'wpm')), 'Average accuracy': display(average(history, 'accuracy'), '%'), 'Practice time': duration(totalTime(history)) })}
  <div class="columns">
  <article><h3>${icon('Flame')}Today</h3>${list({ Tests: today.length, 'Practice time': duration(totalTime(today)), 'Average WPM': display(average(today, 'wpm')), 'Practice streak': streak + (streak === 1 ? ' day' : ' days') })}</article>
  <article><h3>${icon('Trophy')}Personal bests</h3>${list(Object.fromEntries(['Overall', ...modes].map((mode) => [mode, display(best(history.filter((r) => mode === 'Overall' || r.mode === mode)), ' WPM')])))}</article>
  ${
    recent.length
      ? chart(
          'Daily speed',
          ['Average WPM'],
          recent.map((p) => ({ ...p, values: [p.values[0]] })),
        ) +
        chart(
          'Daily accuracy',
          ['Accuracy'],
          recent.map((p) => ({ ...p, values: [p.values[1]] })),
          true,
        )
      : ''
  }</div>
  ${sessions.length > 1 ? chart('Recent tests', ['WPM', 'Raw WPM'], sessions) : ''}
  <article><h3>Test history</h3>
  ${
    history.length
      ? `${historyTable(history.slice(page * 10, page * 10 + 10))}
    <div class="actions">${page ? action('prev', 'Previous') : ''}${(page + 1) * 10 < history.length ? action('next', 'Next') : ''}${action('reset', 'Reset history', undefined, 'danger')}</div>`
      : `<p>Complete a test to see your speed, accuracy and daily trends here.</p>${action('practice', 'Start practicing', 'ArrowRight', 'primary')}`
  }
  </article>`
}

export function achievements(history: Result[]) {
  const all = milestones(history)
  return `<div class="heading"><div><h1>Achievements</h1><p>${all.filter((m) => m.earned).length} of ${all.length} unlocked</p></div></div>
  <p>Speed, accuracy, consistency and improvement awards require at least 10 typed characters and two seconds of practice.</p>
  <div class="badges">${all.map((m) => `<article class="${m.earned ? 'earned' : ''}">${icon(m.earned ? 'Medal' : 'LockKeyhole')}<div><h3>${m.name}</h3><span>${m.goal}</span><small>${m.earned ? 'Unlocked' : 'Locked'}</small></div></article>`).join('')}</div>`
}
