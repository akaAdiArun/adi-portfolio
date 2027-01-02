import { installRenderClock, freezeFrames, paletteFrame, stroke, settleInk } from './render-clock'
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'
import { readdir, readFile } from 'node:fs/promises'
import { projects } from '../src/content'

const errors: string[] = []
async function monitor(page: Page) {
  page.on('request', (req) => {
    if (new URL(req.url()).hostname.endsWith('geojs.io')) errors.push('Unexpected IP lookup')
  })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText
    // Chromium cancels superseded prefetches and downloads when leaving a page.
    if (reason !== 'net::ERR_ABORTED') errors.push(reason + ' ' + request.url())
  })
}
test.beforeEach(async ({ page }) => {
  errors.length = 0
  await monitor(page)
})
test.afterEach(() => {
  expect(errors).toEqual([])
})

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  const bounds = await page
    .locator('h1')
    .evaluate((el) => [el.scrollWidth - el.clientWidth, el.getBoundingClientRect().right - innerWidth])
  expect(Math.max(...bounds)).toBeLessThan(4)
}

test('biography and section titles grow as one block and reverse with scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  for (const selector of ['#about .bio', '#work h2', '#skills h2', '#background h2']) {
    const title = page.locator(selector)
    await expect(title).toBeAttached()
    const scale = () => title.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a)
    const moveTo = (ratio: number) =>
      title.evaluate((el, y) => {
        const top = (el.matches('.bio') ? el.parentElement! : el).getBoundingClientRect().top
        window.scrollBy({ top: top - innerHeight * y, behavior: 'instant' })
      }, ratio)
    await moveTo(0.93)
    await expect.poll(scale).toBeLessThan(0.86)
    await moveTo(0.75)
    await expect.poll(scale).toBeCloseTo(0.91, 1)
    await moveTo(0.5)
    await expect.poll(scale).toBeCloseTo(1, 2)
    await moveTo(0.93)
    await expect.poll(scale).toBeLessThan(0.86)
  }
})

test('initialization, physics, window movement, hover and compositing layers', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => {
    const values: number[] = []
    Object.assign(window, { values })
    new MutationObserver(() => {
      const n = document.querySelector('.number span')
      if (n && +n.textContent! !== values.at(-1)) values.push(Number(n.textContent))
    }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  await page.goto('./')
  await expect(page.locator('.signature')).toHaveText('Adithyakrishna Arunkumar')
  await expect(page.locator('.greeting')).toHaveText('Call me Adi.')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  const values: number[] = await page.evaluate(() => Reflect.get(window, 'values'))
  console.log('Intro milestones', values)
  expect(values[0]).toBe(0)
  expect(values.at(-1)).toBe(100)
  expect(values.length).toBeGreaterThan(3)
  await fits(page)
  const mask = page.locator('.windows')
  const matrix = () =>
    mask.locator('mask g rect').evaluateAll((els) => els.map((el) => getComputedStyle(el).transform))
  const before = await matrix()
  await expect.poll(matrix).not.toEqual(before)
  const field = page.locator('.field canvas')
  await page.mouse.move(605, 502)
  await expect(mask).toHaveCSS('opacity', '0')
  await expect
    .poll(async () => {
      const scene = await field.boundingBox()
      const stage = await page.locator('.stage').boundingBox()
      return Math.max(Math.abs(scene!.width - stage!.width), Math.abs(scene!.height - stage!.height))
    })
    .toBeLessThan(2)
  const start = await field.screenshot()
  await page.waitForTimeout(380)
  expect((await field.screenshot()).equals(start)).toBe(false)
  await page.mouse.move(350, 100)
  await expect(mask).toHaveCSS('opacity', '1')
  await expect(page.locator('.pause, .intro button')).toHaveCount(0)
  await expect(page.locator('canvas[data-simulation=ready]')).toHaveCSS('mix-blend-mode', 'difference')
  await expect(page.locator('canvas[data-simulation=rim]')).toHaveCSS('mix-blend-mode', 'normal')
})

test('smooth anchors, reversible menu, section reveals and case transitions', async ({ page }) => {
  await page.goto('./')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  await page.keyboard.press('Tab')
  await expect(page.locator('.skip')).toBeFocused()
  const open = page.getByRole('button', { name: 'Open menu' })
  await open.click()
  await expect(page.locator('nav')).toBeVisible()
  await expect(page.locator('main')).toHaveCSS('filter', 'none')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('')
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect(page.locator('nav')).toBeHidden()
  await open.click()
  await page.getByRole('link', { name: 'Work', exact: true }).click()
  await expect(page).toHaveURL(/#work$/)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(250)
  await expect(page.locator('#work h2')).toHaveCSS('opacity', '1')
  await expect(page.locator('html')).toHaveClass(/lenis/)
  await page.locator('.project').first().click()
  await expect(page.locator('.routeSky')).toHaveAttribute('data-busy', 'true')
  await expect(page).toHaveURL(/matchline\/$/)
  await uncovered(page)
  await page.locator('.next').click()
  await expect(page).toHaveURL(/particles\/$/)
  await uncovered(page)
  await page.locator('.back').click()
  await expect(page).toHaveURL(/#work$/)
  await expect(page.locator('#work h2')).toBeInViewport()
  await page.locator('.touch').click()
  await expect(page.locator('.email')).toBeInViewport()
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('h1')).toBeInViewport()
})

test('touch layout, reduced motion and public Particles link', async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    baseURL,
  })
  await monitor(page)
  await page.goto('./')
  await fits(page)
  await expect(page.locator('.intro')).toBeHidden()
  await expect(page.locator('.field canvas')).toHaveCount(0)
  await expect(page.locator('.fluid[data-simulation]')).toHaveCount(0)
  expect(await page.locator('.still').evaluate((i: HTMLImageElement) => i.currentSrc)).toContain(
    'mobile.webp',
  )
  await page.getByRole('button', { name: 'Open menu' }).tap()
  await page.getByRole('link', { name: 'Work', exact: true }).tap()
  await page.locator('.project').nth(1).tap()
  await expect(page).toHaveURL(/particles\/$/)
  await particlesLinks(page)
  await expect(page.locator('figcaption')).toHaveText(/sample data/)
  await fits(page)
  await page.close()
})

