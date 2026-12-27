import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { choices, keys } from '../src/core/storage.ts'

const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const failures: string[] = []
  errors.set(page, failures)
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text())
  })
  page.on('request', (req) => {
    if (
      !req.url().startsWith('http://127.0.0.1:4173/Typing-Test/') &&
      !/^(blob:|data:)/.test(req.url())
    )
      failures.push(req.url())
  })
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const history = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), keys.history)
const words = async (page: Page) =>
  (await page.locator('.word').allTextContents()).map((s) => s.replaceAll('\u200b', ''))
const custom = async (page: Page, text: string) => {
  await button(page, 'Text').click()
  await page.click('[data-action=sources]')
  await button(page, 'Your own text').click()
  await page.locator('#custom').fill(text)
  await button(page, 'Use this text').click()
}
async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    violations.map((v) => [
      v.id,
      v.nodes.map((node) => [node.target, node.failureSummary]).slice(0, 2),
    ]),
  ).toEqual([])
}

test('keyboard entry from the page, correction, focus recovery, restart and navigation', async ({
  page,
}) => {
  const first = (await words(page))[0]
  await page.keyboard.type(first[0])
  await expect(page.locator('#accuracy')).toHaveText('100%')
  await page.keyboard.type('!')
  await expect(page.locator('.wrong')).toHaveCount(1)
  await page.keyboard.press('Backspace')
  await expect(page.locator('.wrong')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(page.locator('#hint')).toContainText('continue')
  await page.locator('#paper').click()
  await page.keyboard.type(first.slice(1))
  await page.keyboard.press('Enter')
  await expect(page.locator('.word.right')).toHaveCount(1)
  await button(page, 'Progress').click()
  await button(page, 'Keep typing').click()
  for (let i = 0; i < 10; i++) await page.keyboard.press('Escape')
  await expect(page.locator('body')).not.toHaveClass(/running/)
  await expect(page.locator('#time')).toHaveText('60s')
  expect(await history(page)).toHaveLength(0)
})

test('Tab from typing focuses Restart and Enter restarts with typing focus', async ({ page }) => {
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Restart test')).toBeFocused()
  await expect(page.locator('body')).toHaveClass(/running/)
  await page.keyboard.press('Enter')
  await expect(page.locator('#input')).toBeFocused()
  await expect(page.locator('body')).not.toHaveClass(/running/)
  await expect(page.locator('#time')).toHaveText('60s')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('#input')).toBeFocused()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await expect(page.locator('footer > a')).toBeFocused()
})

test('paste cannot start a test. Timer survives tab change and completes only once', async ({
  page,
  context,
}) => {
  await page.clock.install()
  await button(page, 'More durations').click()
  for (const n of [10, 15, 30, 60, 120, 180, 300])
    await expect(page.locator('dialog').getByText(`${n}s`, { exact: true })).toBeVisible()
  await page.locator('#quantity').fill('12')
  await button(page, 'Apply').click()
  await page.evaluate(() => {
    const field = document.querySelector('#input') as HTMLTextAreaElement
    field.dispatchEvent(new ClipboardEvent('paste', { cancelable: true, bubbles: true }))
    field.dispatchEvent(
      new InputEvent('input', { inputType: 'insertFromPaste', data: 'abc', bubbles: true }),
    )
  })
  await page.keyboard.insertText('malicious bulk input')
  await page.clock.fastForward(5000)
  await expect(page.locator('#time')).toHaveText('12s')
  await page.keyboard.type((await words(page))[0].slice(0, 1))
  const tab = await context.newPage()
  await tab.bringToFront()
  await page.clock.fastForward(30000)
  await page.bringToFront()
  await tab.close()
  await expect(page.getByText('Test complete')).toBeVisible()
  await page.keyboard.type('extra')
  await page.clock.fastForward(60000)
  expect(await history(page)).toMatchObject([{ ms: 12000, correct: 1, total: 1, correctWords: 0 }])
  await button(page, 'Repeat text').click()
  await expect(page.locator('#time')).toHaveText('12s')
})

