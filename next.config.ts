import type { NextConfig } from 'next'

const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '')

/** No framing (clickjacking), no MIME sniffing, no full URLs in Referer, no camera/mic/location. */
const securityHeaders = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
]

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // next dev would otherwise write an AGENTS.md into the repo on every start
  agentRules: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  // three.js ships modern ESM; let Next compile it alongside our code
  transpilePackages: ['three'],
  images: { unoptimized: true },
  // The storefront talks to the Noctis API through its own origin so auth cookies stay first-party.
  // `fallback` rewrites run only after every page and route handler, so the dev-only /api/save-render keeps working.
  async rewrites() {
    return {
      // api.<domain> points at this project too: everything on it goes straight to the API
      beforeFiles: [{ source: '/:path*', has: [{ type: 'host', value: 'api\\..+' }], destination: `${API_URL}/:path*` }],
      afterFiles: [],
      fallback: [{ source: '/api/:path*', destination: `${API_URL}/:path*` }],
    }
  },
}

export default nextConfig
