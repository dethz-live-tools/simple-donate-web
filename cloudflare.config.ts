import { bindings, defineConfig } from 'cf/config'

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
      DB: bindings.d1({
        name: 'donate-tanstack-db',
      }),
      // Optional public environment variables (or configure in Cloudflare Dashboard):
      // TIMEZONE: bindings.text('Asia/Bangkok'),
      // TTS_ENABLED: bindings.text('true'),
    },
    // Optional custom domain:
    // domains: ['donate.example.com'],
  },
})
