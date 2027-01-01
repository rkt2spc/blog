export function formatNumber(value: number) {
  return value.toLocaleString('en')
}

/** For example `1 visit` or `1,200 visits` */
export function formatCount(count: number, noun: string) {
  return `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}
