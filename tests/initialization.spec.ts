import { test, expect, type Page } from '@playwright/test'
import { createServer, get } from 'node:http'
import { observeScene, reportScene } from '../src/components/sceneReadiness'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const phases: string[] = []
    Object.assign(window, { phases })
    function record() {
      const intro = document.querySelector<HTMLElement>('.intro')
      if (!intro) return
      const phase = intro.hidden ? 'hidden' : intro.dataset.phase
      if (phase && phase !== phases.at(-1)) {
        phases.push(phase === 'loaded' ? intro.querySelector('.number')!.textContent! : phase)
      }
    }
    new MutationObserver(record).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-phase', 'hidden'],
    })
  })
})

async function completed(page: Page) {
  const intro = page.locator('.intro')
  await expect(intro).toHaveAttribute('data-outcome', 'complete')
  await expect(intro).toBeHidden()
  expect(await page.evaluate(() => Reflect.get(window, 'phases'))).toEqual([
    'name',
    '100%',
    'greeting',
    'frame',
    'reveal',
    'hidden',
  ])
  await expect(page.locator('#top')).not.toHaveAttribute('inert', '')
  await expect(page.locator('html')).not.toHaveClass(/initializing|revealing/)
}

test('early scene reports are replayed once and cleanup detaches observers', () => {
  reportScene('modules')
  reportScene('modules')
  const seen: string[] = []
  const scope = new AbortController()
  observeScene((step) => seen.push(step), scope.signal)
  reportScene('physics')
  scope.abort()
  reportScene('frame')
  expect(seen).toEqual(['modules', 'physics'])
})

test('full phase order across warm reloads and cache-bypassing Chrome reloads', async ({ page, baseURL }) => {
  // The preview sends no-store. Reuse its exact exported bytes through a
  // local test-only cache policy, and verify cache hits in Resource Timing.
  const source = new URL(baseURL!)
  const server = createServer((req, res) => {
    const path = req.url!
    get({ hostname: source.hostname, port: source.port, path }, (upstream) => {
      res.writeHead(upstream.statusCode!, {
        ...upstream.headers,
        'cache-control': path.includes('/_next/static/') ? 'public, max-age=3600, immutable' : 'no-store',
      })
      upstream.pipe(res)
    }).on('error', () => res.writeHead(502).end())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing local preview port')
    const cached = new URL(source)
    cached.port = String(address.port)
    const session = await page.context().newCDPSession(page)
    await page.goto(cached.href)
    await completed(page)
    await session.send('Network.enable')
    for (const hard of [false, false, true, true]) {
      // Page.reload alone can still serve chunks requested after load from
      // memory. Keep the network cache disabled through late scene imports.
      await session.send('Network.setCacheDisabled', { cacheDisabled: hard })
      if (hard)
        await Promise.all([
          page.waitForEvent('domcontentloaded'),
          session.send('Page.reload', { ignoreCache: true }),
        ])
      else await page.reload({ waitUntil: 'domcontentloaded' })
      await completed(page)
      const stats = await page.evaluate(() => {
        const resources = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(
          (e) => e.name.includes('/_next/static/') && e.decodedBodySize > 0,
        )
        return { count: resources.length, cached: resources.filter((e) => !e.transferSize).length }
      })
      console.log(hard ? 'hard' : 'normal', stats)
      expect(stats.count).toBeGreaterThan(2)
      if (!hard) expect(stats.cached).toBeGreaterThan(0)
      else expect(stats.cached).toBe(0)
    }
  } finally {
    server.close()
    server.closeAllConnections()
  }
})

for (const path of ['./?entry=1#work', './projects/particles/']) {
  test('deep entry and refresh keep their destination ' + path, async ({ page }) => {
    await page.goto(path)
    for (let i = 0; i < 2; i++) {
      if (i) await page.reload()
      await completed(page)
      await expect(page.locator('.intro')).toHaveAttribute('data-readiness', 'document')
      if (path.includes('#work')) {
        await expect(page.locator('#work h2')).toBeInViewport()
        await expect(page).toHaveURL(/#work$/)
      } else {
        await expect(page.locator('article h1')).toBeInViewport()
        await expect(page.locator('.field')).toHaveCount(0)
        await expect(page.locator('.study .pill.blue')).toHaveAttribute(
          'href',
          'https://particles-club.pages.dev/',
        )
      }
    }
    const y = await page.evaluate(() => scrollY)
    await page.mouse.wheel(0, 375)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y + 220)
  })
}

test('a delayed physics module releases to the poster and still plays the entire reveal', async ({
  page,
}) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let intercepted = false
  await page.route('**/*.wasm', async (route) => {
    intercepted = true
    await gate
    await route.continue()
  })
  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' })
    await completed(page)
    expect(intercepted).toBe(true)
    await expect(page.locator('.intro')).toHaveAttribute('data-readiness', 'fallback')
    await expect(page.locator('.still')).toHaveCSS('opacity', '1')
  } finally {
    release()
  }
  await expect(page.locator('[data-ready=true]')).toBeVisible()
  await completed(page)
})

test('startup URL reconciliation cannot dismiss a running intro', async ({ page }) => {
  await page.goto('./?ref=reload')
  await expect(page.locator('.intro')).toHaveAttribute('data-phase', 'greeting')
  await page.evaluate(async () => {
    const router = Reflect.get(window, 'next').router
    await router.replace('/?ref=updated', undefined, { shallow: true, scroll: false })
    await router.replace('/?ref=updated#top', undefined, { scroll: false })
  })
  await completed(page)
})
