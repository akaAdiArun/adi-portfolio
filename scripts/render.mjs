// Bake same-scene fallbacks and a social card from our running site.
import { chromium } from 'playwright'
import sharp from 'sharp'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1420, height: 830 }, deviceScaleFactor: 1.5 })
try {
  await page.goto(process.env.RENDER_URL || 'http://127.0.0.1:3050/adi-portfolio/')
  await page.waitForSelector('[data-ready=true]')
  await page.waitForSelector('.intro', { state: 'hidden' })
  await page.waitForTimeout(1300)
  await page.addStyleTag({
    content: '.windows, body::after{display:none!important}.stage{border-radius:0!important}',
  })
  for (const small of [false, true]) {
    if (small) {
      await page.setViewportSize({ width: 470, height: 935 })
      await page.waitForTimeout(1300)
    }
    const png = await page.locator('.field canvas').screenshot()
    await sharp(png)
      .webp({ quality: 90 })
      .toFile(small ? 'public/mobile.webp' : 'public/field.webp')
  }
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.addStyleTag({
    content: `
    .menu,.touch,.heroBar,.available,.copy p,main>.wrap:not(.hero),footer,.intro {display:none!important}
    .hero {height:520px}
    .hero h1 {font-size:140px}
    .copy{padding:0 0 35px}
    .stage{border-radius:16px}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.still').evaluate((image) => image.decode())
  await page.screenshot({ path: 'public/social.png', scale: 'css' })
} finally {
  await browser.close()
}
