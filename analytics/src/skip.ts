import { BLOG_URL } from './blog.ts'

const COOKIE = 'skip_analytics=1'
const COOKIE_DAYS = 400 // the longest that browsers allow

/** Whether visits from this browser aren't counted */
export function isSkipped(request: Request): boolean {
  return request.headers.get('cookie')?.includes(COOKIE) ?? false
}

/** Handles the button on the dashboard that stops counting a browser, or starts again. */
export function changeSkipping(request: Request): Response {
  const maxAge = isSkipped(request) ? 0 : COOKIE_DAYS * 24 * 60 * 60

  return new Response(null, {
    status: 303,
    headers: {
      Location: request.url,
      // For the whole domain, so that the blog's page views include it
      'Set-Cookie': `${COOKIE}; Domain=${BLOG_URL.host}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`,
    },
  })
}
