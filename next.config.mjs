import { fileURLToPath } from 'node:url'

const basePath = process.env.PORTFOLIO_BASE ?? '/adi-portfolio'

/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  trailingSlash: true,
  basePath,
  env: { NEXT_PUBLIC_BASE: basePath },
  images: { unoptimized: true },
  devIndicators: false,
  reactStrictMode: true,
  poweredByHeader: false,
  webpack(config, { isServer }) {
    if (!isServer) {
      config.experiments.asyncWebAssembly = true
      config.output.environment = { ...config.output.environment, asyncFunction: true }
      config.output.webassemblyModuleFilename = 'static/wasm/[modulehash].wasm'
      config.resolve.alias['@dimforge/rapier3d-compat$'] = fileURLToPath(
        new URL('./src/physics.mjs', import.meta.url),
      )
    }
    return config
  },
}

export default config
