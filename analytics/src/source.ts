// Sites that send visitors from several addresses, shown under one name
const KNOWN_SITES: [string, RegExp][] = [
  ['Google', /^(.+\.)?google(\.[a-z]{2,3}){1,2}$/],
  ['Bing', /^(.+\.)?bing\.com$/],
  ['DuckDuckGo', /^(.+\.)?duckduckgo\.com$/],
  ['Facebook', /^(.+\.)?facebook\.com$/],
  ['Hacker News', /^news\.ycombinator\.com$/],
  ['LinkedIn', /^((.+\.)?linkedin\.com|lnkd\.in)$/],
  ['Reddit', /^(.+\.)?reddit\.com$/],
  ['X', /^((.+\.)?twitter\.com|x\.com|t\.co)$/],
]

/** A host or a short name. Other text could be anything, and the dashboard is public. */
const VALID_SOURCE = /^[\w.-]{1,100}$/

/**
 * Tidies up what the blog says about where a visitor came from: the name in a tagged link
 * (`?utm_source=newsletter`), or the host of the site with the link.
 *
 * Returns `''` if the source is unknown, and `null` if the visitor came from the blog itself.
 */
export function parseSource(source: string, blogHost: string): string | null {
  const host = source
    .trim()
    .toLowerCase()
    .replace(/^www\./, '')

  if (host === blogHost) return null
  if (!VALID_SOURCE.test(host)) return ''

  return KNOWN_SITES.find(([, pattern]) => pattern.test(host))?.[0] ?? host
}