test('WebGL unavailable, responsive widths, routes and accessibility', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        return type.startsWith('webgl') ? null : Reflect.apply(get, this, [type, ...args])
      },
    })
  })
  await page.goto('./')
  await page.waitForSelector('.intro', { state: 'hidden' })
  await expect(page.locator('.intro')).toHaveAttribute('data-outcome', 'complete')
  await expect(page.locator('.intro')).toHaveAttribute('data-readiness', 'fallback')
  await expect(page.locator('.number span')).toHaveText('100')
  await expect(page.locator('.field canvas')).toHaveCount(0)
  await expect(page.locator('.still')).toHaveCSS('opacity', '1')
  expect(await page.locator('.still').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(1000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of [360, 390, 600, 760, 768, 900, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 })
    await fits(page)
  }
  for (const slug of ['', ...projects.map((p) => 'projects/' + p.slug + '/')]) {
    await page.goto('./' + slug)
    await page.setViewportSize({ width: 390, height: 844 })
    await fits(page)
    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    await page.setViewportSize({ width: 1440, height: 900 })
    await fits(page)
  }
})

test('static paths, order, links, no starter files', async () => {
  const names = await readdir('out', { recursive: true })
  expect(names.filter((n) => /research|reference|master_prompt|start_here|\.env|\.pdf/i.test(n))).toEqual([])
  const home = await readFile('out/index.html', 'utf8')
  const routes = ['matchline', 'particles', 'rushboard', 'push-vs-pull']
  expect(projects.map((p) => p.slug)).toEqual(routes)
  for (const slug of routes) {
    expect(home).toContain('/adi-portfolio/projects/' + slug + '/')
    const html = await readFile('out/projects/' + slug + '/index.html', 'utf8')
    const project = projects.find((p) => p.slug === slug)!
    if (project.repo) expect(html).toContain(project.repo)
    if (project.demo) expect(html).toContain(project.demo.href)
    expect(html).not.toMatch(/(?:src|href)="\/(?!adi-portfolio\/)/)
  }
  expect(home).not.toMatch(/poetify|emotify|Local preview|(?:src|href)="\/(?!adi-portfolio\/)/i)
})

test('full reload replay, wheel scrolling, pointer response and context loss', async ({ page }) => {
  await page.goto('./')
  for (let visit = 0; visit < 3; visit++) {
    if (visit) await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('.intro')).toBeVisible()
    await expect(page.locator('.intro button, .pause')).toHaveCount(0)
    await expect(page.locator('#top')).toHaveAttribute('inert', '')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Tab')
    await page.mouse.wheel(0, 540)
    await expect(page.locator('.intro')).toBeVisible()
    await expect(page.locator('.intro')).toHaveAttribute('data-phase', 'greeting')
    await expect(page.locator('.number span')).toHaveText('100')
    await expect(page.locator('.intro')).toHaveAttribute('data-phase', 'reveal')
    await expect(page.locator('.intro')).toBeHidden()
    await expect(page.locator('.intro')).toHaveAttribute('data-outcome', 'complete')
    await expect(page.locator('#top')).not.toHaveAttribute('inert', '')
    expect(await page.evaluate(() => scrollY)).toBe(0)
  }
  await page.waitForSelector('[data-ready=true]')
  await page.waitForTimeout(1200)
  await page.mouse.move(510, 440)
  await page.mouse.move(810, 450, { steps: 14 })
  await expect(page.locator('.windows')).toHaveCSS('opacity', '0')
  await page.mouse.wheel(0, 730)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(540)
  await expect(page.locator('.word').first()).toHaveCSS('opacity', '1')
  await page.mouse.wheel(0, -900)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(3)
  await page.locator('.field canvas').evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!
    gl.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.locator('.field canvas')).toHaveCount(0)
  await expect(page.locator('.still')).toHaveCSS('opacity', '1')
  await page.locator('.touch').click()
  await expect(page.locator('.email')).toBeInViewport()
})

async function particlesLinks(page: Page) {
  const visit = page.getByRole('link', { name: 'Visit website' })
  await expect(visit).toBeVisible()
  await expect(visit).toHaveAttribute('href', 'https://particles-club.pages.dev/')
  await expect(page.locator('article a[href^="http"]')).toHaveCount(1)
  await expect(page.locator('article')).not.toContainText('Private project')
}

async function uncovered(page: Page) {
  await expect(page.locator('.routeSky')).not.toHaveAttribute('data-busy', 'true')
  await expect
    .poll(() =>
      page.locator('.routeSky, .routeSky canvas').evaluateAll(
        (panels) =>
          panels.filter((el) => {
            const rect = el.getBoundingClientRect()
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              rect.bottom > 0 &&
              rect.top < innerHeight &&
              getComputedStyle(el).visibility !== 'hidden'
            )
          }).length,
      ),
    )
    .toBe(0)
  await expect(page.locator('.routeSky')).toBeHidden()
  const viewport = page.locator('.pageViewport')
  await expect(viewport).toHaveCSS('transform', 'none')
  await expect(viewport).toHaveCSS('clip-path', 'none')
  await expect(viewport).toHaveCSS('opacity', '1')
  await expect(viewport).toHaveCSS('pointer-events', 'auto')
}

async function studyVisible(page: Page, index: number, screenshot?: string) {
  const project = projects[index]
  await expect(page).toHaveURL(new URL('/adi-portfolio/projects/' + project.slug + '/', page.url()).href)
  await expect(page.locator('.intro')).toBeHidden()
  const heading = page.locator('article h1')
  await expect(heading).toHaveText(project.title + '.')
  await uncovered(page)
  await expect(page.locator('article')).toHaveCSS('opacity', '1')
  await fits(page)
  if (!screenshot) return
  await expect(heading).toBeInViewport()
  await expect(heading.locator('.waveInk')).toBeVisible()
  // Check real pixels over the title. An opaque overlay with pointer-events:none
  // can pass hit testing, DOM visibility, and URL assertions simultaneously.
  const png = await page.screenshot({ path: test.info().outputPath(screenshot + '.png') })
  const box = await heading.boundingBox()
  const region = await sharp(png)
    .extract({
      left: Math.floor(box!.x),
      top: Math.floor(box!.y),
      width: Math.floor(box!.width),
      height: Math.floor(box!.height),
    })
    .removeAlpha()
    .raw()
    .toBuffer()
  let dark = 0,
    light = 0
  for (let i = 0; i < region.length; i += 3) {
    if (region[i] < 60 && region[i + 1] < 60 && region[i + 2] < 60) dark++
    if (region[i] > 210 && region[i + 1] > 210 && region[i + 2] > 210) light++
  }
  expect(dark).toBeGreaterThan(region.length / 300)
  expect(light).toBeGreaterThan(region.length / 9)
  await test.info().attach(screenshot, { body: png, contentType: 'image/png' })
}

