import { test, expect } from '@playwright/test'
import { profile } from '../src/content'
import sharp from 'sharp'

test.beforeEach(async ({ page }) => {
  await page.route('https://get.geojs.io/**', (route) => route.fulfill({ json: {} }))
})

test('floating controls, keyboard and wheel progress follow document size across routes', async ({
  page,
}) => {
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  const bar = page.locator('.scrollIndicator')
  await expect(bar).toHaveAttribute('aria-hidden', 'true')
  const error = () =>
    bar.evaluate((el) => {
      const limit = document.documentElement.scrollHeight - innerHeight
      return Math.abs(Number(getComputedStyle(el).getPropertyValue('--progress')) - scrollY / limit)
    })
  await page.mouse.wheel(0, 740)
  await expect(bar).toHaveClass(/moving/)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(580)
  await expect.poll(error).toBeLessThan(0.003)
  await expect(bar).toHaveCSS('opacity', '0')
  expect(await page.locator('header').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('none')
  await page.keyboard.press('End')
  await expect
    .poll(() => page.evaluate(() => innerHeight + scrollY >= document.documentElement.scrollHeight - 1))
    .toBe(true)
  await expect.poll(error).toBeLessThan(0.003)
  await page.setViewportSize({ width: 820, height: 630 })
  await expect.poll(error).toBeLessThan(0.003)
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.evaluate(() => {
    const positions: number[] = []
    Object.assign(window, { positions })
    window.addEventListener('scroll', () => positions.push(scrollY))
  })
  await page.locator('nav a[href="#work"]').click()
  await expect(page).toHaveURL(/#work$/)
  const path: number[] = await page.evaluate(() => Reflect.get(window, 'positions'))
  expect(path.length).toBeGreaterThan(2)
  expect(path.every((y, i) => !i || y <= path[i - 1] + 1)).toBe(true)
  await expect(page.locator('#work h2')).toBeInViewport()
  await expect(page.locator('.routeSky')).toBeHidden()
  await page.locator('.project').first().click()
  await expect(page.locator('article')).toBeVisible()
  await expect(page.locator('.routeSky')).toBeHidden()
  await expect.poll(error).toBeLessThan(0.003)
  await page.mouse.wheel(0, 490)
  await expect(bar).toHaveClass(/moving/)
  await expect.poll(error).toBeLessThan(0.003)
})

test('one AA click cancels inertia and returns home even with #top already set', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  const logo = page.locator('.logo')
  const original = await page.evaluate(() => history.length)
  for (const distance of [1600, 2800]) {
    await page.mouse.wheel(0, distance)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(250)
    // Use the actual sticky logo coordinates without Playwright auto-scrolling.
    const box = (await logo.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page).toHaveURL(/#top$/)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    await page.waitForTimeout(450)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.locator('.routeSky')).toBeHidden()
    expect(await page.evaluate(() => history.length)).toBe(original + 1)
  }
})

test('the contracted frame shows real content on both sides of the route swap', async ({ page }) => {
  await page.goto('./#work')
  await expect(page.locator('.intro')).toBeHidden()
  // Hold the real router at each side of the swap just for pixel capture.
  await page.evaluate(() => {
    const router = Reflect.get(window, 'next').router
    const push = router.push
    router.push = async function (...args: unknown[]) {
      router.push = push
      await new Promise<void>((resolve) => Object.assign(window, { commit: resolve }))
      const result = await push.apply(this, args)
      await new Promise<void>((resolve) => Object.assign(window, { expand: resolve }))
      return result
    }
  })
  await page.locator('.project').first().click()
  const viewport = page.locator('.pageViewport')
  for (const step of ['commit', 'expand']) {
    await page.waitForFunction((key) => !!Reflect.get(window, key), step)
    await expect(page.locator(step === 'commit' ? '.project' : 'article h1').first()).toBeInViewport()
    expect(await viewport.evaluate((el) => el.getBoundingClientRect().width / innerWidth)).toBeCloseTo(0.9)
    const { width, height } = page.viewportSize()!
    // Stay inside the frame, excluding the charcoal surround and header.
    const shot = await page.screenshot({
      clip: { x: width * 0.2, y: height * 0.28, width: width * 0.6, height: height * 0.5 },
      path: test.info().outputPath(step + '.png'),
    })
    const pixels = await sharp(shot).greyscale().raw().toBuffer()
    const ink = pixels.reduce((n, pixel) => n + Number(pixel < 180), 0)
    expect(ink / pixels.length).toBeGreaterThan(0.01)
    await page.evaluate((key) => Reflect.get(window, key)(), step)
  }
  await expect(page.locator('.routeSky')).toBeHidden()
  await page.locator('.logo').click()
  await expect(page).toHaveURL(/#top$/)
  await expect(page.locator('.routeSky')).toBeHidden()
  await expect(page.locator('.hero h1')).toBeInViewport()
})

test('Particles stays visibly contracted before expansion on an ordinary click', async ({ page }) => {
  await page.goto('./#work')
  await expect(page.locator('.intro')).toBeHidden()
  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>('.pageViewport')!
    let start: number | undefined
    function sample(now: number) {
      const title = viewport.querySelector('article h1')
      if (title) {
        const box = title.getBoundingClientRect()
        const scale = viewport.getBoundingClientRect().width / innerWidth
        if (scale > 0.901) {
          Object.assign(window, { dwell: start === undefined ? 0 : now - start })
          return
        }
        if (
          box.top > 0 &&
          box.bottom < innerHeight &&
          box.height > 0 &&
          title.checkVisibility({ opacityProperty: true })
        )
          start ??= now
        else start = undefined
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.locator('.project').nth(1).click()
  await expect(page.locator('article h1')).toContainText('Particles')
  await expect(page.locator('.routeSky')).toBeHidden()
  expect(await page.evaluate(() => Reflect.get(window, 'dwell'))).toBeGreaterThanOrEqual(250)
})

test('mobile viewport contracts around its center, swaps at rest and expands on a shared sky', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#work')
  await expect(page.locator('.intro')).toBeHidden()
  const count = await page.evaluate(() => {
    const samples: { scale: number; opacity: number; article: boolean; rounded: boolean; sky: boolean }[] = []
    const viewport = document.querySelector<HTMLElement>('.pageViewport')!
    const collect = () => {
      if (!document.querySelector('.routeSky[data-busy]')) return
      const box = viewport.getBoundingClientRect()
      samples.push({
        scale: box.width / innerWidth,
        opacity: [viewport, document.querySelector('#main')!, document.querySelector('article')].reduce(
          (opacity, el) => opacity * (el ? Number(getComputedStyle(el).opacity) : 1),
          1,
        ),
        article: !!document.querySelector('article'),
        rounded: viewport.style.clipPath.includes('round'),
        sky: !!document.querySelector('.routeSky canvas'),
      })
    }
    new MutationObserver(collect).observe(viewport, { attributes: true })
    Object.assign(window, { samples })
    return history.length
  })
  await page.locator('.project').first().click()
  await expect(page.locator('article h1')).toBeInViewport()
  await expect(page.locator('.routeSky')).toBeHidden()
  const samples: { scale: number; opacity: number; article: boolean; rounded: boolean; sky: boolean }[] =
    await page.evaluate(() => Reflect.get(window, 'samples'))
  for (const article of [false, true]) {
    expect(samples.some((s) => s.article === article && Math.abs(s.scale - 0.9) < 0.001 && s.rounded)).toBe(
      true,
    )
    expect(Math.min(...samples.map((s) => s.scale))).toBeCloseTo(0.9)
  }
  expect(samples.some((s) => s.sky)).toBe(true)
  expect(samples.every((s) => s.opacity === 1)).toBe(true)
  await expect(page.locator('.pageViewport')).toHaveCSS('transform', 'none')
  await expect(page.locator('article')).toHaveCSS('opacity', '1')
  await page.goBack()
  await expect(page.locator('#work')).toBeInViewport()
  await expect(page.locator('.routeSky')).toBeHidden()
  await page.goForward()
  await expect(page.locator('article h1')).toBeInViewport()
  await expect(page.locator('.routeSky')).toBeHidden()
  expect(await page.evaluate(() => history.length)).toBe(count + 1)
  await expect(page.locator('.intro')).toBeHidden()
})

test('transparent portrait and closing physics render, pause, resume and release', async ({ page }) => {
  const info = await sharp('public/' + profile.portrait).metadata()
  expect([info.width, info.height, info.hasAlpha, !!info.exif]).toEqual([900, 1950, true, false])
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const draw = gl.drawElements
    let calls = 0
    gl.drawElements = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('.closingArt'))
        Reflect.set(window, 'symbolDraws', ++calls)
      draw.apply(this, args)
    }
  })
  const calls = () => page.evaluate(() => Number(Reflect.get(window, 'symbolDraws') || 0))
  await page.goto('./')
  await expect(page.locator('.intro')).toBeHidden()
  const portrait = page.getByRole('img', { name: profile.name, exact: true })
  await portrait.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect(portrait).toBeInViewport({ ratio: 0.99 })
  await expect(portrait).toHaveCSS('opacity', '1')
  expect(await portrait.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(900)
  const title = page.locator('.closing h2')
  const art = page.locator('.closingArt')
  await expect(art.locator('canvas')).toHaveCount(0)
  await title.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect(title).toHaveAccessibleName("Let's turn good ideas into working software.")
  await expect.poll(calls).toBeGreaterThan(60)
  const first = await calls()
  await page.mouse.move(115, 590)
  await page.mouse.move(161, 174, { steps: 10 })
  await expect.poll(calls).toBeGreaterThan(first + 60)
  await page.locator('#skills').evaluate((el) => el.scrollIntoView())
  await expect(art).toHaveAttribute('data-active', 'false')
  await page.waitForTimeout(350)
  const paused = await calls()
  await page.waitForTimeout(450)
  expect(await calls()).toBe(paused)
  await title.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect.poll(calls).toBeGreaterThan(paused + 60)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(art.locator('canvas')).toHaveCount(0)
  await expect(title).toBeVisible()
  await expect(page.locator('.scrollIndicator')).toBeHidden()
})

for (const width of [1280, 390]) {
  test(
    'closing prepaints, shows real icon pixels and finishes after reversal at ' + width,
    async ({ page }) => {
      const height = 880
      await page.setViewportSize({ width, height })
      await page.addInitScript(() => {
        let minimum = 1
        const sample = () => {
          const gate = document.querySelector('.introGate')
          const ratio = (gate?.getBoundingClientRect().width ?? 0) / innerWidth
          if (ratio) minimum = Math.min(minimum, ratio)
          if (document.querySelector('.intro[hidden]')) return
          requestAnimationFrame(sample)
        }
        Object.assign(window, { introScale: () => minimum })
        requestAnimationFrame(sample)
      })
      await page.goto('./')
      await expect(page.locator('.intro')).toBeHidden()
      expect(await page.evaluate(() => Reflect.get(window, 'introScale')())).toBeCloseTo(0.9)
      const heading = page.locator('.closing h2')
      const art = page.locator('.closingArt')
      const place = (top: number) =>
        page.locator('.closingTrack').evaluate((el, y) => {
          scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' })
        }, top)
      await expect(art.locator('canvas')).toHaveCount(0)
      await expect(art.locator('svg, img')).toHaveCount(0)
      // Keep scrolling while the canvas mounts. A debounced first measurement
      // used to postpone the first mesh draw until smooth scrolling ended.
      await place(height * 2.1)
      const prepared = await art.evaluate(async (el) => {
        const start = performance.now()
        while (performance.now() - start < 5000 && el.getBoundingClientRect().top > innerHeight) {
          scrollBy({ top: 1, behavior: 'instant' })
          await new Promise(requestAnimationFrame)
          if (el.querySelector('canvas[data-painted]')) return true
        }
        return false
      })
      expect(prepared).toBe(true)
      await expect(art).toHaveAttribute('data-active', 'false')

      await heading.evaluate((el) => {
        const sides = new Set<number>()
        const tracker = new MutationObserver(() => {
          for (const word of el.querySelectorAll<HTMLElement>('i')) {
            const offset = new DOMMatrixReadOnly(getComputedStyle(word).transform).m41
            if (offset && parseFloat(word.style.opacity) > 0) sides.add(Math.sign(offset))
          }
          if (sides.size === 2) tracker.disconnect()
        })
        tracker.observe(el, { attributes: true, subtree: true, attributeFilter: ['style'] })
        Reflect.set(window, 'wordSides', sides)
      })

      // Both side strips are clear of navigation, text, and the footer. Two
      // screenshots must contain real ink and show the moving medallions.
      await place(95)
      await expect(art).toHaveAttribute('data-active', 'true')
      const rails = async () => {
        const box = (await art.boundingBox())!
        const h = Math.floor(Math.min(box.height - 4, height - box.y - 4))
        const strip = Math.floor(width * 0.16)
        const frame = await page.screenshot()
        const data = await Promise.all(
          [0, width - strip].map((left) =>
            sharp(frame)
              .extract({ left, top: Math.ceil(box.y) + 2, width: strip, height: h })
              .greyscale()
              .raw()
              .toBuffer(),
          ),
        )
        return Buffer.concat(data)
      }
      const first = await rails()
      expect(first.filter((v) => v < 155).length).toBeGreaterThan(250)
      await page.mouse.wheel(0, -95)
      await expect.poll(() => page.evaluate(() => Reflect.get(window, 'wordSides').size)).toBe(2)
      await expect
        .poll(() =>
          heading.evaluate((el) =>
            Array.from(el.querySelectorAll<HTMLElement>('i, span')).every(
              (word) => !word.style.transform && getComputedStyle(word).opacity === '1',
            ),
          ),
        )
        .toBe(true)
      await expect(heading).toHaveCSS('transform', 'none')
      await expect(heading).toHaveCSS('opacity', '1')
      // Re-enter from above. The centered heading stays fixed as its
      // words approach the reader's plane over multiple wheel steps.
      await place(height * 1.2)
      const opacity = () =>
        heading
          .locator('i')
          .evaluateAll(
            (words) =>
              words.reduce((sum, word) => sum + Number(getComputedStyle(word).opacity), 0) / words.length,
          )
      await expect.poll(opacity).toBe(0)
      await place(-15)
      await expect.poll(opacity).toBeGreaterThan(0.15)
      expect(await opacity()).toBeLessThan(0.8)
      const center = (await heading.boundingBox())!.y
      await page.mouse.wheel(0, height * 0.56)
      await expect.poll(opacity).toBeGreaterThan(0.83)
      expect((await heading.boundingBox())!.y).toBeCloseTo(center, 0)
      await expect.poll(opacity).toBe(1)
      await expect(heading).toHaveCSS('clip-path', 'none')
      await expect(heading.locator('canvas.waveInk')).toBeInViewport()
      await expect(heading).toBeInViewport({ ratio: 1 })
      const second = await rails()
      expect(second.filter((v, i) => v < 155 && first[i] > 210).length).toBeGreaterThan(180)
      // Stop near the original scrub start. Reversing must not re-mask any line.
      await heading.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.87))
      await page.waitForTimeout(250)
      await expect(heading).toHaveCSS('clip-path', 'none')
      await expect(heading).toHaveCSS('transform', 'none')
      await expect(heading).toHaveCSS('opacity', '1')
    },
  )
}
