import type { ImageLoaderProps } from 'next/image'

/**
 * Serves images through Cloudflare, which resizes them and picks the best format for the browser.
 * https://developers.cloudflare.com/images/optimization/transformations/url/
 */
export default function cloudflareLoader({ src, width, quality = 75 }: ImageLoaderProps) {
  // Only the blog's own images can be resized, and SVGs don't need it
  if (!src.startsWith('/') || src.endsWith('.svg')) {
    return src
  }

  // `next dev` serves the original file. It warns about loaders that ignore the width, so pass it on.
  if (process.env.NODE_ENV === 'development') {
    return `${src}?width=${width}`
  }

  // onerror=redirect falls back to the original, for example when the free monthly quota runs out
  const options = `width=${width},quality=${quality},format=auto,onerror=redirect`

  return `/cdn-cgi/image/${options}${encodeURI(src)}`
}