test('word challenge, replay, achievements, result actions, history restore and deduplication', async ({
  page,
  context,
}) => {
  await page.clock.install()
  await button(page, 'Words').click()
  await button(page, '10').click()
  const original = await words(page)
  expect(original).toHaveLength(10)
  await page.keyboard.type(original.slice(0, 5).join(' '))
  await page.clock.fastForward(4700)
  await page.keyboard.type(` ${original.slice(5).join(' ')}`)
  await expect(page.getByText('Test complete')).toBeVisible()
  await expect(page.locator('.plot')).toHaveCount(2)
  expect(await history(page)).toMatchObject([{ correctWords: 10, accuracy: 100 }])
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await button(page, 'Copy results').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('100% accuracy')
  await button(page, 'Share').click()
  await expect(page.locator('#toast')).toContainText('copied')
  for (const name of ['CSV', 'JSON']) {
    const pending = page.waitForEvent('download')
    await button(page, name).click()
    const file = await pending
    const text = await readFile(await file.path(), 'utf8')
    expect(text).toContain('accuracy')
    expect(text).not.toContain(original.join(' '))
  }
  await button(page, 'Repeat text').click()
  expect(await words(page)).toEqual(original)
  await button(page, 'Achievements').click()
  await expect(page.locator('.earned')).toContainText(['First steps', 'Flawless'])
  await page.reload()
  await expect(button(page, 'Words')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Progress').click()
  const dl = page.waitForEvent('download')
  await button(page, 'Export history').click()
  const file = await (await dl).path()
  await button(page, 'Reset history').click()
  await button(page, 'Cancel').click()
  expect(await history(page)).toHaveLength(1)
  await button(page, 'Reset history').click()
  await button(page, 'Delete history').click()
  expect(await history(page)).toHaveLength(0)
  for (let i = 0; i < 2; i++) {
    await button(page, 'Import').click()
    await page.locator('#file').setInputFiles(file)
    await expect(page.locator('dialog')).not.toBeVisible()
  }
  expect(await history(page)).toHaveLength(1)
  await button(page, 'Import').click()
  await page.locator('#file').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('[{"mode":"<svg>"}]'),
  })
  await expect(page.locator('#import-error')).toContainText('Cannot import')
  expect(await history(page)).toHaveLength(1)
})

