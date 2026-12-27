import { writeFile } from 'node:fs/promises'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { keys } from '../src/core/storage.ts'

const sizes = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160],
  [280, 653],
  [568, 320],
  [667, 375],
  [844, 390],
  [712, 830],
  [956, 688],
]
const text = async (page: Page) =>
  (await page.locator('.word').allTextContents()).map((word) => word.replaceAll('\u200b', '')).join(' ')
const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )

test.use({ reducedMotion: 'reduce' })

// Inspect actual geometry, including overflow within the page. An ancestor
// with overflow hidden must never be enough to make the checks pass.
function layoutIssues() {
  const problems: string[] = []
  const width = document.documentElement.clientWidth
  const visible = (element: Element) => element.getClientRects().length > 0
  const name = (node: Element) =>
    node.id || node.getAttribute('data-action') || node.className || node.tagName
  if (document.documentElement.scrollWidth > width) problems.push('page is wider than the window')
  const active = document.querySelector('dialog[open]') ?? document.body
  const rect = active.getBoundingClientRect()
  if (active.tagName === 'DIALOG' && (rect.top < -1 || rect.bottom > innerHeight + 1))
    problems.push('dialog is off screen')
  for (const el of active.querySelectorAll<HTMLElement>(
    '#controls, #presets, #modes, .dashboard, .heading, .actions, .cards, .plot, .table-wrap, .settings-grid, .setting, article, #panel',
  )) {
    if (visible(el) && el.scrollWidth > el.clientWidth + 1)
      problems.push(`${name(el)} overflows by ${el.scrollWidth - el.clientWidth}px`)
  }
  const controls = [...active.querySelectorAll<HTMLElement>('button,a,summary,select,input')].filter(
    visible,
  )
  const boxes = controls.map((el) => el.getBoundingClientRect())
  for (const [index, box] of boxes.entries()) {
    const el = controls[index]
    if (box.left < -1 || box.right > width + 1) problems.push(`${name(el)} outside page`)
    if (
      el instanceof HTMLButtonElement &&
      matchMedia('(any-pointer:coarse)').matches &&
      (box.height < 43.9 || box.width < 43.9)
    )
      problems.push(`${name(el)} undersized`)
    for (let j = 0; j < index; j++) {
      const b = boxes[j]
      if (
        Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top) > 1 &&
        Math.min(box.right, b.right) - Math.max(box.left, b.left) > 1
      )
        problems.push(`${name(el)} overlaps ${name(controls[j])}`)
    }
  }
  for (const plot of active.querySelectorAll('.plot svg')) {
    if (visible(plot) && plot.getBoundingClientRect().width < 100) problems.push('plot too small')
  }
  return problems
}

async function checkScreen(page: Page, info: TestInfo, theme: string, screen: string) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await frames(page)
    expect(await page.evaluate(layoutIssues), `${theme} ${screen} ${width}×${height}`).toEqual([])
    const largeSet = screen === 'practice'
    if (
      largeSet
        ? [320, 390, 768, 844, 1366, 1920, 3440, 3840].includes(width)
        : [390, 1440].includes(width)
    ) {
      await page.mouse.move(1, 1)
      await page.screenshot({
        path: info.outputPath(`${screen}-${theme}-${width}x${height}.jpg`),
        quality: 92,
        fullPage: !['settings', 'options'].includes(screen),
      })
    }
  }
}

