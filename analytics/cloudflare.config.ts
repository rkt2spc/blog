import { bindings, defineConfig, triggers } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: 'blog-analytics',
    entrypoint,
    compatibilityDate: '2026-12-17',
    // The dashboard
    domains: ['analytics.rkt2spc.com'],
    // Where the blog reports page views. It's on the blog's own address, so browsers don't treat it
    // as a third party. Cloudflare doesn't accept triggers for previews.
    triggers: isPreview
      ? []
      : [triggers.fetch({ pattern: 'rkt2spc.com/api/view', zone: 'rkt2spc.com' })],
    env: {
      DB: bindings.d1({ id: 'a72f192d-bb64-43a4-9385-1c03d81bce78' }),
      BLOG: bindings.worker({ worker: 'blog' }),
      // For each IP address. Any number works as the namespace, if no other Worker uses it.
      RATE_LIMIT: bindings.rateLimit({ namespace: '40712', simple: { limit: 60, period: 60 } }),
    },
    // Only errors. The logs and traces of each request would store details about visitors, such as
    // their IP address.
    observability: { logs: { enabled: true, invocationLogs: false }, traces: { enabled: false } },
    // Gives every pull request its own preview address, which shows the real numbers
    previewUrls: true,
  },
}))
