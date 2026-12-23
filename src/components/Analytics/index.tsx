'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { siteMetadata } from '@/data'

/** Counts a visit to each page. The numbers are at https://analytics.rkt2spc.com. */
export default function Analytics() {
  const path = usePathname()

  // Stays the same while someone moves around the blog
  const source = useRef<string>(undefined)

  useEffect(() => {
    // Leaves out previews, local development and automated browsers
    if (window.location.origin !== siteMetadata.host || navigator.webdriver) return

    source.current ??= getSource()
    navigator.sendBeacon?.('/api/view', JSON.stringify({ path, source: source.current }))
  }, [path])

  return null
}

/** The name in a tagged link, such as `?utm_source=newsletter`, or the site with the link. */
function getSource() {
  const params = new URLSearchParams(window.location.search)
  const referrer = document.referrer && new URL(document.referrer).hostname
  return params.get('utm_source') ?? params.get('ref') ?? referrer
}
