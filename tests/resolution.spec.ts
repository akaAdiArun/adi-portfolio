import { test, expect } from '@playwright/test'
import { installRenderClock, freezeFrames, stroke, settleInk } from './render-clock'
import sharp from 'sharp'

for (const dpr of [1, 2]) {
  test.describe('Fluid at DPR ' + dpr, () => {
    test.use({ viewport: { width: 1449, height: 771 }, deviceScaleFactor: dpr })
    test('separate display and solver sizes, movement, decay and resize', async ({ page }) => {
      await installRenderClock(page)
      await page.goto('./projects/particles/')
      await expect(page.locator('.intro')).toHaveAttribute('data-outcome', 'complete')
      const dimensions = () =>
        page.locator('.fluid').evaluateAll((els) =>
          els.map((el) => {
            const c = el as HTMLCanvasElement
            return [c.width, c.height]
          }),
        )
      const size = dpr === 1 ? [1449, 771] : [1811, 964]
      await expect.poll(dimensions).toEqual([size, size])
      await expect(page.locator('.fluid').first()).toHaveAttribute('data-grid', '406x216')
      await page.addStyleTag({
        content: 'body::before{content:"";position:fixed;inset:0;background:#f6f6f3;z-index:14}',
      })
      const sample = async (name: string) => {
        const png = await page.screenshot({
          clip: { x: 450, y: 245, width: 600, height: 300 },
          path: test.info().outputPath(name + '.png'),
        })
        const pixels = await sharp(png).removeAlpha().raw().toBuffer()
        let dark = 0,
          fringe = 0
        for (let n = 0; n < pixels.length; n += 3) {
          // Both palette endpoints have the same neutral inversion core.
          if (Math.max(pixels[n], pixels[n + 1], pixels[n + 2]) < 115) dark++
          if (Math.abs(pixels[n + 2] - pixels[n]) > 35) fringe++
        }
        return { core: dark / (600 * dpr * dpr), rim: fringe / (600 * dpr * dpr) }
      }
      await freezeFrames(page)
      await stroke(page, [180, 265], [1050, 475], 14)
      const active = await sample('moving')
      expect(active.core).toBeGreaterThan(2)
      expect(active.core).toBeLessThan(26)
      expect(active.rim).toBeGreaterThan(2)
      await page.clock.runFor(144)
      const fading = await sample('dispersing')
      expect(fading.core).toBeLessThan(active.core)
      await page.setViewportSize({ width: 1060, height: 680 })
      const resized = dpr === 1 ? [1060, 680] : [1325, 850]
      await expect.poll(dimensions).toEqual([resized, resized])
      await expect(page.locator('.fluid').first()).toHaveAttribute('data-grid', '297x190')
      await stroke(page, [620, 391], [866, 389], 35)
      const slow = await sample('slow')
      expect(slow.rim).toBeGreaterThan(0.25)
      await settleInk(page)
      const idle = await sample('idle')
      expect(idle.core).toBeGreaterThan(0.14)
      expect(idle.core).toBeLessThan(0.4)
      expect(idle.rim).toBeGreaterThan(0.04)
      // The wake clears completely while the small tip stays at the pointer.
      await page.clock.fastForward(2500)
      // Advance real animation frames after jumping the test clock so
      // the resting GSAP ticker can present its new silhouette.
      await page.clock.runFor(128)
      const still = await sample('still')
      expect(still.core).toBeCloseTo(idle.core, 1)
      expect(still.rim).toBeGreaterThan(0.04)
      const initial = await sharp(test.info().outputPath('idle.png')).removeAlpha().raw().toBuffer()
      const pixels = await sharp(test.info().outputPath('still.png')).removeAlpha().raw().toBuffer()
      let radius = 0
      let changed = 0
      const dark = (frame: Buffer, i: number) => Math.max(frame[i], frame[i + 1], frame[i + 2]) < 115
      for (let i = 0; i < pixels.length; i += 3) {
        // Track the neutral silhouette independently of the blue/red rim.
        if (dark(initial, i) !== dark(pixels, i)) changed++
        if (pixels[i] > 210 && pixels[i + 2] > 210) continue
        const x = 450 + ((i / 3) % (600 * dpr)) / dpr
        const y = 245 + Math.floor(i / 3 / (600 * dpr)) / dpr
        radius = Math.max(radius, Math.hypot(x - 866, y - 389))
      }
      expect(changed / (dpr * dpr)).toBeGreaterThan(4)
      expect(radius).toBeGreaterThan(9)
      expect(radius).toBeLessThan(14)
      // A single move after a pause should draw from the resting tip,
      // without stranding a separate blob at the previous position.
      await page.mouse.move(810, 389)
      await page.clock.runFor(16)
      const bridge = await page.screenshot({ clip: { x: 819, y: 388, width: 39, height: 2 } })
      const line = await sharp(bridge).greyscale().raw().toBuffer()
      expect(Math.max(...line)).toBeLessThan(200)
      await page.mouse.move(-10, -10)
      await expect.poll(() => sample('exit')).toEqual({ core: 0, rim: 0 })
    })
  })
}

