import { test, expect, type Locator, type Page } from '@playwright/test'
import sharp from 'sharp'
import { profile, projects, skills } from '../src/content'

const home = [
  profile.bio,
  'Selected work.',
  ...projects.map((p) => p.title),
  'Technical skills.',
  ...skills.map((s) => s.title),
  'Background.',
  profile.education,
  ...profile.experience.map((j) => j.role),
  'Career focus',
  "Let's turn good ideas into working software.",
]
const routes = [
  { path: './', names: home },
  ...projects.map((project, i) => ({
    path: './projects/' + project.slug + '/',
    names: [
      project.title + '.',
      ...(project.subtitle ? [project.subtitle] : []),
      ...project.sections.map(([title]) => title),
      projects[(i + 1) % projects.length].title,
    ],
  })),
]

// Control only the document timestamp. Use the real compositor, GSAP,
// shader, font rasterizer and screenshot pipeline for every sample.
async function stamp(page: Page, ms: number) {
  await page.evaluate(async (t) => {
    Object.defineProperty(document.timeline, 'currentTime', { configurable: true, value: t })
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }, ms)
}

async function samples(page: Page, target: Locator, name: string) {
  await expect(target).toHaveAccessibleName(name)
  await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(target.locator('canvas.waveInk')).toHaveCount(1)
  // The section headings grow after entry. Their bounds can appear stable
  // between slow frames before the scrub has caught up to the centered scroll.
  if (await target.evaluate((el) => el.hasAttribute('data-assemble'))) {
    await expect
      .poll(() => target.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a))
      .toBe(1)
  }
  await expect
    .poll(() =>
      target.evaluate((el) => {
        for (let node: Element | null = el; node; node = node.parentElement) {
          if (getComputedStyle(node).opacity !== '1') return false
        }
        return Array.from(el.querySelectorAll('.word, .closing h2 > i, .closing h2 > span')).every(
          (word) => getComputedStyle(word).opacity === '1',
        )
      }),
    )
    .toBe(true)
  // GSAP may round opacity to 1 before the final subpixel translation.
  // Wait for the geometry, including each independently revealed word.
  const positions = () =>
    target.evaluate((el) =>
      [el, ...el.querySelectorAll('.word')].map((node) => node.getBoundingClientRect().toJSON()),
    )
  await expect
    .poll(async () => {
      const before = await positions()
      await page.waitForTimeout(140)
      return JSON.stringify(before) === JSON.stringify(await positions())
    })
    .toBe(true)
  const bounds = (await target.boundingBox())!
  const text = await target.innerText()
  const words = await target.locator('.word').evaluateAll((els) =>
    els.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return { x, y, width, height, text: el.textContent }
    }),
  )
  const clip = {
    x: Math.floor(bounds.x),
    y: Math.floor(bounds.y),
    width: Math.ceil(bounds.x + bounds.width) - Math.floor(bounds.x),
    height: Math.ceil(bounds.y + bounds.height) - Math.floor(bounds.y),
  }
  const shot = async (mask = false) => {
    const png = await page.screenshot({
      clip,
      scale: 'device',
      // Pure black contributes nothing in lighten mode. Keep the blend layer
      // present so the browser rasterizes antialiased letter edges identically.
      style: mask ? '.waveInk { filter:brightness(0) !important }' : '',
    })
    return sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  }
  const { data: mask, info } = await shot(true)
  const frames = []
  // Multiple phases keep even a short word in a dark trough testable.
  for (const t of [1000, 5500, 11000]) {
    await stamp(page, t)
    frames.push((await shot()).data)
  }
  expect(await target.boundingBox()).toEqual(bounds)
  expect(await target.innerText()).toBe(text)
  await expect(target).toHaveAccessibleName(name)
  const dpr = info.width / clip.width
  const parts = words.map((w) => ({ ...w, changed: 0 }))
  let dark = 0,
    moving = 0,
    paper = 0,
    leaks = 0
  for (let i = 0; i < mask.length; i += 3) {
    if (mask[i] > 235 && mask[i + 1] > 235 && mask[i + 2] > 235) {
      paper++
      if (frames.some((frame) => [0, 1, 2].some((k) => Math.abs(frame[i + k] - mask[i + k]) >= 6))) leaks++
    }
    // Use the untextured glyphs as the mask. This excludes the colored
    // punctuation and makes missing letters or dark rectangles detectable.
    if (Math.max(mask[i], mask[i + 1], mask[i + 2]) >= 35) continue
    dark++
    const values = frames.map((frame) => frame[i])
    if (Math.max(...values) - Math.min(...values) < 6) continue
    moving++
    if (!parts.length) continue
    const x = clip.x + ((i / 3) % info.width) / dpr
    const y = clip.y + Math.floor(i / 3 / info.width) / dpr
    for (const word of parts)
      if (x >= word.x && x < word.x + word.width && y >= word.y && y < word.y + word.height) word.changed++
  }
  expect(paper, name).toBeGreaterThan(100)
  expect(leaks, name + ' paper').toBe(0)
  expect(dark, name).toBeGreaterThan(40)
  expect(moving, name + ' interior').toBeGreaterThan(dark * 0.05)
  for (const part of parts) expect(part.changed, 'About word ' + part.text).toBeGreaterThan(1)
}