for (const theme of ['light', 'dark']) {
  test(`all major views reflow across phone, tablet and desktop widths in ${theme} mode`, async ({
    page,
  }, info) => {
    test.setTimeout(120000)
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto('./')
    if (theme === 'dark') await page.click('#theme')
    await page.evaluate(() => document.fonts.ready)
    await checkScreen(page, info, theme, 'practice')
    for (const screen of ['options', 'settings']) {
      await page.click(`[data-action="${screen}"]`)
      await checkScreen(page, info, theme, screen)
      await page.keyboard.press('Escape')
    }
    await page.click('#focus')
    await checkScreen(page, info, theme, 'focus')
    await page.click('#focus')
    await page.clock.install()
    await page.click('[data-value=Words]')
    await page.click('[data-value="10"]')
    // Drive the real engine twice, including a correction, to exercise every
    // results graph and the history table without seeding the storage.
    for (let run = 0; run < 2; run++) {
      const passage = await text(page)
      for (let i = 0; i < passage.length; i += 5) {
        if (i === 10) {
          await page.keyboard.type('!')
          await page.keyboard.press('Backspace')
        }
        await page.keyboard.type(passage.slice(i, i + 5))
        await page.clock.fastForward(700 + (i % 4) * 150)
      }
      await expect(page.getByText('Test complete')).toBeVisible()
      if (!run) await page.click('[data-action=new]')
    }
    await page.clock.fastForward(5000)
    await expect(page.locator('.plot')).toHaveCount(2)
    await checkScreen(page, info, theme, 'results')
    await page.click('nav [data-action=progress]')
    await expect(page.locator('.history-wrap tbody tr')).toHaveCount(2)
    await checkScreen(page, info, theme, 'progress')
    await page.locator('summary').first().click()
    await page.setViewportSize({ width: 320, height: 568 })
    expect(await page.evaluate(layoutIssues)).toEqual([])
    await page.click('nav [data-action=achievements]')
    await checkScreen(page, info, theme, 'achievements')
    expect(errors).toEqual([])
  })
}

async function caretInView(page: Page) {
  await frames(page)
  const issues = await page.evaluate(() => {
    const problems = []
    const box = (id: string) => (document.querySelector(id) as HTMLElement).getBoundingClientRect()
    const caret = box('#caret'),
      paper = box('#paper'),
      letter = box('.current')
    const top = window.visualViewport?.offsetTop ?? 0
    const bottom = top + (window.visualViewport?.height ?? innerHeight)
    if (caret.top < top - 1 || caret.bottom > bottom + 1 || caret.left < 0 || caret.right > innerWidth)
      problems.push('outside viewport')
    if (caret.top < paper.top - 1 || caret.bottom > paper.bottom + 1) problems.push('outside paper')
    if (
      Math.abs(caret.left - letter.left) > 3 ||
      Math.abs(caret.top + caret.height / 2 - letter.top - letter.height / 2) > 3
    )
      problems.push('away from letter')
    return problems.length ? { problems, caret, paper, letter, top, bottom } : null
  })
  expect(issues).toBeNull()
}

