import { useEffect, useState } from 'react'

const themeQuery = '(prefers-color-scheme: dark)'
const themeStorageKey = 'seatrelay-theme'
const themeEventName = 'seatrelay-theme-change'
export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'
let inMemoryPreference: ThemePreference | undefined

export function getThemePreference(): ThemePreference {
  if (inMemoryPreference) return inMemoryPreference
  try {
    const saved = localStorage.getItem(themeStorageKey)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked by browser policy. The in-memory preference still works.
  }
  return 'system'
}

function resolveTheme(preference: ThemePreference): Theme {
  if (preference === 'light' || preference === 'dark') return preference
  return window.matchMedia(themeQuery).matches ? 'dark' : 'light'
}

export function setThemePreference(next: ThemePreference) {
  try {
    if (next === 'system') localStorage.removeItem(themeStorageKey)
    else localStorage.setItem(themeStorageKey, next)
    inMemoryPreference = undefined
  } catch {
    inMemoryPreference = next
  }
  document.documentElement.dataset.theme = resolveTheme(next)
  window.dispatchEvent(new Event(themeEventName))
}

export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(getThemePreference)
  const resolved = resolveTheme(preference)

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    const media = window.matchMedia(themeQuery)
    function syncTheme() {
      const next = getThemePreference()
      setPreference(next)
      document.documentElement.dataset.theme = resolveTheme(next)
    }

    window.addEventListener('storage', syncTheme)
    window.addEventListener(themeEventName, syncTheme)
    media.addEventListener('change', syncTheme)
    return () => {
      window.removeEventListener('storage', syncTheme)
      window.removeEventListener(themeEventName, syncTheme)
      media.removeEventListener('change', syncTheme)
    }
  }, [resolved])

  return { preference, resolved, setThemePreference }
}
