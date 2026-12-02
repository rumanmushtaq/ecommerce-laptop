import type { NextConfig } from 'next'

const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '')

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three.js ships modern ESM; let Next compile it alongside our code
  transpilePackages: ['three'],
  images: { unoptimized: true },
  // The storefront talks to the Noctis API through its own origin so auth cookies stay first-party.
  // `fallback` rewrites run only after every page and route handler, so the dev-only /api/save-render keeps working.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: '/api/:path*', destination: `${API_URL}/:path*` }],
    }
  },
}

export default nextConfig
