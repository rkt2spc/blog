import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        serviceBindings: {
          // Stands in for the blog
          BLOG: ({ url }) => {
            const { pathname } = new URL(url)
            if (pathname === '/about/') return Response.redirect('https://rkt2spc.com/about', 307)

            const type = pathname === '/avatar.png' ? 'image/png' : 'text/html; charset=utf-8'
            const status = pathname === '/not-a-page' ? 404 : 200
            return new Response(null, { status, headers: { 'Content-Type': type } })
          },
        },
      },
    }),
  ],
  test: {
    setupFiles: ['test/setup.ts'],
    provide: { migrations: await readD1Migrations('migrations') },
  },
})
