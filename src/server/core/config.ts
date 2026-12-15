import '@tanstack/react-start/server-only'
import type { D1Like } from '../../db/client'
import { getRuntimeEnv } from './env'

export {
  formatDateKey,
  formatDateTimeInTz,
  formatTimeInTz,
} from '../../lib/format'

export type PublicDonateConfig = {
  bankName: string
  bankAccount: string
  accountName: string
  promptpayId: string
  truewalletId: string
  turnstileSiteKey: string
  timezone: string
}

export type AppConfig = PublicDonateConfig & {
  s2sKey: string
  ttsEnabled: boolean
  turnstileSecret: string
}

export type Bindings = {
  DB?: D1Like | null
  SESSION_SECRET?: string
  SLIP2SURE_API_KEY?: string
  VITE_SLIP2SURE_API_KEY?: string
  TTS_ENABLED?: string
  VITE_TTS_ENABLED?: string
  TTS_PROVIDER?: string
  TTS_EXTERNAL_URL?: string
  TTS_EXTERNAL_TOKEN?: string
  TTS_EXTERNAL_VOICE?: string
  TTS_EXTERNAL_SPEED?: string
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
  DISCORD_BOT_TOKEN?: string
  SESSION_TIMEOUT?: string
  REFRESH_TOKEN_TIMEOUT?: string
  TIMEZONE?: string
  TZ?: string
  DEFAULT_LANG?: string
}

export function resolveTimezone(env?: Bindings): string {
  const e = env ?? getRuntimeEnv()
  const meta =
    (import.meta as unknown as { env?: Record<string, string | undefined> })
      .env || {}
  const candidate =
    String(
      e.TIMEZONE || e.TZ || meta.TIMEZONE || meta.TZ || 'Asia/Bangkok',
    ).trim() || 'Asia/Bangkok'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate })
    return candidate
  } catch {
    return 'Asia/Bangkok'
  }
}

export function getConfig(env?: Bindings): AppConfig {
  const e = env ?? getRuntimeEnv()
  const meta =
    (import.meta as unknown as { env?: Record<string, string | undefined> })
      .env || {}
  const pickPublic = (k1: keyof Bindings, k2: keyof Bindings) =>
    String(e[k1] || e[k2] || meta[k2] || meta[k1] || '').trim()
  const pickSecret = (k1: keyof Bindings, k2: keyof Bindings) =>
    String(e[k1] || e[k2] || meta[k1] || '').trim()
  const rawTts = pickPublic('TTS_ENABLED', 'VITE_TTS_ENABLED').toLowerCase()

  return {
    s2sKey: pickSecret('SLIP2SURE_API_KEY', 'VITE_SLIP2SURE_API_KEY'),
    ttsEnabled: !['false', '0', 'off', 'no'].includes(rawTts),
    bankName: pickPublic('BANK_NAME', 'VITE_BANK_NAME'),
    bankAccount: pickPublic('BANK_ACCOUNT', 'VITE_BANK_ACCOUNT'),
    accountName: pickPublic('ACCOUNT_NAME', 'VITE_ACCOUNT_NAME'),
    promptpayId: pickPublic('PROMPTPAY_ID', 'VITE_PROMPTPAY_ID'),
    truewalletId: pickPublic('TRUEWALLET_ID', 'VITE_TRUEWALLET_ID'),
    turnstileSiteKey: pickPublic(
      'TURNSTILE_SITE_KEY',
      'VITE_TURNSTILE_SITE_KEY',
    ),
    turnstileSecret: pickSecret(
      'TURNSTILE_SECRET_KEY',
      'VITE_TURNSTILE_SECRET_KEY',
    ),
    timezone: resolveTimezone(e),
  }
}

export function getPublicDonateConfig(env?: Bindings): PublicDonateConfig {
  const cfg = getConfig(env)
  return {
    bankName: cfg.bankName,
    bankAccount: cfg.bankAccount,
    accountName: cfg.accountName,
    promptpayId: cfg.promptpayId,
    truewalletId: cfg.truewalletId,
    turnstileSiteKey: cfg.turnstileSiteKey,
    timezone: cfg.timezone,
  }
}
