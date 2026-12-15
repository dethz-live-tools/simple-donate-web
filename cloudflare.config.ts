import { existsSync, readFileSync } from 'node:fs'
import { bindings, defineConfig } from 'cf/config'

const PUBLIC_VAR_KEYS = [
  'ACCOUNT_NAME',
  'BANK_NAME',
  'BANK_ACCOUNT',
  'PROMPTPAY_ID',
  'TRUEWALLET_ID',
  'TURNSTILE_SITE_KEY',
  'TTS_ENABLED',
  'TTS_PROVIDER',
  'TTS_EXTERNAL_URL',
  'TTS_EXTERNAL_VOICE',
  'TTS_EXTERNAL_SPEED',
  'DISCORD_CLIENT_ID',
  'DISCORD_ALLOWED_USER_IDS',
  'DISCORD_REDIRECT_URI',
  'TIMEZONE',
  'DEFAULT_LANG',
  'SESSION_TIMEOUT',
  'REFRESH_TOKEN_TIMEOUT',
] as const

const varsPath = new URL('./cloudflare.vars.json', import.meta.url)
const fileVars: Record<string, unknown> = existsSync(varsPath)
  ? JSON.parse(readFileSync(varsPath, 'utf8'))
  : {}

const rawVars: Record<string, string> = {}
for (const [k, v] of Object.entries(fileVars)) {
  if (typeof v === 'string') rawVars[k] = v
}
for (const key of PUBLIC_VAR_KEYS) {
  if (key in rawVars) continue
  const envVal = process.env[key] ?? process.env[`VITE_${key}`]
  if (typeof envVal === 'string') rawVars[key] = envVal
}

const textVars = Object.fromEntries(
  Object.entries(rawVars).map(([k, v]) => [k, bindings.text(v)]),
)

export default defineConfig({
  worker: {
    name: 'donate-tanstack',
    compatibilityDate: '2026-10-01',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/server.ts',
    observability: {
      enabled: true,
    },
    env: {
      ...textVars,
      DB: bindings.d1({
        name: 'donate-tanstack-db',
      }),
      DISCORD_CLIENT_SECRET: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
    // Optional custom domain:
    // domains: ['donate.example.com'],
  },
})
