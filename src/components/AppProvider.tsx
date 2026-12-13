import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
  
} from 'react'
import type {ReactNode} from 'react';
import { persistClientLocale  } from '../i18n'
import type {Locale} from '../i18n';
import type { CatppuccinAccent, CatppuccinFlavor } from '../lib/theme'

type AppContextValue = {
  lang: Locale
  setLang: (next: Locale) => void
  themeFlavor: CatppuccinFlavor
  themeAccent: CatppuccinAccent
  applyTheme: (
    flavor?: CatppuccinFlavor | string,
    accent?: CatppuccinAccent | string,
  ) => void
  siteTitle: string
  setSiteTitle: (title: string) => void
  timezone: string
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({
  initialLang,
  initialFlavor,
  initialAccent,
  initialSiteTitle,
  timezone,
  children,
}: {
  initialLang: Locale
  initialFlavor: CatppuccinFlavor
  initialAccent: CatppuccinAccent
  initialSiteTitle: string
  timezone: string
  children: ReactNode
}) {
  const [lang, setLangState] = useState<Locale>(initialLang)
  const [themeFlavor, setThemeFlavor] =
    useState<CatppuccinFlavor>(initialFlavor)
  const [themeAccent, setThemeAccent] =
    useState<CatppuccinAccent>(initialAccent)
  const [siteTitle, setSiteTitleState] = useState<string>(initialSiteTitle)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('lang')
      if ((saved === 'th' || saved === 'en') && saved !== lang) {
        setLangState(saved)
        persistClientLocale(saved)
      }
    } catch {}
  }, [])

  const setLang = useCallback((next: Locale) => {
    setLangState(next)
    persistClientLocale(next)
  }, [])

  const applyTheme = useCallback(
    (
      flavor?: CatppuccinFlavor | string,
      accent?: CatppuccinAccent | string,
    ) => {
      if (flavor) {
        setThemeFlavor(flavor as CatppuccinFlavor)
        if (typeof document !== 'undefined')
          document.documentElement.dataset.flavor = flavor
      }
      if (accent) {
        setThemeAccent(accent as CatppuccinAccent)
        if (typeof document !== 'undefined')
          document.documentElement.dataset.accent = accent
      }
    },
    [],
  )

  const setSiteTitle = useCallback((title: string) => {
    setSiteTitleState(title)
    if (typeof document !== 'undefined') {
      document.title = title.trim() || 'Donate Tools'
    }
  }, [])

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        themeFlavor,
        themeAccent,
        applyTheme,
        siteTitle,
        setSiteTitle,
        timezone,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useAppContext() {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider')
  }
  return ctx
}
