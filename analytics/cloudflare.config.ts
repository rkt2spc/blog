import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'blog-analytics',
    entrypoint,
    compatibilityDate: '2026-12-17',
    domains: ['analytics.rkt2spc.com'],
    env: {
      // Reads the numbers of Cloudflare Web Analytics, without an API token
      ANALYTICS: bindings.analyticsSql({ dev: { remote: true } }),
      BLOG: bindings.worker({ worker: 'blog', dev: { remote: true } }),
      // For each IP address. Any number works as the namespace, if no other Worker uses it.
      RATE_LIMIT: bindings.rateLimit({ namespace: '40712', simple: { limit: 60, period: 60 } }),
    },
    // Only errors. The logs and traces of each request would store details about visitors, such as
    // their IP address.
    observability: { logs: { enabled: true, invocationLogs: false }, traces: { enabled: false } },
    // Gives every pull request its own preview address, which shows the real numbers
    previewUrls: true,
  },
})
