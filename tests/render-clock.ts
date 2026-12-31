import type { Page } from '@playwright/test'

// The software renderer on hosted runners can take longer than the entire
// lifetime of the ink to capture a screenshot. Step the browser's frame
// clock between real mouse events and hold it still during pixel readback.
export async function installRenderClock(page: Page) {
  await page.clock.install()
  await page.addInitScript(() => {
    // Playwright controls performance.now and rAF, but not DocumentTimeline.
    // Keep both sources on the same clock for the shared shader/DOM palette.
    Object.defineProperty(document.timeline, 'currentTime', { get: () => performance.now() })
    window.addEventListener('intro-end', () => Object.assign(window, { revealed: performance.now() }))
  })
}

export async function freezeFrames(page: Page) {
  // pauseAt accepts an absolute time. Leave room for the driver round trip
  // through a busy renderer. This is a virtual jump with no real-time wait.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 4000))
}

export async function paletteFrame(page: Page, time: number) {
  const elapsed = await page.evaluate(() => performance.now() - Reflect.get(window, 'revealed'))
  if (time > elapsed + 64) await page.clock.fastForward(Math.floor(time - elapsed - 64))
  await page.clock.runFor(64)
}

export async function stroke(page: Page, start: [number, number], end: [number, number], steps: number) {
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    await page.mouse.move(start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t)
    await page.clock.runFor(16)
  }
}

export async function settleInk(page: Page) {
  await page.clock.fastForward(1700)
  await page.clock.runFor(32)
}
