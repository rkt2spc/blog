import { defineConfig } from 'cf/config'

// The blog has no server code: Cloudflare serves the files that `npm run build:cloudflare` writes
// to out/, with the response headers from public/_headers.
export default defineConfig({
  worker: {
    name: 'blog',
    compatibilityDate: '2026-12-17',
    assets: {
      // Unknown addresses get 404.html
      notFoundHandling: '404-page',
    },
    images: {
      // Used by src/lib/image/cloudflareLoader.ts
      urlTransformations: { enabled: true },
    },
    // Gives every pull request its own preview address
    previewUrls: true,
  },
})
