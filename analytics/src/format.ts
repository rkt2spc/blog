export function formatNumber(value: number) {
  return value.toLocaleString('en')
}

/** For example `1 visitor` or `1,200 visitors` */
export function formatCount(count: number, noun: string) {
  return `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}