test.describe('Atmosphere at DPR 2', () => {
  test.use({ viewport: { width: 1265, height: 820 }, deviceScaleFactor: 2 })
  test('text and contact keep display-pixel detail through wheel scrolling and resize', async ({ page }) => {
    await page.route('https://get.geojs.io/v1/ip/geo.json', (route) => route.fulfill({ json: {} }))
    await page.goto('./')
    await expect(page.locator('.intro')).toBeHidden()
    const ink = page.locator('.copy canvas.waveInk')
    await expect(ink).toHaveCount(3)
    const native = (selector: string) =>
      page.locator(selector).evaluateAll(
        (elements: HTMLCanvasElement[]) =>
          elements.length > 0 &&
          elements.every((canvas) => {
            const box = canvas.getBoundingClientRect()
            return (
              canvas.width ===
                Math.round(box.right * devicePixelRatio) - Math.round(box.left * devicePixelRatio) &&
              canvas.height ===
                Math.round(box.bottom * devicePixelRatio) - Math.round(box.top * devicePixelRatio)
            )
          }),
      )
    await expect.poll(() => native('.copy canvas.waveInk')).toBe(true)
    await page.locator('.touch').click()
    const sky = page.locator('footer .waveSky')
    await expect(sky).toBeInViewport()
    await expect.poll(() => native('footer .waveSky')).toBe(true)
    const fromEnd = () => page.evaluate(() => document.documentElement.scrollHeight - scrollY - innerHeight)
    await expect.poll(fromEnd).toBeLessThan(2)
    await page.mouse.wheel(0, -240)
    await expect.poll(fromEnd).toBeGreaterThan(80)
    await page.mouse.wheel(0, 300)
    await expect.poll(fromEnd).toBeLessThan(2)

    // In a clear patch of charcoal, adjacent pixels should show almost as
    // much variation as pixels four apart. Magnified noise loses that detail.
    const box = (await sky.boundingBox())!
    const image = await page.screenshot({
      scale: 'device',
      clip: { x: 1000, y: Math.round(box.y + box.height * 0.54), width: 100, height: 40 },
    })
    const { data, info } = await sharp(image).greyscale().raw().toBuffer({ resolveWithObject: true })
    const variation = (step: number) => {
      let total = 0
      for (let i = 0; i < data.length; i++) {
        if (i % info.width < step) continue
        total += (data[i] - data[i - step]) ** 2
      }
      return Math.sqrt(total / ((info.width - step) * info.height))
    }
    expect(variation(1)).toBeGreaterThan(2)
    expect(variation(1) / variation(4)).toBeGreaterThan(0.75)
    await page.setViewportSize({ width: 960, height: 720 })
    await page.locator('footer').scrollIntoViewIfNeeded()
    await expect.poll(() => native('footer .waveSky')).toBe(true)
  })
})