test('user text is inert, whitespace is validated and custom text is never persisted', async ({
  page,
}) => {
  await custom(page, '   ')
  await expect(page.locator('dialog')).toBeVisible()
  const value = '<img src=x> a & b'
  await page.locator('#custom').fill(value)
  await button(page, 'Use this text').click()
  expect((await words(page)).join(' ')).toBe(value)
  await expect(page.locator('#lines img')).toHaveCount(0)
  await page.keyboard.type(value)
  await expect(page.getByText('Test complete')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('<img')
  await page.reload()
  await expect(page.locator('[data-action=sources]')).toContainText('Practice')
})

test('long token, large text, deleting across chunks and continuous scrolling', async ({ page }) => {
  await custom(page, `${'a'.repeat(400)} ${'word '.repeat(9900)}`)
  await page.keyboard.type('a'.repeat(260))
  for (let i = 0; i < 8; i++) await page.keyboard.press('Backspace')
  await page.keyboard.type(`${'a'.repeat(148)} ${'word '.repeat(100)}`)
  await page.waitForTimeout(300)
  await expect(page.locator('#accuracy')).toHaveText('100%')
  expect(await page.locator('#lines span').count()).toBeLessThan(300)
  const bounds = await page.locator('#paper').boundingBox()
  const caret = await page.locator('#caret').boundingBox()
  if (!bounds || !caret) throw new Error('Missing caret')
  expect(caret.y).toBeGreaterThanOrEqual(bounds.y)
  expect(caret.y + caret.height).toBeLessThanOrEqual(bounds.y + bounds.height)
})

test('theme, sound, settings, default mode, focus and options persist', async ({ page }) => {
  await button(page, 'Switch to dark theme').click()
  await button(page, 'Enable typing sound').click()
  await button(page, 'Settings').click()
  await page.locator('select[name=level]').selectOption('Medium')
  await page.locator('select[name=mode]').selectOption('Words')
  await page.locator('select[name=caret]').selectOption('Block')
  await page.locator('input[name=stats]').uncheck()
  await page.locator('input[name=timer]').uncheck()
  await page.keyboard.press('Escape')
  await button(page, 'Test options').click()
  for (const name of ['numbers', 'punctuation', 'sensitive', 'strict'])
    await page.locator(`input[name=${name}]`).check()
  await button(page, 'Done').click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('data-caret', 'Block')
  await expect(button(page, 'Mute typing sound')).toBeVisible()
  await expect(button(page, 'Difficulty, Medium')).toBeVisible()
  await expect(page.locator('#timer')).toBeHidden()
  await expect(page.locator('#live')).toBeHidden()
  const text = await words(page)
  expect(text[3]).toMatch(/^\d+$/)
  expect(text[2]).toMatch(/\p{P}$/u)
  await page.keyboard.type(text[0][0].toLowerCase())
  await expect(page.locator('.current.wrong')).toHaveCount(1)
  await page.keyboard.type(text[0][0])
  await expect(page.locator('.right')).toHaveCount(1)
  await button(page, 'Focus mode').click()
  await expect(page.locator('header')).toBeHidden()
  await button(page, 'Exit focus mode').click()
  await expect(page.locator('header')).toBeVisible()
})

test('storage corruption and disabled storage fall back to a working test', async ({ page }) => {
  await page.evaluate((keys) => {
    localStorage.setItem(keys.settings, '{')
    localStorage.setItem(keys.history, '{"fake":true}')
  }, keys)
  await page.reload()
  await expect(page.locator('#toast')).toContainText('history')
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('disabled')
      },
    }),
  )
  await page.reload()
  await custom(page, 'hello')
  await page.keyboard.type('hello')
  await expect(page.getByText('Test complete')).toBeVisible()
  await expect(page.locator('#toast')).toContainText('unavailable')
  await button(page, 'Progress').click()
  await expect(page.locator('#report > article table tbody tr')).toHaveCount(1)
})

test('touch screen and mobile input events, virtual backspace and rotation', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 750 },
    isMobile: true,
    hasTouch: true,
  })
  await page.goto('./')
  await page.locator('#paper').tap()
  await expect(page.locator('#input')).toBeFocused()
  const [first] = await words(page)
  await page.keyboard.insertText(first[0])
  await page
    .locator('#input')
    .evaluate((input) =>
      input.dispatchEvent(
        new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }),
      ),
    )
  await expect(page.locator('.right')).toHaveCount(0)
  await page.setViewportSize({ width: 750, height: 375 })
  await page.keyboard.insertText(first[0])
  await expect(page.locator('.right')).toHaveCount(1)
  await page.close()
})

test('responsive layouts have no horizontal overflow', async ({ page }) => {
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [600, 400],
    [710, 620],
    [768, 1024],
    [840, 680],
    [1024, 768],
    [1440, 900],
    [2560, 1080],
    [3840, 2160],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('[data-action=lengths]').click()
    await page.fill('#quantity', '3500')
    await button(page, 'Apply').click()
    await page.locator('#level').click()
    await button(page, 'Medium').click()
    const widths = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      ...['#controls'].map((selector) => {
        const node = document.querySelector(selector) as HTMLElement
        return node.scrollWidth - node.clientWidth
      }),
    ])
    expect(widths, `At ${width}x${height}`).toEqual([width, 0])
  }
  await page.setViewportSize({ width: 320, height: 700 })
  for (const name of ['Settings', 'Progress', 'Achievements']) {
    await button(page, name).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    if (name === 'Settings') await page.keyboard.press('Escape')
  }
})

