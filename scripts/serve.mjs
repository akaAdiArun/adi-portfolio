import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import config from '../next.config.mjs'

const root = resolve('out')
const base = config.basePath
const port = Number(process.env.PORT || 4173)
const mime = {
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8',
  '.pdf': 'application/pdf',
}
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if ((path === '/' && base) || path === base) {
      res.writeHead(302, { location: base + '/' }).end()
      return
    }
    if (!path.startsWith(base + '/')) throw Error()
    const file = resolve(root, path.substring(base.length + 1) + (path.endsWith('/') ? 'index.html' : ''))
    if (!file.startsWith(root + sep)) throw Error()
    const data = await readFile(file)
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(data)
  } catch {
    const page = await readFile(resolve(root, '404.html')).catch(() => Buffer.from('Page not found'))
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + base + '/'))
