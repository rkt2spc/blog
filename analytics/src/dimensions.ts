/**
 * The lists on the dashboard. Each one shows a piece of SQL, based on the columns that Cloudflare
 * has for a page view.
 */
export const DIMENSIONS = {
  path: { title: 'Pages', sql: 'requestPath' },
  source: {
    title: 'Sources',
    // The site with the link that someone followed
    sql: rename(
      'refererHost',
      {
        Google: ['google.%', '%.google.%'],
        Bing: ['bing.com', '%.bing.com'],
        DuckDuckGo: ['duckduckgo.com', '%.duckduckgo.com'],
        Facebook: ['facebook.com', '%.facebook.com'],
        'Hacker News': ['news.ycombinator.com'],
        LinkedIn: ['linkedin.com', '%.linkedin.com', 'lnkd.in'],
        Reddit: ['reddit.com', '%.reddit.com'],
        X: ['x.com', 't.co', 'twitter.com', '%.twitter.com'],
      },
      "if(startsWith(refererHost, 'www.'), substring(refererHost, 5), refererHost)"
    ),
  },
  country: { title: 'Countries', sql: 'clientCountryCode' },
  browser: {
    title: 'Browsers',
    sql: rename('userAgentBrowser', {
      Chrome: ['ChromeMobile'],
      Firefox: ['FirefoxMobile'],
      Safari: ['MobileSafari'],
      'Samsung Internet': ['SamsungInternet'],
      'Other Chromium': ['ChromeDerivative'],
    }),
  },
  os: { title: 'Systems', sql: rename('userAgentOs', { macOS: ['MacOSX'] }) },
  device: {
    title: 'Devices',
    sql: rename('deviceType', { Computer: ['desktop'], Phone: ['mobile'], Tablet: ['tablet'] }),
  },
}

export type Dimension = keyof typeof DIMENSIONS

/** SQL that shows some values under another name. In the patterns, `%` stands for any text. */
function rename(column: string, names: Record<string, string[]>, otherwise = column) {
  const cases = Object.entries(names).map(([name, patterns]) => {
    const conditions = patterns.map((pattern) => `${column} LIKE '${pattern}'`)
    return `WHEN ${conditions.join(' OR ')} THEN '${name}'`
  })
  return `CASE ${cases.join(' ')} ELSE ${otherwise} END`
}
