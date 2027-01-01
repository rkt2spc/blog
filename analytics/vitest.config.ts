import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      // The tests have their own numbers and their own blog, so they don't need a Cloudflare account
      remoteBindings: false,
    }),
  ],
})
