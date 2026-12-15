import { Database } from 'bun:sqlite'
import { beforeAll, describe, expect, test } from 'bun:test'
import cloudflareConfig from '../cloudflare.config'
import type { D1Like } from '../src/db/client'

// Verify CF Workers rule 10021: zero crypto.getRandomValues() calls during module evaluation.
const origGetRandomValues = crypto.getRandomValues.bind(crypto)
let globalRandomCalls = 0
crypto.getRandomValues = ((arr: ArrayBufferView) => {
  globalRandomCalls++
  return origGetRandomValues(arr as ArrayBufferView<ArrayBuffer>)
}) as typeof crypto.getRandomValues

const {
  handleDiscordCallback,
  handleDiscordLogin,
  handleManageAccessDelete,
  handleManageAccessPatch,
  handleManageAccessPost,
  handleManageAuthConfig,
  handleManageAuthRefresh,
  handleManageDonatePut,
  handleManageFilterPut,
  handleManageSetup,
  handleManageSlipGet,
  handleManageSlipPut,
  handleManageTtsGet,
  handleManageTtsPut,
} = await import('../src/server/handlers/auth')
const { handleDonatePost, handleDonateSessionPost, handleDonateTestPost } =
  await import('../src/server/handlers/donate')
const { handleTtsPreview } = await import('../src/server/handlers/tts')
const {
  handleEventsControl,
  handleEventsHeartbeat,
  handleEventsStatus,
} = await import('../src/server/handlers/events')
const { readJson } = await import('../src/lib/json')
const { handleTikTokConfig, handleTikTokGiftWebhook } =
  await import('../src/server/handlers/tiktok')
const { verifyCsrf, withSecurityHeaders } =
  await import('../src/server/core/http')
const { filterWordContent } = await import('../src/server/services/filter')
const { verifySlip } = await import('../src/server/services/slip2sure')
const { getConfig } = await import('../src/server/core/config')
const { getDb } = await import('../src/db/client')
const { buildPromptPayPayload } = await import('../src/lib/promptpay')
crypto.getRandomValues = origGetRandomValues

function createSqliteD1(): D1Like {
  const sqlite = new Database(':memory:')
  const runStmt = (q: string, args: unknown[]) => {
    const stmt = sqlite.prepare(q)
    const params = args.map((a) => (typeof a === 'boolean' ? (a ? 1 : 0) : a))
    return { stmt, params }
  }
  return {
    prepare(q: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async run() {
              const { stmt, params } = runStmt(q, args)
              const info = stmt.run(...(params as never[]))
              return { success: true, meta: { changes: info.changes } }
            },
            async all() {
              const { stmt, params } = runStmt(q, args)
              const rows = stmt.all(...(params as never[]))
              return { success: true, results: rows }
            },
            async first() {
              const { stmt, params } = runStmt(q, args)
              return stmt.get(...(params as never[])) ?? null
            },
            async raw() {
              const { stmt, params } = runStmt(q, args)
              return stmt.values(...(params as never[]))
            },
          }
        },
      }
    },
  }
}

const ORIGIN = 'http://localhost:3000'
const OWNER_DISCORD_ID = '387465159322632202'
const OP1_DISCORD_ID = '11111111111111111'
const OP2_DISCORD_ID = '22222222222222222'
const OP3_DISCORD_ID = '33333333333333333'

const env = {
  DB: createSqliteD1(),
  SESSION_SECRET: 'test-session-secret-0123456789abcdef',
  SLIP2SURE_API_KEY: 'test-s2s-key',
  DISCORD_CLIENT_ID: '123456789012345678',
  DISCORD_CLIENT_SECRET: 'discord-client-secret',
  DISCORD_ALLOWED_USER_IDS: OWNER_DISCORD_ID,
}

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {}
  const headers = (res.headers as any).getSetCookie?.() || []
  for (const h of headers) {
    const [pair] = String(h).split(';')
    const idx = pair.indexOf('=')
    if (idx > 0)
      out[pair.slice(0, idx).trim()] = decodeURIComponent(
        pair.slice(idx + 1).trim(),
      )
  }
  return out
}

