export const BLOG_URL = new URL('https://rkt2spc.com')

/** Asks the blog whether it has a page at exactly this path. */
export async function hasPage(path: string, env: Env): Promise<boolean> {
  const { ok, headers } = await env.BLOG.fetch(new URL(path, BLOG_URL), {
    method: 'HEAD',
    redirect: 'manual', // `/about/` and `/about.html` lead to `/about`, but aren't pages themselves
  })
  return ok && !!headers.get('content-type')?.startsWith('text/html')
}