test('keyboard controls, accessible dialogs and WCAG checks', async ({ page }) => {
  await audit(page)
  await page.keyboard.press('Tab')
  await expect(page.locator('.brand')).toBeFocused()
  await button(page, 'Settings').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog')).toBeVisible()
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).not.toBeVisible()
  await button(page, 'Switch to dark theme').click()
  await audit(page)
  await custom(page, 'my test')
  await page.keyboard.type('my test', { delay: 350 })
  await audit(page)
  await button(page, 'Progress').click()
  await audit(page)
  await button(page, 'Achievements').click()
  await audit(page)
})

test('settings stays opaque on entry and accessible in every accent and theme', async ({ page }) => {
  // Sample the opening frame synchronously so a fast CI run cannot miss a fade.
  const openingOpacity = await button(page, 'Settings').evaluate((element) => {
    if (!(element instanceof HTMLButtonElement)) throw new Error('Settings button missing')
    element.click()
    const dialog = document.querySelector('dialog[open]')
    if (!dialog) throw new Error('Settings dialog missing')
    return getComputedStyle(dialog).opacity
  })
  expect(openingOpacity).toBe('1')
  for (const theme of ['Light', 'Dark']) {
    await page.locator('select[name=theme]').selectOption(theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase())
    for (const accent of choices.accent) {
      await test.step(`${theme} / ${accent}`, async () => {
        await page.locator('select[name=accent]').selectOption(accent)
        await expect(page.locator('html')).toHaveAttribute('data-accent', accent)
        await audit(page)
      })
    }
  }
})

test('real clipboard paste is ignored in practice and system theme follows browser changes', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.evaluate(() => navigator.clipboard.writeText('pasted words'))
  await page.locator('#paper').click()
  await page.keyboard.press('Control+v')
  await expect(page.locator('body')).not.toHaveClass(/running/)
  await expect(page.locator('#input')).toHaveValue(' ')
  await button(page, 'Settings').click()
  await page.locator('select[name=theme]').selectOption('System')
  await page.keyboard.press('Escape')
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('#caret')).toHaveCSS('animation-name', 'none')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('custom word count, live statistics, code, quotes and new tests', async ({ page }) => {
  await button(page, 'Words').click()
  await button(page, 'More word counts').click()
  await page.fill('#quantity', '3')
  await button(page, 'Apply').click()
  const list = await words(page)
  expect(list).toHaveLength(3)
  await page.keyboard.type(list[0])
  await page.click('#live')
  await expect(page.locator('#panel')).toContainText('Raw WPM')
  await expect(page.locator('#panel')).toContainText('Correct words1')
  await page.keyboard.press('Escape')
  await page.keyboard.type(` ${list.slice(1).join(' ')}`)
  await button(page, 'New test').click()
  expect(await words(page)).toHaveLength(3)
  await button(page, 'Text').click()
  await page.click('[data-action=sources]')
  await button(page, 'Programming & technical text').click()
  const code = (await words(page)).join(' ')
  await page.keyboard.type(code)
  await expect(page.getByText('Test complete')).toBeVisible()
  await button(page, 'Repeat text').click()
  expect((await words(page)).join(' ')).toBe(code)
  await page.click('[data-action=sources]')
  await button(page, 'Public-domain quotes').click()
  expect((await words(page)).join(' ')).not.toBe(code)
  await page.keyboard.type((await words(page)).join(' '))
  expect(await history(page)).toMatchObject([
    { source: 'Quotes', accuracy: 100 },
    { source: 'Code', accuracy: 100 },
    { mode: 'Words', accuracy: 100 },
  ])
  await button(page, 'Progress').click()
  await expect(page.getByRole('heading', { name: 'Recent tests' })).toBeVisible()
})