async function loginDiscordAs(discordId: string, username: string) {
  const start = await handleDiscordLogin(
    new Request(`${ORIGIN}/auth/discord`),
    env as any,
  )
  const startCookies = extractCookies(start)
  const state = startCookies.discord_oauth_state
  const origFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.startsWith('https://discord.com/api/oauth2/token')) {
      return new Response(
        JSON.stringify({ access_token: `tok_${discordId}` }),
        { status: 200 },
      )
    }
    if (url.startsWith('https://discord.com/api/users/@me')) {
      return new Response(
        JSON.stringify({ id: discordId, username, global_name: username }),
        { status: 200 },
      )
    }
    throw new Error(`Unexpected outbound fetch in test: ${url}`)
  }) as typeof fetch
  try {
    const cb = await handleDiscordCallback(
      new Request(
        `${ORIGIN}/auth/discord/callback?code=testcode&state=${encodeURIComponent(state)}`,
        {
          headers: { Cookie: `discord_oauth_state=${state}` },
        },
      ),
      env as any,
    )
    const cookies = extractCookies(cb)
    return { res: cb, cookies }
  } finally {
    globalThis.fetch = origFetch
  }
}

describe('security regression suite', () => {
  let ownerBearer = ''
  let ownerCookies: Record<string, string> = {}
  let op1Cookies: Record<string, string> = {}

  beforeAll(async () => {
    const setupRes = await handleManageSetup(
      new Request(`${ORIGIN}/api/manage/setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-setup-token': env.SESSION_SECRET,
        },
        body: JSON.stringify({
          username: 'admin',
          password: 'StrongPassword123!',
        }),
      }),
      env as any,
    )
    const setupJson = (await setupRes.json()) as any
    expect(setupRes.status).toBe(200)
    ownerBearer = setupJson.token

    const ownerAuthRes = await loginDiscordAs(OWNER_DISCORD_ID, 'owner_user')
    expect(ownerAuthRes.res.status).toBe(302)
    ownerCookies = ownerAuthRes.cookies

    const addOp1 = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          discordId: OP1_DISCORD_ID,
          username: 'op1',
          permissions: ['dashboard', 'access'],
        }),
      }),
      env as any,
    )
    expect(addOp1.status).toBe(200)

    const addOp3 = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          discordId: OP3_DISCORD_ID,
          username: 'op3',
          permissions: ['dashboard', 'access'],
        }),
      }),
      env as any,
    )
    expect(addOp3.status).toBe(200)

    const op1AuthRes = await loginDiscordAs(OP1_DISCORD_ID, 'op1')
    expect(op1AuthRes.res.status).toBe(302)
    op1Cookies = op1AuthRes.cookies
  })

  test('disallows global-scope crypto.getRandomValues() on module load', () => {
    expect(globalRandomCalls).toBe(0)
  })

  test('blocks non-owner access-scope escalation and owner overwrite', async () => {
    const op1CookieHeader = `dash_token=${op1Cookies.dash_token}; dash_refresh=${op1Cookies.dash_refresh}`

    const selfPatch = await handleManageAccessPatch(
      new Request(`${ORIGIN}/api/manage/access/${OP1_DISCORD_ID}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: op1CookieHeader,
        },
        body: JSON.stringify({
          permissions: ['dashboard', 'controls', 'config', 'access'],
        }),
      }),
      OP1_DISCORD_ID,
      env as any,
    )
    expect(selfPatch.status).toBe(403)

    const grantAccess = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: op1CookieHeader,
        },
        body: JSON.stringify({
          discordId: OP2_DISCORD_ID,
          permissions: ['dashboard', 'access'],
        }),
      }),
      env as any,
    )
    expect(grantAccess.status).toBe(403)

    const grantUnheld = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: op1CookieHeader,
        },
        body: JSON.stringify({
          discordId: OP2_DISCORD_ID,
          permissions: ['controls'],
        }),
      }),
      env as any,
    )
    expect(grantUnheld.status).toBe(403)

    const delAccessAdmin = await handleManageAccessDelete(
      new Request(`${ORIGIN}/api/manage/access/${OP3_DISCORD_ID}`, {
        method: 'DELETE',
        headers: { Origin: ORIGIN, Cookie: op1CookieHeader },
      }),
      OP3_DISCORD_ID,
      env as any,
    )
    expect(delAccessAdmin.status).toBe(403)

    const addOwnerId = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          discordId: OWNER_DISCORD_ID,
          permissions: ['dashboard'],
        }),
      }),
      env as any,
    )
    expect(addOwnerId.status).toBe(400)

    const grantSubset = await handleManageAccessPost(
      new Request(`${ORIGIN}/api/manage/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: op1CookieHeader,
        },
        body: JSON.stringify({
          discordId: OP2_DISCORD_ID,
          permissions: ['dashboard'],
        }),
      }),
      env as any,
    )
    expect(grantSubset.status).toBe(200)
  })

  test('enforces controls permission on GET /api/tiktok/config', async () => {
    const op1CookieHeader = `dash_token=${op1Cookies.dash_token}`
    const denied = await handleTikTokConfig(
      new Request(`${ORIGIN}/api/tiktok/config`, {
        headers: { Cookie: op1CookieHeader },
      }),
      env as any,
    )
    expect(denied.status).toBe(403)

    const allowed = await handleTikTokConfig(
      new Request(`${ORIGIN}/api/tiktok/config`, {
        headers: { Authorization: `Bearer ${ownerBearer}` },
      }),
      env as any,
    )
    expect(allowed.status).toBe(200)
    const body = (await allowed.json()) as any
    expect(body.ok).toBe(true)
    expect(typeof body.key).toBe('string')
  })

  test('blocks explicit API refresh when apiEnabled=false while allowing cookie refresh', async () => {
    const ownerCookieHeader = `dash_token=${ownerCookies.dash_token}; dash_refresh=${ownerCookies.dash_refresh}`
    const disableRes = await handleManageAuthConfig(
      new Request(`${ORIGIN}/api/manage/auth/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: ownerCookieHeader,
        },
        body: JSON.stringify({ apiEnabled: false }),
      }),
      env as any,
    )
    expect(disableRes.status).toBe(200)

    const explicitRefresh = await handleManageAuthRefresh(
      new Request(`${ORIGIN}/api/manage/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
        body: JSON.stringify({ refreshToken: ownerCookies.dash_refresh }),
      }),
      env as any,
    )
    expect(explicitRefresh.status).toBe(403)

    const cookieRefresh = await handleManageAuthRefresh(
      new Request(`${ORIGIN}/api/manage/auth/refresh`, {
        method: 'POST',
        headers: {
          Origin: ORIGIN,
          Cookie: `dash_refresh=${ownerCookies.dash_refresh}`,
        },
      }),
      env as any,
    )
    expect(cookieRefresh.status).toBe(200)

    await handleManageAuthConfig(
      new Request(`${ORIGIN}/api/manage/auth/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          Cookie: ownerCookieHeader,
        },
        body: JSON.stringify({ apiEnabled: true }),
      }),
      env as any,
    )
  })

  test('enforces heartbeat GET method rule, donation gate, and slip magic-byte check', async () => {
    const hbCookie = await handleEventsHeartbeat(
      new Request(`${ORIGIN}/api/events/heartbeat`, {
        headers: { Cookie: `dash_token=${ownerCookies.dash_token}` },
      }),
      env as any,
    )
    expect(hbCookie.status).toBe(405)

    const hbBearer = await handleEventsHeartbeat(
      new Request(`${ORIGIN}/api/events/heartbeat`, {
        headers: { Authorization: `Bearer ${ownerBearer}` },
      }),
      env as any,
    )
    expect(hbBearer.status).toBe(200)

    const closedDonate = await handleDonatePost(
      new Request(`${ORIGIN}/api/donate`, {
        method: 'POST',
        headers: { Origin: ORIGIN },
        body: new FormData(),
      }),
      env as any,
    )
    expect(closedDonate.status).toBe(403)

    await handleManageDonatePut(
      new Request(`${ORIGIN}/api/manage/donate`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ enabled: true }),
      }),
      env as any,
    )
    const fd = new FormData()
    fd.set('sid', '0123456789abcdef0123')
    fd.set(
      'image',
      new File([new TextEncoder().encode('not-a-real-png')], 'fake.png', {
        type: 'image/png',
      }),
    )
    const badSlip = await handleDonateSessionPost(
      new Request(`${ORIGIN}/api/donate/session`, {
        method: 'POST',
        headers: { Origin: ORIGIN },
        body: fd,
      }),
      env as any,
    )
    expect(badSlip.status).toBe(400)
  })

  test('enforces CSRF on cross-origin cookie POST while allowing Bearer and exempt routes', () => {
    const crossOriginPost = verifyCsrf(
      new Request(`${ORIGIN}/api/manage/donate`, {
        method: 'PUT',
        headers: { Origin: 'https://evil.example' },
      }),
    )
    expect(crossOriginPost?.status).toBe(403)

    const bearerPost = verifyCsrf(
      new Request(`${ORIGIN}/api/manage/donate`, {
        method: 'PUT',
        headers: {
          Origin: 'https://evil.example',
          Authorization: `Bearer ${ownerBearer}`,
        },
      }),
    )
    expect(bearerPost).toBeNull()

    const sessionPost = verifyCsrf(
      new Request(`${ORIGIN}/api/donate/session`, {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
      }),
    )
    expect(sessionPost).toBeNull()

    const secured = withSecurityHeaders(new Response('ok'))
    expect(secured.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(secured.headers.get('Content-Security-Policy')).toContain(
      "object-src 'none'",
    )
    expect(secured.headers.get('Content-Security-Policy')).toContain(
      "media-src 'self' https: data: blob:",
    )
  })

  test('rejects removed music control action, checks Thai profanity filter, and PromptPay QR', async () => {
    const ctrlRes = await handleEventsControl(
      new Request(`${ORIGIN}/api/events/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          action: 'music',
          play: true,
        }),
      }),
      env as any,
    )
    expect(ctrlRes.status).toBe(400)
    const ctrlBody = (await ctrlRes.json()) as any
    expect(ctrlBody.error).toBe('INVALID_ACTION')

    const safeRes = filterWordContent('สวัสดี อีเมล ทดสอบ')
    expect(safeRes.hasProfanity).toBe(false)
    expect(safeRes.cleanText).toBe('สวัสดี อีเมล ทดสอบ')

    const badRes = filterWordContent('fuck you')
    expect(badRes.hasProfanity).toBe(true)
    expect(badRes.cleanText).toContain('***')

    const qr = buildPromptPayPayload('0812345678', 50)
    expect(qr).toContain('0066812345678')
    expect(qr).toContain('540550.00')
    expect(qr).toMatch(/6304[0-9A-F]{4}$/)
  })

  test('reuses parsed JSON body in TikTok webhook, handles control heartbeat, and rejects malformed FormData', async () => {
    const cfgRes = await handleTikTokConfig(
      new Request(`${ORIGIN}/api/tiktok/config`, {
        headers: { Authorization: `Bearer ${ownerBearer}` },
      }),
      env as any,
    )
    expect(cfgRes.status).toBe(200)
    const { key: webhookKey } = (await cfgRes.json()) as { key: string }

    const ttRes = await handleTikTokGiftWebhook(
      new Request(`${ORIGIN}/api/tiktok/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ live: true, key: webhookKey }),
      }),
      env as any,
    )
    expect(ttRes.status).toBe(200)
    const ttBody = (await ttRes.json()) as any
    expect(ttBody.ok).toBe(true)
    expect(ttBody.tiktokIsLive).toBe(true)

    const hbCtrlRes = await handleEventsControl(
      new Request(`${ORIGIN}/api/events/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ action: 'heartbeat' }),
      }),
      env as any,
    )
    expect(hbCtrlRes.status).toBe(200)
    const hbCtrlBody = (await hbCtrlRes.json()) as any
    expect(hbCtrlBody.ok).toBe(true)
    expect(hbCtrlBody.status.online).toBe(true)

    const badFormRes = await handleDonatePost(
      new Request(`${ORIGIN}/api/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/form-data; boundary=broken' },
        body: 'not-valid-multipart',
      }),
      env as any,
    )
    expect(badFormRes.status).toBe(400)
    const badFormBody = (await badFormRes.json()) as any
    expect(badFormBody.error).toBe('INVALID_FORM_DATA')
  })

  test('declares required secrets in cloudflare.config.ts and requires DISCORD_CLIENT_SECRET on login', async () => {
    const workerEnv = cloudflareConfig.worker?.env as
      | Record<string, unknown>
      | undefined
    expect(workerEnv?.DISCORD_CLIENT_SECRET).toEqual({ type: 'secret' })
    expect(workerEnv?.SESSION_SECRET).toEqual({ type: 'secret' })
    expect(workerEnv?.SLIP2SURE_API_KEY).toBeUndefined()
    expect(workerEnv?.TURNSTILE_SECRET_KEY).toEqual({ type: 'secret' })

    const missingSecretRes = await handleDiscordLogin(
      new Request(`${ORIGIN}/auth/discord`),
      { DISCORD_CLIENT_ID: '123456789012345678' } as any,
    )
    expect(missingSecretRes.status).toBe(302)
    expect(missingSecretRes.headers.get('location')).toBe(
      '/login?error=not_configured',
    )

    const configuredRes = await handleDiscordLogin(
      new Request(`${ORIGIN}/auth/discord`),
      {
        DISCORD_CLIENT_ID: '123456789012345678',
        DISCORD_CLIENT_SECRET: 'discord-client-secret',
      } as any,
    )
    expect(configuredRes.status).toBe(302)
    expect(configuredRes.headers.get('location')).toStartWith(
      'https://discord.com/api/oauth2/authorize?',
    )
  })

  test('preserves filterAction when toggling filter enabled, rejects non-object JSON in readJson, and runs 1 admins query per status poll', async () => {
    const saveMuteRes = await handleManageFilterPut(
      new Request(`${ORIGIN}/api/manage/filter`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ enabled: true, action: 'mute', words: 'bad' }),
      }),
      env as any,
    )
    expect(saveMuteRes.status).toBe(200)
    expect(((await saveMuteRes.json()) as any).action).toBe('mute')

    const toggleOffRes = await handleManageFilterPut(
      new Request(`${ORIGIN}/api/manage/filter`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ enabled: false }),
      }),
      env as any,
    )
    expect(toggleOffRes.status).toBe(200)
    const toggleOffBody = (await toggleOffRes.json()) as any
    expect(toggleOffBody.enabled).toBe(false)
    expect(toggleOffBody.action).toBe('mute')

    expect(await readJson(new Response('"str"'))).toEqual({})
    expect(await readJson(new Response('123'))).toEqual({})
    expect(await readJson(new Response('[]'))).toEqual({})
    expect(await readJson(new Response('null'), null)).toBeNull()
    expect(await readJson(new Response('{"ok":true}'))).toEqual({ ok: true })

    let prepareCalls = 0
    const countedDb: D1Like = {
      prepare(query: string) {
        prepareCalls++
        return env.DB.prepare(query)
      },
    }
    const countedEnv = { ...env, DB: countedDb }
    // Warm ensureSchema once before counting steady-state status poll queries.
    const warmRes = await handleEventsStatus(countedEnv as any)
    expect(warmRes.status).toBe(200)
    prepareCalls = 0

    const statusRes = await handleEventsStatus(countedEnv as any)
    expect(statusRes.status).toBe(200)
    expect(prepareCalls).toBe(1)
  })

  test('supports external TTS provider selection, hides Bearer token, and streams binary audio', async () => {
    const badUrlRes = await handleManageTtsPut(
      new Request(`${ORIGIN}/api/manage/tts`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          provider: 'external',
          externalUrl: 'javascript:alert(1)',
        }),
      }),
      env as any,
    )
    expect(badUrlRes.status).toBe(400)
    expect(((await badUrlRes.json()) as any).error).toBe('INVALID_TTS_URL')

    const saveRes = await handleManageTtsPut(
      new Request(`${ORIGIN}/api/manage/tts`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({
          enabled: true,
          provider: 'external',
          externalUrl: 'http://localhost:8000/api/tts',
          externalToken: 'secret-tts-tok',
          externalVoice: 'm_young_clear',
          externalSpeed: 1.0,
        }),
      }),
      env as any,
    )
    expect(saveRes.status).toBe(200)
    const saveBody = (await saveRes.json()) as any
    expect(saveBody.provider).toBe('external')
    expect(saveBody.hasExternalToken).toBe(true)
    expect(saveBody.externalToken).toBeUndefined()

    const getRes = await handleManageTtsGet(
      new Request(`${ORIGIN}/api/manage/tts`, {
        headers: { Authorization: `Bearer ${ownerBearer}` },
      }),
      env as any,
    )
    expect(getRes.status).toBe(200)
    const getBody = (await getRes.json()) as any
    expect(getBody.provider).toBe('external')
    expect(getBody.hasExternalToken).toBe(true)
    expect(getBody.externalToken).toBeUndefined()

    const pubStatusRes = await handleEventsStatus(env as any)
    const pubStatusBody = (await pubStatusRes.json()) as any
    expect(pubStatusBody.ttsProvider).toBe('external')
    expect(pubStatusBody.externalUrl).toBeUndefined()
    expect(pubStatusBody.externalToken).toBeUndefined()

    const toggleOffRes = await handleManageTtsPut(
      new Request(`${ORIGIN}/api/manage/tts`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ enabled: false }),
      }),
      env as any,
    )
    expect(toggleOffRes.status).toBe(200)
    const toggleOffBody = (await toggleOffRes.json()) as any
    expect(toggleOffBody.enabled).toBe(false)
    expect(toggleOffBody.provider).toBe('external')
    expect(toggleOffBody.hasExternalToken).toBe(true)
    expect(toggleOffBody.externalVoice).toBe('m_young_clear')

    const toggleOnRes = await handleManageTtsPut(
      new Request(`${ORIGIN}/api/manage/tts`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerBearer}`,
        },
        body: JSON.stringify({ enabled: true }),
      }),
      env as any,
    )
    expect(toggleOnRes.status).toBe(200)

    // Minimal valid 44-byte RIFF/WAVE header (24000 Hz)
    const wavBytes = new Uint8Array(44)
    wavBytes.set([0x52, 0x49, 0x46, 0x46], 0) // RIFF
    wavBytes.set([0x57, 0x41, 0x56, 0x45], 8) // WAVE
    new DataView(wavBytes.buffer).setUint32(24, 24000, true)

    const origFetch = globalThis.fetch
    const seenCalls: Array<{
      url: string
      method: string
      auth: string | null
      body: any
    }> = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'http://localhost:8000/api/tts') {
        const headers = new Headers(init?.headers)
        seenCalls.push({
          url,
          method: String(init?.method || 'GET'),
          auth: headers.get('Authorization'),
          body: JSON.parse(String(init?.body || '{}')),
        })
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(wavBytes.subarray(0, 20))
            controller.enqueue(wavBytes.subarray(20))
            controller.close()
          },
        })
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        })
      }
      throw new Error(`Unexpected outbound fetch in test: ${url}`)
    }) as typeof fetch

    try {
      const previewRes = await handleTtsPreview(
        new Request(`${ORIGIN}/api/tts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerBearer}`,
          },
          body: JSON.stringify({
            text: 'สวัสดีครับ วันนี้เรียก Grab ไปทำงาน',
            provider: 'external',
            voice: 'm_young_clear',
            speed: 1.0,
          }),
        }),
        env as any,
      )
      expect(previewRes.status).toBe(200)
      expect(previewRes.headers.get('Content-Type')).toBe('audio/wav')
      const previewBuf = new Uint8Array(await previewRes.arrayBuffer())
      expect(previewBuf).toEqual(wavBytes)

      const testRes = await handleDonateTestPost(
        new Request(`${ORIGIN}/api/donate/test`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerBearer}`,
          },
          body: JSON.stringify({
            donor: 'TEST DONOR',
            amount: 50,
            message: 'Grab',
          }),
        }),
        env as any,
      )
      expect(testRes.status).toBe(200)
      const testBody = (await testRes.json()) as any
      expect(typeof testBody.event?.audioBase64).toBe('string')
      expect(testBody.event.audioBase64.length).toBeGreaterThan(0)
      const decoded = Uint8Array.from(atob(testBody.event.audioBase64), (c) =>
        c.charCodeAt(0),
      )
      expect(decoded).toEqual(wavBytes)

      expect(seenCalls).toHaveLength(2)
      expect(seenCalls[0].method).toBe('POST')
      expect(seenCalls[0].auth).toBe('Bearer secret-tts-tok')
      expect(seenCalls[0].body.voice).toBe('m_young_clear')
      expect(seenCalls[0].body.speed).toBe(1)
    } finally {
      globalThis.fetch = origFetch
    }
  })

  test('stores slip API key in DB, switches providers without leaking keys, and verifies all 5 providers', async () => {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerBearer}`,
    }

    const badProviderRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ provider: 'unknown_provider' }),
      }),
      env as any,
    )
    expect(badProviderRes.status).toBe(400)
    expect(((await badProviderRes.json()) as any).error).toBe(
      'INVALID_SLIP_PROVIDER',
    )

    const badBranchRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ provider: 'slipok', branchId: '../etc/passwd' }),
      }),
      env as any,
    )
    expect(badBranchRes.status).toBe(400)
    expect(((await badBranchRes.json()) as any).error).toBe('INVALID_BRANCH_ID')

    const badUrlRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          provider: 'custom',
          customBankUrl: 'javascript:alert(1)',
        }),
      }),
      env as any,
    )
    expect(badUrlRes.status).toBe(400)
    expect(((await badUrlRes.json()) as any).error).toBe('INVALID_SLIP_URL')

    const badHeaderRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          provider: 'custom',
          customHeader: 'x-bad\nheader',
        }),
      }),
      env as any,
    )
    expect(badHeaderRes.status).toBe(400)
    expect(((await badHeaderRes.json()) as any).error).toBe(
      'INVALID_SLIP_HEADER',
    )

    const badFieldRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          provider: 'custom',
          customField: 'bad field!',
        }),
      }),
      env as any,
    )
    expect(badFieldRes.status).toBe(400)
    expect(((await badFieldRes.json()) as any).error).toBe(
      'INVALID_SLIP_FIELD',
    )

    const saveS2sRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          provider: 'slip2sure',
          apiKey: 'db-s2s-secret',
        }),
      }),
      env as any,
    )
    expect(saveS2sRes.status).toBe(200)
    const saveS2sBody = (await saveS2sRes.json()) as any
    expect(saveS2sBody.provider).toBe('slip2sure')
    expect(saveS2sBody.hasApiKey).toBe(true)
    expect(saveS2sBody.hasEnvFallback).toBe(false)
    expect(saveS2sBody.apiKey).toBeUndefined()

    const getRes = await handleManageSlipGet(
      new Request(`${ORIGIN}/api/manage/slip`, {
        headers: { Authorization: `Bearer ${ownerBearer}` },
      }),
      env as any,
    )
    expect(getRes.status).toBe(200)
    const getBody = (await getRes.json()) as any
    expect(getBody.hasApiKey).toBe(true)
    expect(getBody.apiKey).toBeUndefined()

    // Switching provider without sending apiKey preserves stored key
    const switchEasyRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ provider: 'easyslip' }),
      }),
      env as any,
    )
    expect(switchEasyRes.status).toBe(200)
    const switchEasyBody = (await switchEasyRes.json()) as any
    expect(switchEasyBody.provider).toBe('easyslip')
    expect(switchEasyBody.hasApiKey).toBe(true)

    // Clearing key clears DB key and enables env fallback when provider is slip2sure
    const clearKeyRes = await handleManageSlipPut(
      new Request(`${ORIGIN}/api/manage/slip`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ provider: 'slip2sure', clearApiKey: true }),
      }),
      env as any,
    )
    expect(clearKeyRes.status).toBe(200)
    const clearKeyBody = (await clearKeyRes.json()) as any
    expect(clearKeyBody.hasApiKey).toBe(false)
    expect(clearKeyBody.hasEnvFallback).toBe(true)

    // Mocked upstream verification for all 5 providers
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const slipEnv = {
      ...env,
      BANK_ACCOUNT: '1234567890',
      PROMPTPAY_ID: '0812345678',
      TRUEWALLET_ID: '0812345678',
    }
    const cfg = getConfig(slipEnv as any)
    const db = getDb(slipEnv as any)

    const makeForm = (type: 'bank-image' | 'truemoney') => {
      const f = new FormData()
      f.set('type', type)
      f.set('image', new File([pngBytes], 'slip.png', { type: 'image/png' }))
      return f
    }

    const origFetch = globalThis.fetch
    const calls: Array<{ url: string; headers: Headers; fields: string[] }> = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      const fields: string[] = []
      if (init?.body instanceof FormData) {
        init.body.forEach((_v, k) => fields.push(k))
      }
      calls.push({ url, headers, fields })

      if (url === 'https://api.slip2sure.com/api/v0/bank/v0/verifyByFile') {
        return Response.json({
          info: {
            amount: 100,
            transRef: 'REF-S2S-1',
            receiver: { account: { value: 'xxx-x-xx789-0' } },
            sender: { displayName: 'Alice S2S' },
          },
        })
      }
      if (url === 'https://api.easyslip.com/v2/verify/bank') {
        return Response.json({
          data: {
            amountInSlip: 120,
            isDuplicate: false,
            rawSlip: {
              transRef: 'REF-EASY-1',
              receiver: { account: { bank: { account: 'xxx-x-xx789-0' } } },
              sender: { account: { name: { th: 'Bob Easy' } } },
            },
          },
        })
      }
      if (url === 'https://api.slipok.com/api/line/apikey/branch99') {
        return Response.json({
          success: true,
          data: {
            amount: 150,
            transRef: 'REF-SLIPOK-1',
            receiver: { proxy: { value: '081-xxx-5678' } },
            sender: { displayName: 'Charlie SlipOK' },
          },
        })
      }
      if (url === 'https://api.thunder.in.th/v2/verify/truewallet') {
        return Response.json({
          data: {
            amountInSlip: 200,
            isDuplicate: false,
            rawSlip: {
              transactionId: 'REF-THUNDER-1',
              receiver: { phone: '081-xxx-5678' },
              sender: { account: { name: { en: 'Dana Thunder' } } },
            },
          },
        })
      }
      if (url === 'https://verify.example.com/custom/bank') {
        return Response.json({
          amount: 250,
          transRef: 'REF-CUSTOM-1',
          senderName: 'Eve Custom',
          receiverAccount: 'xxx-x-xx789-0',
        })
      }
      throw new Error(`Unexpected URL in slip test: ${url}`)
    }) as typeof fetch

    try {
      const r1 = await verifySlip(makeForm('bank-image'), cfg, db, 'en', {
        provider: 'slip2sure',
        apiKey: 'db-s2s-key',
        branchId: '',
        customBankUrl: '',
        customTrueMoneyUrl: '',
        customHeader: 'x-api-key',
        customField: 'image',
      })
      expect(r1.ok).toBe(true)
      if (r1.ok) {
        expect(r1.amount).toBe(100)
        expect(r1.transRef).toBe('REF-S2S-1')
      }
      expect(calls[0].headers.get('x-api-key')).toBe('db-s2s-key')

      const r2 = await verifySlip(makeForm('bank-image'), cfg, db, 'en', {
        provider: 'easyslip',
        apiKey: 'easy-key',
        branchId: '',
        customBankUrl: '',
        customTrueMoneyUrl: '',
        customHeader: 'x-api-key',
        customField: 'image',
      })
      expect(r2.ok).toBe(true)
      if (r2.ok) {
        expect(r2.senderName).toBe('Bob Easy')
        expect(r2.transRef).toBe('REF-EASY-1')
      }
      expect(calls[1].headers.get('authorization')).toBe('Bearer easy-key')

      const r3Tm = await verifySlip(makeForm('truemoney'), cfg, db, 'en', {
        provider: 'slipok',
        apiKey: 'slipok-key',
        branchId: 'branch99',
        customBankUrl: '',
        customTrueMoneyUrl: '',
        customHeader: 'x-api-key',
        customField: 'image',
      })
      expect(r3Tm.ok).toBe(false)
      if (!r3Tm.ok) expect(r3Tm.code).toBe('UNSUPPORTED_CHANNEL')
      expect(calls).toHaveLength(2)

      const r3 = await verifySlip(makeForm('bank-image'), cfg, db, 'en', {
        provider: 'slipok',
        apiKey: 'slipok-key',
        branchId: 'branch99',
        customBankUrl: '',
        customTrueMoneyUrl: '',
        customHeader: 'x-api-key',
        customField: 'image',
      })
      expect(r3.ok).toBe(true)
      if (r3.ok) expect(r3.transRef).toBe('REF-SLIPOK-1')
      expect(calls[2].headers.get('x-authorization')).toBe('slipok-key')
      expect(calls[2].fields).toContain('files')

      const r4 = await verifySlip(makeForm('truemoney'), cfg, db, 'en', {
        provider: 'thunder',
        apiKey: 'thunder-key',
        branchId: '',
        customBankUrl: '',
        customTrueMoneyUrl: '',
        customHeader: 'x-api-key',
        customField: 'image',
      })
      expect(r4.ok).toBe(true)
      if (r4.ok) {
        expect(r4.amount).toBe(200)
        expect(r4.transRef).toBe('REF-THUNDER-1')
      }
      expect(calls[3].headers.get('authorization')).toBe('Bearer thunder-key')

      const r5 = await verifySlip(makeForm('bank-image'), cfg, db, 'en', {
        provider: 'custom',
        apiKey: 'custom-tok',
        branchId: '',
        customBankUrl: 'https://verify.example.com/custom/bank',
        customTrueMoneyUrl: '',
        customHeader: 'Authorization',
        customField: 'slip_file',
      })
      expect(r5.ok).toBe(true)
      if (r5.ok) {
        expect(r5.amount).toBe(250)
        expect(r5.senderName).toBe('Eve Custom')
      }
      expect(calls[4].headers.get('authorization')).toBe('Bearer custom-tok')
      expect(calls[4].fields).toContain('slip_file')
    } finally {
      globalThis.fetch = origFetch
    }
  })
})