for (const [i, project] of projects.entries()) {
  test(project.title + ' | card, history, next project, all work and reload', async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 827 })
    await page.goto('./#work')
    await expect(page.locator('.intro')).toBeHidden()
    const card = page.locator('.project').nth(i)
    const path = './projects/' + project.slug + '/'
    await expect(card).toHaveAttribute('href', '/adi-portfolio/projects/' + project.slug + '/')
    await card.click()
    await expect(page.locator('.routeSky')).toBeVisible()
    await expect(page.locator('.intro')).toBeHidden()
    await studyVisible(page, i, project.slug + '-card')
    await expect(page.locator('html')).toHaveClass(/lenis/)
    await page.mouse.wheel(0, 530)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(350)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(530)
    await page.goBack()
    await expect(page).toHaveURL(/adi-portfolio\/#work$/)
    await uncovered(page)
    await expect(page.locator('#work')).toBeInViewport()
    await page.goForward()
    await studyVisible(page, i)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(530)
    await page.screenshot({ path: test.info().outputPath(project.slug + '-forward.png') })
    await page.locator('.back').click()
    await expect(page).toHaveURL(/adi-portfolio\/#work$/)
    await uncovered(page)
    await expect(page.locator('#work h2')).toBeInViewport()
    await expect(page.locator('#work h2')).toHaveCSS('opacity', '1')
    await card.click()
    await studyVisible(page, i)
    const next = (i + 1) % projects.length
    await page.locator('.next').click()
    await studyVisible(page, next, project.slug + '-next')
    await page.setViewportSize({ width: 390, height: 844 })
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('.intro')).toBeVisible()
    await expect(page.locator('.field canvas')).toHaveCount(0)
    await studyVisible(page, i, project.slug + '-mobile')
    expect((await page.reload())?.status()).toBe(200)
    await expect(page.locator('.intro')).toBeVisible()
    await expect(page.locator('.number span')).toHaveText('100')
    await studyVisible(page, i, project.slug + '-reload')
    if (project.slug === 'particles') await particlesLinks(page)
  })
}

test('rapid clicks and a history interruption cannot strand or restart the transition', async ({ page }) => {
  await page.goto('./projects/matchline/')
  await expect(page.locator('.intro')).toBeHidden()
  await page.locator('.next').evaluate((el: HTMLAnchorElement) => {
    el.click()
    el.click()
    el.click()
  })
  await studyVisible(page, 1, 'repeated')
  await page.locator('.next').click()
  await expect(page.locator('.routeSky')).toBeVisible()
  await page.goBack()
  await studyVisible(page, 0)
  await page.waitForTimeout(1150)
  await studyVisible(page, 0)
  await page.goForward()
  await studyVisible(page, 1)
  await page.locator('.next').click()
  await page.waitForURL(/rushboard\/$/)
  await expect(page.locator('.routeSky')).toBeVisible()
  await page.goBack()
  await studyVisible(page, 1)
  await page.locator('.next').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await uncovered(page)
  await expect(page.locator('html')).not.toHaveClass(/lenis/)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('html')).toHaveClass(/lenis/)
  await page.locator('.back').click()
  await expect(page.locator('#work h2')).toBeInViewport()
  await uncovered(page)
})

test('project type inverts through a neutral core with a colored fringe and clears on exit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await installRenderClock(page)
  // Compare the fluid over an identical real graphite frame before and after
  // dissipation. The palette and solver still advance on the test clock.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const find = gl.getUniformLocation
    const upload = gl.uniform1f
    const times = new WeakSet<WebGLUniformLocation>()
    gl.getUniformLocation = function (program, name) {
      const location = find.call(this, program, name)
      if (location && name === 'waveTime') times.add(location)
      return location
    }
    gl.uniform1f = function (location, value) {
      upload.call(this, location, location && times.has(location) ? 4 : value)
    }
  })
  await page.goto('./projects/particles/')
  await expect(page.locator('.intro')).toBeHidden()
  await expect(page.locator('.field')).toHaveCount(0)
  const overlay = page.locator('canvas[data-simulation=ready]')
  expect(
    await overlay.evaluate((el: HTMLCanvasElement) => el.getContext('webgl2')?.getContextAttributes()?.alpha),
  ).toBe(true)
  const title = await page.locator('article h1').boundingBox()
  const y = Math.round(title!.y + title!.height * 0.57)
  const raw = (png: Buffer) => sharp(png).removeAlpha().raw().toBuffer()
  await freezeFrames(page)
  for (const [time, red] of [
    [600, false],
    [9650, true],
  ] as const) {
    await paletteFrame(page, time)
    // Identify the same original dark letter interiors independently of
    // which graphite highlights are currently passing through the letters.
    const glyphs = await raw(
      await page.screenshot({
        style: '.study h1 { color:var(--ink)!important } .waveInk { visibility:hidden!important }',
      }),
    )
    const before = await page.screenshot()
    // Sample the same 66px/frame stroke over the letters, then over paper.
    // Give the advected wake time to pass the letters after the turn.
    await stroke(page, [30, y], [426, y], 6)
    const crossing = await raw(await page.screenshot())
    await stroke(page, [492, y], [690, y], 3)
    const shot = await page.screenshot({
      path: test.info().outputPath(red ? 'crimson-xray.png' : 'cobalt-xray.png'),
    })
    await page.clock.runFor(160)
    const faded = await raw(await page.screenshot())
    const pixels = await raw(shot),
      base = await raw(before)
    let letters = 0,
      lingering = 0,
      paper = 0,
      edge = 0,
      brown = 0,
      width = 0
    for (let row = y - 55; row < y + 55; row++)
      for (let x = 45; x < 680; x++) {
        const i = (row * 1280 + x) * 3
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2]
        const lo = Math.min(r, g, b),
          hi = Math.max(r, g, b)
        if (glyphs[i] < 50 && glyphs[i + 2] < 50) {
          const inverted = Math.min(crossing[i], crossing[i + 1], crossing[i + 2])
          if (inverted > 145 && inverted > base[i] + 80) letters++
          if (Math.min(faded[i], faded[i + 1], faded[i + 2]) > 145 && faded[i] > base[i] + 80) lingering++
        }
        if (base[i] > 230 && hi < 120) paper++
        if (base[i] > 230 && (red ? r - b > 43 && r - g > 55 : b - r > 55 && b - g > 37)) edge++
        if (base[i] > 230 && r > g + 22 && g > b + 18) brown++
        if (x >= 540 && lo < 210) width++
      }
    console.log(red ? 'Crimson' : 'Cobalt', { letters, paper, edge, brown, thickness: width / 140 })
    expect(letters).toBeGreaterThan(150)
    expect(lingering).toBeLessThan(letters / 4)
    expect(paper).toBeGreaterThan(350)
    expect(edge).toBeGreaterThan(220)
    expect(brown).toBe(0)
    expect(width / 140).toBeGreaterThan(40)
    expect(width / 140).toBeLessThan(65)
    await settleInk(page)
    await page.mouse.move(-10, -10)
    await expect.poll(async () => before.equals(await page.screenshot()), { timeout: 3900 }).toBe(true)
  }
})

