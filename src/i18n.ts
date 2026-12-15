import en from './locales/en.json'
import th from './locales/th.json'

export const LOCALES = ['th', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export type I18nKey = keyof typeof th

const messages: Record<Locale, Record<I18nKey, string>> = { th, en }

export function t(
  locale: Locale,
  key: I18nKey,
  vars?: Record<string, string | number>,
): string {
  const table = (messages as Record<string, Record<string, string | undefined> | undefined>)[locale] ?? messages.th
  let str =
    table[key] ??
    (messages.th as Record<string, string | undefined>)[key] ??
    key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v))
    }
  }
  return str
}

export function isLocale(v: unknown): v is Locale {
  return v === 'th' || v === 'en'
}

export function resolveLocale(
  _query: Record<string, string> | undefined,
  cookie: string | undefined,
  acceptLanguage: string | undefined,
  defaultLang: string | undefined,
): Locale {
  if (cookie) {
    const matches = cookie
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('lang='))
    for (let i = matches.length - 1; i >= 0; i--) {
      const v = matches[i]?.split('=')[1]
      if (isLocale(v)) return v
    }
  }
  if (acceptLanguage) {
    const first = acceptLanguage
      .split(',')[0]
      ?.trim()
      .toLowerCase()
      .split('-')[0]
    if (isLocale(first)) return first
  }
  if (isLocale(defaultLang)) return defaultLang
  return 'th'
}

export function persistClientLocale(locale: Locale): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem('lang', locale)
  } catch {}
  try {
    document.cookie = `lang=${locale};path=/;max-age=31536000;SameSite=Lax`
    document.documentElement.lang = locale
  } catch {}
}
