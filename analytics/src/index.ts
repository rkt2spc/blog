import { showDashboard } from './dashboard.tsx'
import { recordView } from './record.ts'
import { changeSkipping } from './skip.ts'

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)

    switch (pathname) {
      case '/api/view':
        return recordView(request, env, ctx)
      case '/':
        return request.method === 'POST'
          ? changeSkipping(request)
          : showDashboard(request, env, ctx)
      case '/robots.txt':
        // Every number on the dashboard links to more numbers, so crawlers would never finish
        return new Response('User-agent: *\nDisallow: /?\n')
      default:
        return new Response('Not found', { status: 404 })
    }
  },
} satisfies ExportedHandler<Env>