test('a fast fluid sweep tapers without repeated wide ridges', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await installRenderClock(page)
  await page.goto('./projects/particles/')
  await page.locator('.intro').waitFor({ state: 'hidden' })
  await freezeFrames(page)
  // Isolate the two composited layers. Measure the whole wake, including
  // the two narrow lobes that shear away from the centre on a fast pass.
  await page.addStyleTag({
    content: 'body::before{content:"";position:fixed;inset:0;background:#f6f6f3;z-index:14}',
  })
  const clip = { x: 201, y: 138, width: 950, height: 200 }
  const pixels = async () =>
    sharp(await page.screenshot({ clip }))
      .removeAlpha()
      .raw()
      .toBuffer()
  const before = await pixels()
  await stroke(page, [214, 238], [1150, 238], 36)
  const after = await pixels()
  const widths = Array.from({ length: clip.width }, (_, offset) => {
    let width = 0
    for (let y = 0; y < clip.height; y++) {
      const i = 3 * ((y + 1) * clip.width - 1 - offset)
      if ([0, 1, 2].some((c) => Math.abs(before[i + c] - after[i + c]) > 22)) width++
    }
    return width
  })
  const length = widths.findLastIndex((w) => w > 1) + 1
  const head = widths.slice(0, 17).reduce((a, b) => a + b) / 17
  // Repeated scallops produce many increases in width along the wake.
  const rises = widths.slice(1, 150).reduce((sum, w, i) => sum + Math.max(0, w - widths[i]), 0)
  console.log('Fluid sweep', { length, head, rises })
  expect(head).toBeGreaterThan(60)
  expect(head).toBeLessThan(72)
  const center = (offset: number) => after[3 * (100 * clip.width + clip.width - 1 - offset) + 1]
  expect(center(4)).toBeLessThan(100)
  expect(center(500)).toBeGreaterThan(center(4) + 95)
  expect(widths[500]).toBeLessThan(head * 0.8)
  expect(length).toBeGreaterThan(520)
  expect(length).toBeLessThan(850)
  expect(rises).toBeLessThan(22)
  await page.clock.runFor(580)
  const dissipated = await pixels()
  expect(dissipated[3 * (101 * clip.width - 501) + 1]).toBeGreaterThan(230)
})

for (const [timezoneId, instant, before, after] of [
  ['Asia/Kathmandu', '2026-01-15T16:59:20Z', '08:59 AM', '09:00 AM'],
  ['Europe/Brussels', '2025-03-09T09:59:20Z', '01:59 AM', '03:00 AM'],
  ['America/Toronto', '2026-07-01T06:59:20Z', '11:59 PM', '12:00 AM'],
  ['Asia/Tokyo', '2027-01-01T11:59:20Z', '04:59 AM', '05:00 AM'],
]) {
  test.describe('Victoria clock on a device in ' + timezoneId, () => {
    test.use({ timezoneId, reducedMotion: 'reduce' })
    test('keeps Victoria time through the minute change without a lookup', async ({ page }) => {
      await page.clock.install({ time: new Date(instant) })
      await page.goto('./')
      const clock = page.locator('.local')
      await expect(clock).toHaveText('Victoria, Canada ' + before)
      await page.clock.fastForward(40000)
      await expect(clock).toHaveText('Victoria, Canada ' + after)
      await page.setViewportSize({ width: 320, height: 720 })
      const label = clock.locator('span')
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      await expect(page.locator('#about .bio')).toContainText('Victoria, British Columbia')
      await fits(page)
    })
  })
}

test('footer centers the social links independently of the contact text and top arrow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const arrow = page.getByRole('link', { name: 'Back to top' })
  await expect(arrow).toHaveAttribute('href', '#top')
  await expect(arrow).toHaveText('')
  await expect(arrow.locator('svg')).toBeVisible()
  for (const width of [1440, 820, 761, 390, 320]) {
    await page.setViewportSize({ width, height: 840 })
    const bounds = await page.locator('footer').evaluate((footer) => {
      const box = (selector: string) => footer.querySelector(selector)!.getBoundingClientRect()
      return {
        social: box('.social'),
        top: box('.toTop'),
        copyright: box('small'),
        left: box('.wrap').left,
        text: ['.eyebrow', 'h2', '.email'].map((selector) => box(selector).left),
      }
    })
    const { social, top, copyright, left, text } = bounds
    expect(Math.abs(social.left + social.width / 2 - width / 2)).toBeLessThan(1)
    expect(text.every((x) => Math.abs(x - left) < 10)).toBe(true)
    expect(copyright.right <= social.left || copyright.top >= social.bottom).toBe(true)
    expect(top.left).toBeGreaterThan(social.right)
    expect(Math.min(top.width, top.height)).toBeGreaterThanOrEqual(44)
  }
})

test('the ring sky uses the document wave clock and viewport coordinates after resize', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  const canvas = page.locator('.field canvas').first()
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.mouse.wheel(0, 45)
    await expect(canvas).toBeInViewport()
    // Inspect the uniforms used for an actual draw. The JSX props can differ
    // from the material's live uniforms after React Three Fiber mounts it.
    const delta = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl2')!
      const draw = gl.drawElements.bind(gl)
      return new Promise<number>((resolve) => {
        gl.drawElements = (...args) => {
          draw(...args)
          const program = gl.getParameter(gl.CURRENT_PROGRAM)
          const time = gl.getUniformLocation(program, 'waveTime')
          if (!time) return
          gl.drawElements = draw
          const box = element.getBoundingClientRect()
          const rect = gl.getUniform(program, gl.getUniformLocation(program, 'waveRect')!)
          const expected = [
            box.left / innerWidth,
            1 - box.bottom / innerHeight,
            box.width / innerWidth,
            box.height / innerHeight,
          ]
          resolve(
            Math.max(
              Math.abs(gl.getUniform(program, time) - Number(document.timeline.currentTime) / 1000),
              ...expected.map((value, i) => Math.abs(value - rect[i])),
            ),
          )
        }
      })
    })
    expect(delta).toBeLessThan(0.001)
  }
})

