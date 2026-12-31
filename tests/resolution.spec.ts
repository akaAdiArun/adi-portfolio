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
          if (pixels[n] < 115) dark++
          if (pixels[n + 2] - pixels[n] > 35) fringe++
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
      await expect.poll(() => sample('idle')).toEqual({ core: 0, rim: 0 })
    })
  })
}
