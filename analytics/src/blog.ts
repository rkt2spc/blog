export const BLOG_URL = new URL('https://rkt2spc.com')

/** Reads the blog's sitemap, to tell whether a page exists. */
export async function getPages(env: Env) {
  const response = await env.BLOG.fetch(new URL('/sitemap.xml', BLOG_URL))
  if (!response.ok) throw new Error(`The sitemap answered with status ${response.status}`)

  const urls = (await response.text()).matchAll(/<loc>(.+?)<\/loc>/g)
  const paths = new Set(Array.from(urls, ([, url]) => new URL(url).pathname))

  // The sitemap has `/blog`, but leaves out `/blog/page/2`
  return { has: (path: string) => paths.has(path.replace(/\/page\/\d+$/, '')) }
}