test('next title and contact sample the same display pixels across scroll and transform at a fixed tick', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./projects/push-vs-pull/')
  await expect(page.locator('.intro')).toBeHidden()
  const title = page.locator('.next h2')
  await title.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }))
  const ink = title.locator('.waveInk')
  const sky = page.locator('footer .waveSky')
  await expect(sky).toBeInViewport()
  await expect(ink).toBeInViewport()
  await stamp(page, 3200)
  const box = (await ink.boundingBox())!
  const x = Math.round(box.x + box.width / 2)
  const y = Math.round((await sky.boundingBox())!.y) + 45
  const sample = (layer: Locator) =>
    layer.evaluate(
      (node: HTMLCanvasElement, { x, y }) => {
        const rect = node.getBoundingClientRect()
        return [
          ...node.getContext('2d')!.getImageData(x - Math.round(rect.x), y - Math.round(rect.y), 24, 12).data,
        ]
      },
      { x, y },
    )
  const original = await sample(sky)
  const delta = async () => {
    const current = await sample(ink)
    return current.reduce((sum, c, i) => sum + Math.abs(c - original[i]), 0) / current.length
  }
  expect(new Set(original).size).toBeGreaterThan(5)
  await page.evaluate(
    (dy) => window.scrollBy({ top: dy, behavior: 'instant' }),
    Math.round(box.y + box.height / 2 - y),
  )
  await expect.poll(delta).toBeLessThan(1)
  await title.evaluate((el) => (el.style.transform = 'translateX(28px)'))
  await stamp(page, 3200)
  expect(await delta()).toBeLessThan(1)
  await expect(sky).toBeInViewport()
  await stamp(page, 8500)
  expect(await delta()).toBeGreaterThan(1)
})

for (const [width, height, dpr] of [
  [1280, 800, 1],
  [390, 844, 2],
]) {
  test.describe('Shared typography ' + width + 'px DPR ' + dpr, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr })
    for (const { path, names } of routes) {
      test(path + ' textured headings, paper and accessible text', async ({ page }) => {
        test.setTimeout(120000)
        await page.route('https://get.geojs.io/**', (r) => r.fulfill({ json: {} }))
        await page.goto(path)
        await expect(page.locator('.intro')).toBeHidden()
        await page.evaluate(() => document.fonts.ready)
        const headings = page.locator('main :is(h1,h2,h3)[data-wave-ink]')
        await expect(headings).toHaveCount(names.length)
        for (const [i, name] of names.entries()) {
          await test.step(name, () => samples(page, headings.nth(i), name))
        }
        await page.locator('footer').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }))
        await expect(page.locator('footer .waveSky')).toBeInViewport()
        await expect(
          page.locator('footer .waveInk,nav .waveInk,figure .waveInk,.bodyCopy .waveInk'),
        ).toHaveCount(0)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(page.locator('.waveInk,.waveSky')).toHaveCount(0)
        for (const [i, name] of names.entries()) await expect(headings.nth(i)).toHaveAccessibleName(name)
      })
    }
  })
}