test('wave texture moves inside stationary type and pauses only with no visible surfaces', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => {
    const prototype = WebGL2RenderingContext.prototype
    const draw = prototype.drawArrays
    let frames = 0
    prototype.drawArrays = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.className === 'waveSource') {
        Reflect.set(window, 'atmosphereDraws', ++frames)
      }
      draw.apply(this, args)
    }
  })
  const frames = () => page.evaluate(() => Number(Reflect.get(window, 'atmosphereDraws')))
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  const title = page.locator('.copy h1')
  await expect(title).toHaveAccessibleName('Adi Arunkumar.')
  await expect(title.locator('.waveInk')).toHaveCount(2)
  await page.waitForTimeout(1100)
  const bounds = await title.boundingBox()
  // Keep accent antialiasing constant even if the palette changes mid-capture.
  // Leave the blend layer mounted in the mask to preserve font rasterization.
  const shot = async (mask = false) =>
    sharp(
      await title.screenshot({
        style:
          '.copy h1 em{color:#164df6!important}' + (mask ? '.waveInk{filter:brightness(0)!important}' : ''),
      }),
    )
      .removeAlpha()
      .raw()
      .toBuffer()
  // Measure paper against the actual untextured glyph mask. Antialiased
  // edges can otherwise be mistaken for the white background.
  const mask = await shot(true)
  const a = await shot()
  await page.waitForTimeout(1250)
  const b = await shot()
  expect(await title.boundingBox()).toEqual(bounds)
  let moving = 0
  let paper = 0
  for (let i = 0; i < a.length; i += 3) {
    if (Math.abs(a[i] - b[i]) < 6) continue
    if (a[i] < 95 && b[i] < 95) moving++
    if (mask[i] > 235 && mask[i + 1] > 235 && mask[i + 2] > 235) paper++
  }
  expect(moving).toBeGreaterThan(300)
  expect(paper).toBe(0)

  await page.locator('.touch').click()
  const sky = page.locator('footer .waveSky')
  await expect(sky).toBeInViewport()
  await expect(page.locator('footer .email')).toHaveAttribute('href', /^mailto:/)
  await page.waitForTimeout(1200)
  const contact = await frames()
  await expect.poll(frames).toBeGreaterThan(contact + 5)
  await page.locator('#work').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
  await expect(sky).not.toBeInViewport()
  await expect(page.locator('#work h2 .waveInk')).toBeInViewport()
  const working = await frames()
  await expect.poll(frames).toBeGreaterThan(working + 5)
  // Only project artwork fills this short viewport.
  await page.setViewportSize({ width: 1280, height: 200 })
  await page
    .locator('.project figure')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(page.locator('.waveSky,.waveInk')).toHaveCount(0)
  await page.waitForTimeout(300)
  const paused = await frames()
  await page.waitForTimeout(550)
  expect(await frames()).toBe(paused)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('footer').scrollIntoViewIfNeeded()
  await expect.poll(frames).toBeGreaterThan(paused)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.waveInk, .waveSky')).toHaveCount(0)
})

test('one desktop hero window slides into a vacant neighbor at a time', async ({ page }) => {
  await page.goto('./')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  const panes = page.locator('.windows mask g rect')
  await expect(panes).toHaveCount(10)
  await panes.evaluateAll(async (els) => {
    const height = 150
    const positions = () => els.map((el) => new DOMMatrix(getComputedStyle(el).transform))
    let previous: Element | undefined
    for (let turn = 0; turn < 60; turn++) {
      const animations = els.flatMap((el) => el.getAnimations())
      if (animations.length !== 1) throw new Error('Expected exactly one scheduled slide')
      const [animation] = animations
      const timing = animation.effect!.getTiming()
      const seek = (t: number) => {
        animation.currentTime = Number(timing.delay) + Number(timing.duration) * t
        return positions()
      }
      animation.pause()
      const start = seek(0)
      const end = seek(1)
      const moved = start.flatMap((m, i) => (m.e !== end[i].e || m.f !== end[i].f ? [i] : []))
      if (moved.length !== 1) throw new Error('Expected one translating window')
      const [i] = moved
      const from = start[i],
        to = end[i]
      if (previous === els[i]) throw new Error('Immediately reversed the previous slide')
      previous = els[i]
      const dx = Math.abs(to.e - from.e),
        dy = Math.abs(to.f - from.f)
      if (!(dx === 100 && dy === 0) && !(dx === 0 && dy === height))
        throw new Error('Window skipped a cell or moved diagonally')
      if (start.some((m) => m.e === to.e && m.f === to.f)) throw new Error('Destination occupied')
      for (const t of [0.25, 0.5, 0.75]) {
        const frame = seek(t)
        if (frame.some((m) => m.a !== 1 || m.d !== 1 || m.b !== 0 || m.c !== 0))
          throw new Error('Window changed shape')
        const m = frame[i]
        if (m.e >= 200 && m.e <= 300) throw new Error('Center moved')
        if (t === 0.5 && (m.e !== (from.e + to.e) / 2 || m.f !== (from.f + to.f) / 2))
          throw new Error('Window did not travel through the midpoint')
      }
      await new Promise<void>((resolve) => {
        animation.addEventListener('finish', () => resolve(), { once: true })
        animation.finish()
      })
      if (positions().some((m, j) => m.e !== end[j].e || m.f !== end[j].f))
        throw new Error('Window jumped on landing')
    }
  })
})