test.describe('adaptive touch workspace', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  test('a live run survives keyboard resizing, rotation, themes, font changes and focus', async ({
    page,
  }, info) => {
    await page.goto('./')
    await page.clock.install()
    const line = await text(page)
    await page.tap('#paper')
    await page.keyboard.type(line.slice(0, 70))
    await page.clock.fastForward(3200)
    const firstTime = Number.parseInt(await page.locator('#time').innerText(), 10)
    for (const [width, height] of [
      [390, 405],
      [844, 390],
      [844, 175],
      [568, 125],
      [320, 255],
      [768, 1024],
      [3840, 2160],
      [375, 667],
    ]) {
      await page.setViewportSize({ width, height })
      await page.keyboard.type('!')
      await page.keyboard.press('Backspace')
      await caretInView(page)
      expect(await page.evaluate(layoutIssues), `touch ${width}x${height}`).toEqual([])
      await expect(page.locator('#input')).toBeFocused()
      if (width === 844 && height === 175)
        await page.screenshot({ path: info.outputPath('keyboard-landscape.jpg'), quality: 95 })
    }
    await page.tap('#theme')
    await page.tap('[data-action=settings]')
    await page.locator('select[name=font]').selectOption('DM Sans')
    await page.locator('input[name=size]').fill('40')
    await page.tap('button[aria-label=Close]')
    await page.tap('#paper')
    await page.setViewportSize({ width: 667, height: 140 })
    await page.keyboard.type(line.slice(70, 125))
    await caretInView(page)
    await page.setViewportSize({ width: 375, height: 667 })
    await page.tap('#focus')
    await page.clock.fastForward(2400)
    await page.keyboard.type(line.slice(125, 150))
    await caretInView(page)
    expect(Number.parseInt(await page.locator('#time').innerText(), 10)).toBeLessThan(firstTime)
    expect(await text(page)).toBe(line)
    await page.clock.fastForward(60000)
    const rows = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
      keys.history,
    )
    expect(rows).toMatchObject([{ ms: 60000, correct: 150, total: 158, corrected: 8 }])
  })

  test('visual viewport occlusion and safe area insets leave the caret and dialogs accessible', async ({
    page,
    context,
  }) => {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: 42, bottom: 26, left: 12, right: 12 },
    })
    await page.goto('./')
    await page.tap('#paper')
    await page.keyboard.type((await text(page)).slice(0, 100))
    // Reproduce an overlay keyboard that pans the visual viewport while the
    // browser keeps its original layout viewport and media queries.
    await page.evaluate(() => {
      const viewport = window.visualViewport as VisualViewport
      Object.defineProperties(viewport, {
        height: { value: 245, configurable: true },
        offsetTop: { value: 40, configurable: true },
      })
      viewport.dispatchEvent(new Event('resize'))
    })
    await caretInView(page)
    const caret = await page.locator('#caret').boundingBox()
    expect(caret?.y).toBeGreaterThan(81)
    expect((caret?.y ?? 0) + (caret?.height ?? 0)).toBeLessThan(260)
    await page.locator('#options').evaluate((el) => (el as HTMLButtonElement).click())
    await frames(page)
    const dialog = await page.locator('dialog').boundingBox()
    expect(dialog?.y).toBeGreaterThanOrEqual(82)
    expect((dialog?.y ?? 0) + (dialog?.height ?? 0)).toBeLessThanOrEqual(259)
    await page.keyboard.press('Escape')
    await page.evaluate(() => {
      const viewport = window.visualViewport as VisualViewport
      Reflect.deleteProperty(viewport, 'height')
      Reflect.deleteProperty(viewport, 'offsetTop')
      viewport.dispatchEvent(new Event('resize'))
    })
    await page.tap('#paper')
    await caretInView(page)
    await expect(page.locator('#accuracy')).toHaveText('100%')
  })
})

test('fullscreen transitions keep the current passage and input', async ({ page }) => {
  await page.goto('./')
  test.skip(!(await page.evaluate(() => document.fullscreenEnabled)), 'Fullscreen API unavailable')
  const passage = await text(page)
  await page.keyboard.type(passage.slice(0, 40))
  for (const entering of [true, false]) {
    await page.click('[data-action=settings]')
    await page.click('[data-action=fullscreen]')
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(entering)
    await page.click('#paper')
    await page.keyboard.type(entering ? passage.slice(40, 60) : passage.slice(60, 80))
    await caretInView(page)
    await expect(page.locator('#accuracy')).toHaveText('100%')
  }
})

test.describe('segmented displays', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 740, height: 750 } })
  test('exercise avoids a hinge in both orientations', async ({ page, context }, info) => {
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const cdp = await context.newCDPSession(page)
    for (const orientation of ['vertical', 'horizontal'] as const) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        mobile: true,
        width: 740,
        height: 750,
        deviceScaleFactor: 1,
        displayFeature: { orientation, offset: 360, maskLength: 20 },
      })
      await frames(page)
      const sideBySide = orientation === 'vertical'
      const query = sideBySide ? '(horizontal-viewport-segments:2)' : '(vertical-viewport-segments:2)'
      test.skip(
        !(await page.evaluate((q) => matchMedia(q).matches, query)),
        'Viewport segments unavailable',
      )
      expect(await page.evaluate(layoutIssues)).toEqual([])
      for (const selector of ['header', '#controls', '#desk', 'footer']) {
        const box = await page.locator(selector).boundingBox()
        if (!box) throw Error(selector)
        const start = sideBySide ? box.x : box.y
        const end = start + (sideBySide ? box.width : box.height)
        expect(start >= 380 || end <= 360, selector).toBe(true)
      }
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 })
      await writeFile(info.outputPath(`hinge-${orientation}.jpg`), Buffer.from(shot.data, 'base64'))
    }
  })
})
