import type { D1Like } from '../db/client'

export type AppConfig = {
  s2sKey: string
  ttsEnabled: boolean
  bankName: string
  bankAccount: string
  accountName: string
  promptpayId: string
  truewalletId: string
  turnstileSiteKey: string
  turnstileSecret: string
  timezone: string
}

export type Bindings = {
  DB?: D1Like | null
  POSTGRES_URL?: string
  SESSION_SECRET?: string
  SLIP2SURE_API_KEY?: string
  VITE_SLIP2SURE_API_KEY?: string
  TTS_ENABLED?: string
  VITE_TTS_ENABLED?: string
  BANK_NAME?: string
  VITE_BANK_NAME?: string
  BANK_ACCOUNT?: string
  VITE_BANK_ACCOUNT?: string
  ACCOUNT_NAME?: string
  VITE_ACCOUNT_NAME?: string
  PROMPTPAY_ID?: string
  VITE_PROMPTPAY_ID?: string
  TRUEWALLET_ID?: string
  VITE_TRUEWALLET_ID?: string
  TURNSTILE_SITE_KEY?: string
  VITE_TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
  VITE_TURNSTILE_SECRET_KEY?: string
  DISCORD_CLIENT_ID?: string
  VITE_DISCORD_CLIENT_ID?: string
  DISCORD_CLIENT_SECRET?: string
  DISCORD_REDIRECT_URI?: string
  DISCORD_ALLOWED_USER_IDS?: string
  DISCORD_ADMIN_USER_ID?: string
  DISCORD_OWNER_ID?: string
  DISCORD_ID?: string
  SESSION_TIMEOUT?: string
  REFRESH_TOKEN_TIMEOUT?: string
  TIMEZONE?: string
  TZ?: string
}

export function resolveTimezone(env?: Bindings): string {
  const meta = (import.meta as any).env || {}
  const candidate = String(env?.TIMEZONE || env?.TZ || meta.TIMEZONE || meta.TZ || 'Asia/Bangkok').trim() || 'Asia/Bangkok'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate })
    return candidate
  } catch {
    return 'Asia/Bangkok'
  }
}

export function formatDateKey(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(ts))
}

export function formatTimeInTz(ts: number, timeZone: string, locale = 'th-TH'): string {
  return new Date(ts).toLocaleTimeString(locale, { timeZone })
}

export function formatDateTimeInTz(ts: number, timeZone: string, locale = 'th-TH'): string {
  return new Date(ts).toLocaleString(locale, { timeZone })
}

export function getConfig(env?: Bindings): AppConfig {
  const meta = (import.meta as any).env || {}
  const pickPublic = (k1: keyof Bindings, k2: keyof Bindings) =>
    String(env?.[k1] || env?.[k2] || meta[k2] || meta[k1] || '').trim()
  const pickSecret = (k1: keyof Bindings, k2: keyof Bindings) =>
    String(env?.[k1] || env?.[k2] || meta[k1] || '').trim()
  const rawTts = pickPublic('TTS_ENABLED', 'VITE_TTS_ENABLED').toLowerCase()

  return {
    s2sKey: pickSecret('SLIP2SURE_API_KEY', 'VITE_SLIP2SURE_API_KEY'),
    ttsEnabled: !['false', '0', 'off', 'no'].includes(rawTts),
    bankName: pickPublic('BANK_NAME', 'VITE_BANK_NAME'),
    bankAccount: pickPublic('BANK_ACCOUNT', 'VITE_BANK_ACCOUNT'),
    accountName: pickPublic('ACCOUNT_NAME', 'VITE_ACCOUNT_NAME'),
    promptpayId: pickPublic('PROMPTPAY_ID', 'VITE_PROMPTPAY_ID'),
    truewalletId: pickPublic('TRUEWALLET_ID', 'VITE_TRUEWALLET_ID'),
    turnstileSiteKey: pickPublic('TURNSTILE_SITE_KEY', 'VITE_TURNSTILE_SITE_KEY'),
    turnstileSecret: pickSecret('TURNSTILE_SECRET_KEY', 'VITE_TURNSTILE_SECRET_KEY'),
    timezone: resolveTimezone(env)
  }
}
