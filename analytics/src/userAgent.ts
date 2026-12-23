// The first match wins. The order matters, because most browsers also claim to be Chrome or Safari.
const BROWSERS: [string, RegExp][] = [
  ['Edge', /Edg(e|A|iOS)?\//],
  ['Opera', /OPR\//],
  ['Samsung Internet', /SamsungBrowser\//],
  ['Firefox', /(Firefox|FxiOS)\//],
  ['Chrome', /(Chrome|CriOS)\//],
  ['Safari', /Safari\//],
]

// iPhones and iPads also mention Mac OS X, and Android phones also mention Linux
const SYSTEMS: [string, RegExp][] = [
  ['iOS', /iPhone|iPad|iPod/],
  ['Android', /Android/],
  ['Windows', /Windows/],
  ['macOS', /Mac OS X/],
  ['ChromeOS', /CrOS/],
  ['Linux', /Linux/],
]

const DEVICES: [string, RegExp][] = [
  ['Tablet', /iPad|Android(?!.*Mobile)/],
  ['Phone', /Mobi/],
]

export function parseUserAgent(userAgent: string) {
  const find = (options: [string, RegExp][]) =>
    options.find(([, pattern]) => pattern.test(userAgent))?.[0]

  return {
    browser: find(BROWSERS) ?? 'Other',
    os: find(SYSTEMS) ?? 'Other',
    device: find(DEVICES) ?? 'Computer',
  }
}