test.describe('mobile hero', () => {
  test.use({ hasTouch: true, isMobile: true })
  test('the plume follows native touch scrolling and clears after release', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('./')
    await expect(page.locator('.intro')).toBeHidden()
    await expect(page.locator('canvas[data-simulation=ready]')).toBeVisible()
    const stage = page.locator('.stage')
    await expect(stage).toHaveCSS('user-select', 'none')
    await expect(stage).toHaveCSS('touch-action', 'manipulation')
    await page.touchscreen.tap(195, 445)
    await page.touchscreen.tap(195, 445)
    expect(await page.evaluate(() => window.getSelection()?.isCollapsed)).toBe(true)
    expect(await page.evaluate(() => visualViewport?.scale)).toBeCloseTo(1)

    // Isolate the composited plume without intercepting touches or changing scroll height.
    await page.addStyleTag({
      content: '#top::after{content:"";position:fixed;inset:0;background:white;z-index:14;pointer-events:none}',
    })
    const ink = async (y: number, height: number) => {
      const shot = await page.screenshot({ scale: 'css' })
      const data = await sharp(shot)
        .extract({ left: 145, top: y, width: 100, height })
        .greyscale()
        .raw()
        .toBuffer()
      return data.filter((v) => v < 230).length
    }
    const session = await page.context().newCDPSession(page)
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 195, y }] : [] })
    await finger('touchStart', 650)
    await expect.poll(() => ink(625, 50)).toBeGreaterThan(40)
    for (let i = 1; i <= 16; i++) await finger('touchMove', 650 - i * 20)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
    expect(await ink(300, 130)).toBeGreaterThan(100)
    await finger('touchEnd')
    await expect.poll(() => ink(275, 450)).toBe(0)
    await session.detach()
  })

  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['tablet', 810, 1080],
  ] as const) {
    test(`${device} shows uninterrupted rings in portrait and sliding windows in landscape`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(page.locator('.intro')).toBeHidden()
      await expect(page.locator('.field [data-ready=true]')).toBeVisible()
      const stage = page.locator('.stage')
      const unmaskedFrame = async () => {
        await expect(stage.locator('.windows, #apertures')).toHaveCount(0)
        await expect(stage.locator('.sceneCrop')).not.toHaveCSS('border-radius', '0px')
        const frame = await stage.screenshot()
        // Allow small highlights and the paper outside the rounded corners.
        // One white box alone would cover at least 1/12 of the picture.
        const rgb = await sharp(frame).removeAlpha().raw().toBuffer()
        let paper = 0
        for (let i = 0; i < rgb.length; i += 3) {
          if (rgb[i] > 235 && rgb[i + 1] > 235 && rgb[i + 2] > 232) paper++
        }
        expect(paper / (rgb.length / 3)).toBeLessThan(0.06)
        return frame
      }
      const frame = await unmaskedFrame()
      await page.waitForTimeout(3500)
      expect(frame.equals(await unmaskedFrame())).toBe(false)
      await stage.tap()
      await unmaskedFrame()

      const panes = stage.locator('.windows mask g rect')
      const positions = () => panes.evaluateAll((els) => els.map((el) => getComputedStyle(el).transform))
      for (let rotation = 0; rotation < 2; rotation++) {
        await page.setViewportSize({ width: height, height: width })
        await expect(panes).toHaveCount(10)
        await expect(stage.locator('.sceneCrop')).toHaveCSS('border-radius', '0px')
        await expect(stage.locator('.windows')).toHaveCSS('opacity', '1')
        const start = await positions()
        await expect.poll(positions).not.toEqual(start)
        await page.setViewportSize({ width, height })
        await unmaskedFrame()
      }
    })
  }
})

test('peripheral pane slides, occupancy, pause, offscreen and reduced motion', async ({ page }) => {
  await page.goto('./')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  const panes = page.locator('.windows mask g rect')
  const state = () => panes.evaluateAll((els) => els.map((el) => getComputedStyle(el).transform))
  const capture = async (name: string) => {
    const shot = await page.locator('.stage').screenshot({ path: test.info().outputPath(name + '.png') })
    const pixels = await sharp(shot).removeAlpha().raw().toBuffer()
    const cells = new Uint8Array(pixels.length / 3)
    let count = 0
    for (let i = 0; i < pixels.length; i += 3) {
      const paper = pixels[i] > 235 && pixels[i + 1] > 235 && pixels[i + 2] > 232
      if (paper) count++
      cells[i / 3] = paper ? 1 : pixels[i] < 100 && pixels[i + 1] < 100 ? 2 : 0
    }
    return { cells, coverage: count / cells.length }
  }
  const first = await capture('apertures-initial')
  // Bright reflections also count as paper in the screenshot. Check exact
  // opening areas below using the scale of each SVG rectangle.
  expect(first.coverage).toBeGreaterThan(0.15)
  expect(first.coverage).toBeLessThan(0.21)
  await expect(panes).toHaveCount(10)
  // Inspect actual motion intervals on every browser paint.
  const { peak, centerMoved, areaError } = await panes.evaluateAll(async (els) => {
    const center = [1, 2, 7, 8]
    const transforms = () => els.map((el) => getComputedStyle(el).transform)
    const initial = transforms()
    const start = performance.now()
    let peak = 0,
      centerMoved = false,
      areaError = 0
    do {
      await new Promise(requestAnimationFrame)
      const current = transforms()
      centerMoved ||= center.some((index) => current[index] !== initial[index])
      const area = current.reduce((sum, transform) => {
        const matrix = new DOMMatrix(transform)
        return sum + matrix.a * matrix.d
      }, 0)
      areaError = Math.max(areaError, Math.abs(area - 10))
      const moving = els.filter((el) =>
        el.getAnimations().some((animation) => {
          const progress = animation.effect?.getComputedTiming().progress
          return animation.playState === 'running' && progress != null && progress > 0 && progress < 1
        }),
      )
      peak = Math.max(peak, moving.length)
    } while (performance.now() - start < 7000)
    return { peak, centerMoved, areaError }
  })
  console.log('Peak simultaneous panes', peak, 'maximum area error', areaError)
  expect(centerMoved).toBe(false)
  expect(areaError).toBeLessThan(0.0001)
  const visible = () =>
    panes.evaluateAll((els) => {
      const { width, height } = els[0].closest('svg')!.viewBox.baseVal
      const open = els.reduce((area, el) => {
        const m = new DOMMatrix(getComputedStyle(el).transform)
        return area + m.a * m.d * Number(el.getAttribute('width')) * Number(el.getAttribute('height'))
      }, 0)
      return open / (width * height)
    })
  expect(await visible()).toBeCloseTo(10 / 12, 4)
  expect(peak).toBe(1)
  const second = await capture('apertures-rearranged')
  let closed = 0,
    opened = 0
  first.cells.forEach((v, i) => {
    if (v === 1 && second.cells[i] === 2) opened++
    if (v === 2 && second.cells[i] === 1) closed++
  })
  console.log(
    'Scene fractions revealed and concealed',
    opened / first.cells.length,
    closed / first.cells.length,
  )
  expect(Math.min(opened, closed) / first.cells.length).toBeGreaterThan(0.035)
  await page.locator('.stage').hover()
  await expect(page.locator('.windows')).toHaveCSS('opacity', '0')
  expect((await capture('apertures-hover')).coverage).toBeLessThan(0.06)
  await page.mouse.wheel(0, 2100)
  await expect(page.locator('.stage')).not.toBeInViewport()
  await expect
    .poll(() =>
      panes.evaluateAll((els) =>
        // WAAPI reports "paused" before the pending pause has committed
        // its final frame. Sample the frozen geometry only after that frame.
        els.every((el) => el.getAnimations().every((a) => !a.pending && a.playState === 'paused')),
      ),
    )
    .toBe(true)
  const frozen = await state()
  await page.waitForTimeout(550)
  expect(await state()).toEqual(frozen)
  await page.mouse.wheel(0, -2400)
  await expect(page.locator('.stage')).toBeInViewport()
  await expect
    .poll(() =>
      panes.evaluateAll((els) => els.some((el) => el.getAnimations().some((a) => a.playState === 'running'))),
    )
    .toBe(true)
  await page.setViewportSize({ width: 390, height: 820 })
  await expect(page.locator('.windows')).toHaveCount(0)
  expect((await capture('mobile-unmasked')).coverage).toBeLessThan(0.06)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(panes).toHaveCount(10)
  const desktop = await state()
  await expect.poll(state).not.toEqual(desktop)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.field canvas')).toHaveCount(0)
  await expect
    .poll(() => panes.evaluateAll((els) => els.every((el) => el.getAnimations().length === 0)))
    .toBe(true)
  const resting = await state()
  expect(new Set(resting).size).toBe(resting.length)
  await page.waitForTimeout(550)
  expect(await state()).toEqual(resting)
})

