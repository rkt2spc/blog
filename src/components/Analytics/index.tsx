'use client'

import { useEffect } from 'react'
import { siteMetadata } from '@/data'

/**
 * Loads Cloudflare Web Analytics, which counts each page that someone opens.
 * The numbers are at https://analytics.rkt2spc.com.
 */
export default function Analytics() {
  useEffect(() => {
    // Leaves out previews, local development, automated browsers and the people who pressed
    // "Don't count my visits" on the dashboard
    const isCounted =
      window.location.origin === siteMetadata.host &&
      !navigator.webdriver &&
      !document.cookie.includes('skip_analytics=1')
    if (!isCounted) return

    const script = document.createElement('script')
    script.type = 'module'
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js'
    script.dataset.cfBeacon = JSON.stringify({ token: siteMetadata.webAnalyticsToken })
    document.head.append(script)
  }, [])

  return null
}
