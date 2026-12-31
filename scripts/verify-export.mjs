import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const prefix = '/adi-portfolio/'
const routes = ['matchline', 'particles', 'rushboard', 'push-vs-pull']
const assets = [
  '.nojekyll',
  'mark.svg',
  'social.png',
  'field.webp',
  'mobile.webp',
  'adi.webp',
  'matchline.png',
  'rushboard.png',
  'Inter-LICENSE.txt',
  'THIRD-PARTY.txt',
]
const pages = ['index.html', ...routes.map((slug) => 'projects/' + slug + '/index.html')]
const expected = new Set([...assets, ...pages, '404.html', '404/index.html'])
const files = new Set()
for (const entry of await readdir('out', { recursive: true, withFileTypes: true })) {
  const path = relative('out', join(entry.parentPath, entry.name)).split(sep).join('/')
  assert(!entry.isSymbolicLink(), 'Unexpected link ' + path)
  if (entry.name.startsWith('.')) assert.equal(path, '.nojekyll')
  if (!entry.isFile()) continue
  assert(
    expected.has(path) || /^_next\/(static|data)\/.+\.(js|json|woff2|css|wasm)$/.test(path),
    'Unexpected file ' + path,
  )
  files.add(path)
}
for (const path of expected) assert(files.has(path), 'Missing ' + path)
for (const ext of ['wasm', 'woff2', 'css', 'js']) {
  assert(
    [...files].some((path) => path.endsWith('.' + ext)),
    'Missing ' + ext,
  )
}
for (const asset of assets) {
  assert.deepEqual(await readFile(join('out', asset)), await readFile(join('public', asset)), asset)
}
for (const path of pages) {
  const html = await readFile(join('out', path), 'utf8')
  assert.match(html, /<title[^>]*>[^<]+<\/title>/)
  for (const tag of [
    'name="description"',
    'property="og:title"',
    'property="og:site_name" content="Adi Portfolio"',
    'rel="canonical" href="https://akaadiarun.github.io' + prefix + path.slice(0, -10) + '"',
    'property="og:description"',
    'name="twitter:card"',
    'https://akaadiarun.github.io' + prefix + 'social.png',
    'rel="icon" href="' + prefix + 'mark.svg?v=2"',
  ]) {
    assert(html.includes(tag), path + ' missing ' + tag)
  }
  for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
    assert(url.startsWith(prefix), path + ' has an unprefixed link ' + url)
    const file = decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0])
    assert(files.has(!file || file.endsWith('/') ? file + 'index.html' : file), 'Missing local target ' + url)
  }
}
console.log('Verified', files.size, 'exported files including', pages.length, 'pages and all public assets')