test('cancelled pushes release the viewport and allow retries', async ({ page }) => {
  await page.goto('./projects/matchline/')
  await expect(page.locator('.intro')).toBeHidden()
  await expect(page.locator('html')).toHaveClass(/lenis/)
  // Exercise the real transition component with controlled responses at the router boundary.
  await page.evaluate(() => {
    const router = Reflect.get(window, 'next').router
    const push = router.push
    let count = 0
    router.push = async function (...args: unknown[]) {
      count++
      if (count === 1) return false
      if (count === 2) throw Object.assign(new Error('Superseded'), { cancelled: true })
      return push.apply(this, args)
    }
  })
  for (let i = 0; i < 2; i++) {
    await page.locator('.next').click()
    await expect(page.locator('.routeSky')).toBeVisible()
    await uncovered(page)
    await expect(page).toHaveURL(/matchline\/$/)
  }
  await page.locator('.next').click()
  await studyVisible(page, 1, 'retry')
})

test('Lenis wheel listener and ScrollTrigger effects clean up on route changes', async ({ page }) => {
  await page.addInitScript(() => {
    const wheel = new Set<EventListenerOrEventListenerObject>()
    const add = window.addEventListener.bind(window)
    const remove = window.removeEventListener.bind(window)
    window.addEventListener = (
      type: string,
      fn: EventListenerOrEventListenerObject,
      options?: AddEventListenerOptions | boolean,
    ) => {
      if (type === 'wheel') wheel.add(fn)
      add(type, fn, options)
    }
    window.removeEventListener = (
      type: string,
      fn: EventListenerOrEventListenerObject,
      options?: EventListenerOptions | boolean,
    ) => {
      if (type === 'wheel') wheel.delete(fn)
      remove(type, fn, options)
    }
    Object.assign(window, { wheel })
  })
  await page.goto('./projects/matchline/')
  await expect(page.locator('.intro')).toBeHidden()
  const listeners = () => page.evaluate(() => Reflect.get(window, 'wheel').size)
  await expect(page.locator('html')).toHaveClass(/lenis/)
  const initial = await listeners()
  for (const index of [1, 2, 3, 0]) {
    const chapter = await page.locator('.chapter').last().elementHandle()
    await expect(page.locator('.chapter').last()).toHaveCSS('opacity', '0')
    await page.locator('.next').click()
    await studyVisible(page, index)
    await expect.poll(listeners).toBe(initial)
    expect(await chapter!.evaluate((el) => [el.isConnected, el.style.opacity, el.style.transform])).toEqual([
      false,
      '',
      '',
    ])
    await chapter!.dispose()
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('html')).not.toHaveClass(/lenis/)
  await expect.poll(listeners).toBeLessThan(initial)
  await expect(page.locator('.chapter').last()).toHaveCSS('opacity', '1')
})

for (const home of ['./', './#work']) {
  for (const [index, project] of projects.entries()) {
    test(project.title + ' | cold wheel from ' + home, async ({ page }) => {
      await page.setViewportSize({ width: 1300, height: 827 })
      await page.clock.install()
      // A fresh context per case. Hold both prefetch and route requests until
      // the click so neither the route chunk nor its JSON can be cached.
      let release!: () => void
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      let fetched = false
      await page.route(/\/_next\/.*\/projects\/.*\.(js|json)(\?.*)?$/, async (route) => {
        await gate
        if (
          route
            .request()
            .url()
            .includes(project.slug + '.json')
        )
          fetched = true
        await route.continue()
      })
      const lateLoad = index === 3 && home === './#work'
      if (lateLoad)
        await page.route('**/field.webp', async (route) => {
          await gate
          await route.continue()
        })
      await page.goto(home, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('html')).toHaveClass(/lenis/)
      await expect(page.locator('.intro')).toBeHidden()
      const card = page.locator('.project').nth(index)
      await card.scrollIntoViewIfNeeded()
      await expect(card).toBeInViewport()
      await page.waitForTimeout(900)
      const bounds = await card.boundingBox()
      const x = bounds!.x + 95,
        y = Math.min(625, Math.max(180, bounds!.y + 180))
      await page.mouse.move(x, y)
      // Hold the ticker between wheel and click. Waiting for a remote round
      // trip can otherwise let the full 260px finish on a busy renderer.
      await freezeFrames(page)
      await page.clock.runFor(48)
      const before = await page.evaluate(() => {
        Reflect.set(
          window,
          'wheelReceived',
          new Promise<void>((resolve) => {
            window.addEventListener('wheel', () => resolve(), { once: true })
          }),
        )
        return scrollY
      })
      await page.mouse.wheel(0, 260)
      await page.evaluate(() => Reflect.get(window, 'wheelReceived'))
      await page.clock.runFor(48)
      await page.mouse.click(x, y)
      const clicked = await page.evaluate(() => scrollY)
      await page.clock.resume()
      expect(clicked - before).toBeGreaterThan(0)
      expect(clicked - before).toBeLessThan(260)
      await expect(page.locator('.routeSky')).toBeVisible()
      // Hold a cold request beyond the entrance deadline. An in-flight push must survive it.
      if (lateLoad) await page.waitForTimeout(1750)
      expect(fetched).toBe(false)
      release()
      if (lateLoad) await page.waitForLoadState('load')
      await page.waitForURL('**/projects/' + project.slug + '/')
      expect(fetched).toBe(true)
      // A history write precedes React's commit and a native fallback replaces
      // the document entirely. In both cases verify the real article on screen.
      await expect(page.locator('article h1')).toHaveText(project.title + '.')
      await expect(page.locator('article h1')).toBeInViewport()
      const arrival = async () => {
        expect(await page.evaluate(() => scrollY)).toBe(0)
        const title = await page.locator('article h1').boundingBox()
        expect(title!.y).toBeGreaterThan(75)
        expect(title!.y + title!.height).toBeLessThan(827)
      }
      await arrival()
      await uncovered(page)
      await arrival()
      await page.waitForTimeout(470)
      await arrival()
      await studyVisible(page, index, 'cold')
      await page.goBack()
      await expect(card).toBeInViewport()
      await expect(page.locator('.intro')).toBeHidden()
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(clicked)
    })
  }
}

