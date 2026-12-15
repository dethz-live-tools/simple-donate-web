import { existsSync, readFileSync } from 'node:fs'
import { bindings, defineConfig } from 'cf/config'

const varsPath = new URL('./cloudflare.vars.json', import.meta.url)
const rawVars: Record<string, string> = existsSync(varsPath)
  ? JSON.parse(readFileSync(varsPath, 'utf8'))
  : {}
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
      SLIP2SURE_API_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
    // Optional custom domain:
    // domains: ['donate.example.com'],
  },
})
