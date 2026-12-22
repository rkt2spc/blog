'use client'

import { useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'

import DarkThemeIcon from './dark.svg'
import LightThemeIcon from './light.svg'

const subscribe = () => () => {}

export default function ThemeSwitch() {
  const { theme, setTheme, resolvedTheme } = useTheme()

  // The theme is only known in the browser, so this stays false until hydration is done
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )

  return (
    <button
      aria-label="Toggle Dark Mode"
      type="button"
      className="h-8 w-8 rounded-sm p-1"
      onClick={() => setTheme(theme === 'dark' || resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      {mounted && (theme === 'dark' || resolvedTheme === 'dark') ? (
        <DarkThemeIcon />
      ) : (
        <LightThemeIcon />
      )}
    </button>
  )
}
