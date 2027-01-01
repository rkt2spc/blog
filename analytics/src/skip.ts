import { BLOG_URL } from './blog.ts'

const COOKIE = 'skip_analytics=1'
const COOKIE_DAYS = 400 // the longest that browsers allow

/** Whether visits from this browser aren't counted */
export function isSkipped(request: Request): boolean {
  return request.headers.get('cookie')?.includes(COOKIE) ?? false
}

/** For the whole domain and without `HttpOnly`, so that the blog's own code can read it */
export function getSkipCookie(days = COOKIE_DAYS): string {
  const maxAge = days * 24 * 60 * 60
  return `${COOKIE}; Domain=${BLOG_URL.host}; Path=/; Max-Age=${maxAge}; Secure; SameSite=Lax`
}

/** Handles the button on the dashboard that stops counting a browser, or starts again. */
export function changeSkipping(request: Request): Response {
  return new Response(null, {
    status: 303,
    headers: {
      Location: request.url,
      'Set-Cookie': isSkipped(request) ? getSkipCookie(0) : getSkipCookie(),
    },
  })
}