test('shared palette cycles on the live scene and fluid without replacing either canvas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 740 })
  await installRenderClock(page)
  await page.goto('./')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  const canvases = await page.locator('.field canvas, canvas.fluid').elementHandles()
  expect(canvases).toHaveLength(3)
  const mark = await page.locator('.logo svg').evaluate((el) => el.outerHTML)
  const logo = await page.locator('.logo').evaluate((el) => getComputedStyle(el).color)
  const colors = async () =>
    page.evaluate(() => {
      const value = (selector: string, property: string) =>
        getComputedStyle(document.querySelector(selector)!).getPropertyValue(property)
      return [
        value('.copy em', 'color'),
        value('.available i', 'background-color'),
        value('.eyebrow i', 'background-color'),
        value('#work h2 .word > span', 'color'),
      ]
    })
  const stage = await page.locator('.stage').boundingBox()
  await freezeFrames(page)
  for (const [time, name] of [
    [1600, 'blue'],
    [9900, 'red'],
    [15800, 'return'],
  ] as const) {
    await paletteFrame(page, time)
    const accents = await colors()
    expect(new Set(accents).size).toBe(1)
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--crimson').trim(),
      ),
    ).toBe(name === 'red' ? '100%' : '0%')
    expect(await page.locator('.logo svg').evaluate((el) => el.outerHTML)).toBe(mark)
    await expect(page.locator('.logo')).toHaveCSS('color', logo)
    await stroke(page, [200, 98], [620, 170], 8)
    // Check the fringe over the heading while the pointer is still there.
    // The sculpture below is visible in the same frame.
    const png = await page.screenshot({ path: test.info().outputPath(name + '.png') })
    const pixels = await sharp(png).removeAlpha().raw().toBuffer()
    let ink = 0,
      pigment = 0
    for (let i = 0; i < pixels.length; i += 3) {
      const x = (i / 3) % 1100,
        y = Math.floor(i / 3300)
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
      if (name === 'red' ? r - b < 46 || r - g < 55 : b - r < 55 || b - g < 40) continue
      if (y > 95 && y < 190 && x > 190 && x < 610) ink++
      if (y > stage!.y + 120 && y < stage!.y + stage!.height) pigment++
    }
    console.log(name, 'dye and sculpture pixels', ink, pigment)
    expect(ink).toBeGreaterThan(180)
    expect(pigment).toBeGreaterThan(1500)
    for (const canvas of canvases) expect(await canvas.evaluate((el) => el.isConnected)).toBe(true)
  }
})

for (const failure of ['rejected', 'stalled', 'partially committed']) {
  test(failure + ' push uses one native document navigation', async ({ page }) => {
    await page.goto('./projects/matchline/')
    await expect(page.locator('.intro')).toBeHidden()
    const before = await page.evaluate((mode) => {
      Reflect.get(window, 'next').router.push = async () => {
        if (mode === 'stalled') return new Promise(() => {})
        if (mode === 'partially committed') history.pushState(null, '', '../particles/')
        throw new Error('Simulated navigation failure')
      }
      return history.length
    }, failure)
    const response = page.waitForResponse(
      (r) => r.request().isNavigationRequest() && r.url().endsWith('/projects/particles/'),
    )
    await page.locator('.next').click()
    expect((await response).ok()).toBe(true)
    await studyVisible(page, 1, 'native')
    expect(await page.evaluate(() => history.length)).toBe(before + 1)
    await page.goBack()
    await studyVisible(page, 0)
  })
}

test('all card clicks survive 4x CPU slowdown and 700 ms animation frames exactly once', async ({ page }) => {
  test.setTimeout(100000)
  const cdp = await page.context().newCDPSession(page)
  await page.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) =>
      Reflect.get(window, 'slow') ? window.setTimeout(() => fn(performance.now()), 700) : raf(fn)
  })
  await page.goto('./#work')
  await expect(page.locator('.intro')).toBeHidden()
  await page.evaluate(() => {
    const router = Reflect.get(window, 'next').router
    const push = router.push
    let pushes = 0
    router.push = function (...args: unknown[]) {
      Reflect.set(window, 'pushes', ++pushes)
      return push.apply(this, args)
    }
  })
  for (const [i, project] of projects.entries()) {
    const card = page.locator('.project').nth(i)
    await card.scrollIntoViewIfNeeded()
    await page.waitForTimeout(650)
    const box = (await card.boundingBox())!
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.evaluate(() => Reflect.set(window, 'slow', true))
    await page.mouse.click(box.x + 60, box.y + 90)
    await expect(page).toHaveURL(new RegExp('/projects/' + project.slug + '/$'), { timeout: 6000 })
    await uncovered(page)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await page.evaluate(() => Reflect.set(window, 'slow', false))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await studyVisible(page, i, 'slow-' + project.slug)
    await page.goBack()
    await expect(page).toHaveURL(/#work$/)
    await expect(card).toBeInViewport()
    await page.waitForTimeout(750)
    expect(await page.evaluate(() => Reflect.get(window, 'pushes'))).toBe(i + 1)
  }
})

test('the intro completes on a very slow frame clock without trapping input', async ({ page }) => {
  await page.addInitScript(() => {
    window.requestAnimationFrame = (fn) => window.setTimeout(() => fn(performance.now()), 700)
    window.addEventListener('intro-start', () => Reflect.set(window, 'startTime', performance.now()))
    window.addEventListener('intro-end', () =>
      Reflect.set(window, 'duration', performance.now() - Reflect.get(window, 'startTime')),
    )
  })
  await page.goto('./')
  const intro = page.locator('.intro')
  await expect(intro).toBeHidden({ timeout: 10000 })
  await expect(intro).toHaveAttribute('data-outcome', 'complete')
  await expect(page.locator('#top')).not.toHaveAttribute('inert', '')
  expect(await page.evaluate(() => Reflect.get(window, 'duration'))).toBeLessThan(8500)
})
