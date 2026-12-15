import '@tanstack/react-start/server-only'
import { getDb } from '../../db/client'
import { formatDateKey, formatTimeInTz, getConfig, resolveTimezone } from '../core/config'
import type { Bindings } from '../core/config'
import {
  addDiscordWhitelist,
  applySubathonCommand,
  bumpTokenVersion,
  CATPPUCCIN_ACCENTS,
  CATPPUCCIN_FLAVORS,
  createAdmin,
  DEFAULT_DISCORD_PERMISSIONS,
  deleteDonation,
  DISCORD_PERMISSIONS,
  getAdmin,
  getDiscordWhitelistEntry,
  getDonationStats,
  getSlipVerifyConfig,
  getSubathonState,
  isDiscordWhitelisted,
  listAllNonTestDonations,
  listDiscordWhitelist,
  listDonations,
  parseDiscordPermissions,
  removeDiscordWhitelist,
  saveAdminDiscord,
  setApiEnabled,
  setSlipVerifyConfig,
  toPublicSlipVerifySettings,
  toPublicTtsSettings,
  updateAdmin,
  updateDiscordWhitelistEntry,
} from '../db/queries'
import type { DiscordPermission, SlipProvider } from '../db/queries'
import { getRuntimeEnv } from '../core/env'
import { readJson } from '../../lib/json'
import {
  broadcastControl,
  getOverlayStatus,
  handleEventsControl,
  resolveDonateEnabled,
  resolveFilterConfig,
  resolveHeaderConfig,
  resolveThemeConfig,
  resolveTtsConfig,
  resolveTtsEnabled,
  updateDonateEnabled,
  updateFilterConfig,
  updateHeaderConfig,
  updateThemeConfig,
  updateTtsConfig,
} from './events'
import { DEFAULT_BLOCKED_WORDS } from '../services/filter'
import {
  getRequestCookie,
  json,
  redirectResponse,
  serializeCookie,
} from '../core/http'
import {
  EDGE_TTS_VOICES,
  normalizeExternalTtsSpeed,
  normalizeExternalTtsUrl,
  normalizeExternalTtsVoice,
  normalizeTtsProvider,
} from '../services/tts'
import {
  normalizeSlipBranchId,
  normalizeSlipFieldName,
  normalizeSlipHeaderName,
  normalizeSlipProvider,
  normalizeSlipUrl,
  SLIP_PROVIDERS,
} from '../services/slip2sure'

const COOKIE_NAME = 'dash_token'
const REFRESH_COOKIE_NAME = 'dash_refresh'
const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60
const DEFAULT_REFRESH_TTL_MS = 1000 * 60 * 60 * 24 * 7
const loginAttempts = new Map<string, { count: number; resetAt: number }>()

export function parseDurationMs(
  raw: unknown,
  fallbackMs: number,
  minMs = 60_000,
): number {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (!s) return fallbackMs
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?$/)
  if (!m) return fallbackMs
  const val = Number(m[1])
  if (!Number.isFinite(val) || val <= 0) return fallbackMs
  const unit = m[2] || ''
  let ms = val
  if (unit === 'd') ms = val * 86_400_000
  else if (unit === 'h') ms = val * 3_600_000
  else if (unit === 'm') ms = val * 60_000
  else if (unit === 's') ms = val * 1000
  else if (unit === 'ms') ms = val
  else ms = val > 31_536_000 ? val : val * 1000
  return Math.max(minMs, Math.round(ms))
}

export function getSessionTimeoutMs(env?: Bindings): number {
  const e = env ?? getRuntimeEnv()
  return parseDurationMs(e.SESSION_TIMEOUT, DEFAULT_SESSION_TTL_MS, 60_000)
}

export function getRefreshTimeoutMs(env?: Bindings): number {
  const e = env ?? getRuntimeEnv()
  return parseDurationMs(
    e.REFRESH_TOKEN_TIMEOUT,
    DEFAULT_REFRESH_TTL_MS,
    300_000,
  )
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  return Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function sha256(input: string): Promise<string> {
  return toHex(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)),
  )
}

async function pbkdf2(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const salt = new Uint8Array(
    (saltHex.match(/.{1,2}/g) || []).map((b) => parseInt(b, 16)),
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    key,
    256,
  )
  return `${saltHex}:${toHex(bits)}`
}

async function hashPassword(password: string): Promise<string> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  return pbkdf2(password, salt)
}

async function verifyPassword(
  username: string,
  password: string,
  stored: string,
): Promise<boolean> {
  if (!stored || stored.startsWith('discord:')) return false
  const candidate = stored.includes(':')
    ? await pbkdf2(password, stored.split(':')[0])
    : await sha256(`rawblock:pwd:${username}:${password}`)
  const a = new TextEncoder().encode(candidate)
  const b = new TextEncoder().encode(stored)
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

async function hmacSign(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return toHex(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)),
  )
}

let ephemeralFallbackSecret: string | undefined

// Lazy per-isolate fallback: CF Workers forbid crypto.getRandomValues() in global scope.
function getBaseSecret(env: Bindings | undefined): string {
  const e = env ?? getRuntimeEnv()
  return (
    e.SESSION_SECRET ||
    e.SLIP2SURE_API_KEY ||
    (ephemeralFallbackSecret ??= toHex(
      crypto.getRandomValues(new Uint8Array(32)),
    ))
  )
}

function getSecret(
  env: Bindings | undefined,
  passwordHash: string,
  tokenVersion = 1,
): string {
  return `${getBaseSecret(env)}:${passwordHash}:v${tokenVersion}`
}

export async function getTikTokWebhookKey(env?: Bindings): Promise<string> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  const baseSecret = admin
    ? getSecret(runtimeEnv, admin.passwordHash, admin.tokenVersion)
    : `${getBaseSecret(runtimeEnv)}:default`
  const sig = await hmacSign(baseSecret, 'tiktok-webhook-key')
  return sig.slice(0, 32)
}

export function getEnvAllowedDiscordIds(env?: Bindings): string[] {
  const e = env ?? getRuntimeEnv()
  const raw = [
    e.DISCORD_ALLOWED_USER_IDS,
    e.DISCORD_ADMIN_USER_ID,
    e.DISCORD_OWNER_ID,
    e.DISCORD_ID,
    (e as any).VITE_DISCORD_ALLOWED_USER_IDS,
  ]
    .filter(Boolean)
    .join(',')
    .trim()
  if (!raw) return []
  return Array.from(
    new Set(
      raw
        .split(/[\s,]+/)
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  )
}

async function createSessionToken(
  env: Bindings | undefined,
  username: string,
  passwordHash: string,
  tokenVersion = 1,
  discordId = '',
): Promise<string> {
  const exp = Date.now() + getSessionTimeoutMs(env)
  const payload = discordId
    ? `${username}:${exp}:${discordId}`
    : `${username}:${exp}`
  const sig = await hmacSign(
    getSecret(env, passwordHash, tokenVersion),
    payload,
  )
  return discordId ? `${exp}.${sig}.${discordId}` : `${exp}.${sig}`
}

async function createRefreshToken(
  env: Bindings | undefined,
  username: string,
  passwordHash: string,
  tokenVersion = 1,
  discordId = '',
): Promise<string> {
  const exp = Date.now() + getRefreshTimeoutMs(env)
  const payload = discordId
    ? `refresh:${username}:${exp}:${discordId}`
    : `refresh:${username}:${exp}`
  const sig = await hmacSign(
    `${getSecret(env, passwordHash, tokenVersion)}:refresh`,
    payload,
  )
  return discordId ? `${exp}.${sig}.${discordId}` : `${exp}.${sig}`
}

export function extractRefreshToken(
  request: Request,
  bodyRefreshToken?: unknown,
): string {
  if (typeof bodyRefreshToken === 'string' && bodyRefreshToken.trim())
    return bodyRefreshToken.trim()
  const headerToken = (request.headers.get('x-refresh-token') || '').trim()
  if (headerToken) return headerToken
  return getRequestCookie(request, REFRESH_COOKIE_NAME).trim()
}

export async function verifyRefreshToken(
  request: Request,
  env?: Bindings,
  rawRefresh?: string,
): Promise<{ valid: boolean; discordId: string; exp: number }> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const db = getDb(runtimeEnv)
  const admin = await getAdmin(db)
  if (!admin) return { valid: false, discordId: '', exp: 0 }
  const token = (rawRefresh ?? extractRefreshToken(request)).trim()
  if (!token || !token.includes('.'))
    return { valid: false, discordId: '', exp: 0 }
  const [expStr, sig, tokenDiscordId = ''] = token.split('.')
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || Date.now() > exp)
    return { valid: false, discordId: '', exp: 0 }
  const payload = tokenDiscordId
    ? `refresh:${admin.username}:${exp}:${tokenDiscordId}`
    : `refresh:${admin.username}:${exp}`
  const expected = await hmacSign(
    `${getSecret(runtimeEnv, admin.passwordHash, admin.tokenVersion)}:refresh`,
    payload,
  )
  const a = new TextEncoder().encode(sig)
  const b = new TextEncoder().encode(expected)
  if (a.length !== b.length) return { valid: false, discordId: '', exp: 0 }
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  if (diff !== 0) return { valid: false, discordId: '', exp: 0 }
  if (tokenDiscordId) {
    const envIds = getEnvAllowedDiscordIds(runtimeEnv)
    if (
      !envIds.includes(tokenDiscordId) &&
      !(await isDiscordWhitelisted(db, tokenDiscordId))
    ) {
      return { valid: false, discordId: '', exp: 0 }
    }
  }
  return { valid: true, discordId: tokenDiscordId, exp }
}

export function extractToken(request: Request): {
  token: string
  isBearer: boolean
} {
  const authHeader = request.headers.get('authorization') || ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''
  if (bearer) return { token: bearer, isBearer: true }
  return { token: getRequestCookie(request, COOKIE_NAME), isBearer: false }
}

export async function isValidSession(
  request: Request,
  env?: Bindings,
): Promise<boolean> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const db = getDb(runtimeEnv)
  const admin = await getAdmin(db)
  if (!admin) return false
  const { token, isBearer } = extractToken(request)
  if (isBearer && !admin.apiEnabled) return false
  if (!token || !token.includes('.')) return false
  const [expStr, sig, tokenDiscordId] = token.split('.')
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || Date.now() > exp) return false
  const payload = tokenDiscordId
    ? `${admin.username}:${exp}:${tokenDiscordId}`
    : `${admin.username}:${exp}`
  const expected = await hmacSign(
    getSecret(runtimeEnv, admin.passwordHash, admin.tokenVersion),
    payload,
  )
  const a = new TextEncoder().encode(sig)
  const b = new TextEncoder().encode(expected)
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  if (diff !== 0) return false
  if (tokenDiscordId) {
    const envIds = getEnvAllowedDiscordIds(runtimeEnv)
    if (
      !envIds.includes(tokenDiscordId) &&
      !(await isDiscordWhitelisted(db, tokenDiscordId))
    ) {
      return false
    }
  }
  return true
}

export async function isOwnerSession(
  request: Request,
  env?: Bindings,
): Promise<boolean> {
  const runtimeEnv = env ?? getRuntimeEnv()
  if (!(await isValidSession(request, runtimeEnv))) return false
  const { token } = extractToken(request)
  const tokenDiscordId = token.split('.')[2] || ''
  if (!tokenDiscordId) return true
  const envIds = getEnvAllowedDiscordIds(runtimeEnv)
  return envIds.includes(tokenDiscordId)
}

export async function getSessionPermissions(
  request: Request,
  env?: Bindings,
): Promise<DiscordPermission[]> {
  const runtimeEnv = env ?? getRuntimeEnv()
  if (!(await isValidSession(request, runtimeEnv))) return []
  const { token } = extractToken(request)
  const tokenDiscordId = token.split('.')[2] || ''
  if (!tokenDiscordId) return [...DISCORD_PERMISSIONS]
  const envIds = getEnvAllowedDiscordIds(runtimeEnv)
  if (envIds.includes(tokenDiscordId)) return [...DISCORD_PERMISSIONS]
  const entry = await getDiscordWhitelistEntry(
    getDb(runtimeEnv),
    tokenDiscordId,
  )
  return entry ? entry.permissions : []
}

export function getFirstAllowedPath(perms: DiscordPermission[]): string {
  if (perms.includes('dashboard')) return '/dashboard'
  if (perms.includes('controls')) return '/overlay/control'
  if (perms.includes('config')) return '/dashboard/config'
  if (perms.includes('access')) return '/dashboard/access'
  return '/login?error=unauthorized'
}

export async function checkPagePermission(
  request: Request,
  env: Bindings | undefined,
  ...anyOf: DiscordPermission[]
): Promise<
  | {
      ok: true
      permissions: DiscordPermission[]
      sessionTimeoutMs: number
      isOwner: boolean
    }
  | { ok: false; redirectTo: string }
> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return { ok: false, redirectTo: '/setup' }
  if (!(await isValidSession(request, runtimeEnv)))
    return { ok: false, redirectTo: '/login' }
  const perms = await getSessionPermissions(request, runtimeEnv)
  if (anyOf.length > 0 && !anyOf.some((p) => perms.includes(p))) {
    const target = getFirstAllowedPath(perms)
    return {
      ok: false,
      redirectTo: target.includes('?') ? target : `${target}?error=forbidden`,
    }
  }
  return {
    ok: true,
    permissions: perms,
    sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
    isOwner: await isOwnerSession(request, runtimeEnv),
  }
}

export async function requireApiPermission(
  request: Request,
  env: Bindings | undefined,
  ...anyOf: DiscordPermission[]
): Promise<Response | null> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 401)
  const { isBearer } = extractToken(request)
  if (isBearer && !admin.apiEnabled) {
    return json({ ok: false, error: 'MANAGE_API_DISABLED' }, 403)
  }
  if (!(await isValidSession(request, runtimeEnv))) {
    return json({ ok: false, error: 'UNAUTHORIZED' }, 401)
  }
  if (anyOf.length > 0) {
    const perms = await getSessionPermissions(request, runtimeEnv)
    if (!anyOf.some((p) => perms.includes(p))) {
      return json({ ok: false, error: 'FORBIDDEN', required: anyOf }, 403)
    }
  }
  return null
}

export async function requireApiOwner(
  request: Request,
  env?: Bindings,
): Promise<Response | null> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  if (!(await isOwnerSession(request, runtimeEnv))) {
    return json({ ok: false, error: 'OWNER_REQUIRED' }, 403)
  }
  return null
}

function buildSessionCookies(
  request: Request,
  env: Bindings | undefined,
  token: string,
  refreshToken?: string,
): string[] {
  const isHttps = new URL(request.url).protocol === 'https:'
  const cookies = [
    serializeCookie(COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      path: '/',
      sameSite: 'Lax',
      maxAge: Math.floor(getSessionTimeoutMs(env) / 1000),
    }),
  ]
  if (refreshToken) {
    cookies.push(
      serializeCookie(REFRESH_COOKIE_NAME, refreshToken, {
        httpOnly: true,
        secure: isHttps,
        path: '/',
        sameSite: 'Lax',
        maxAge: Math.floor(getRefreshTimeoutMs(env) / 1000),
      }),
    )
  }
  return cookies
}

function clearSessionCookieHeaders(request?: Request): string[] {
  const isHttps = request ? new URL(request.url).protocol === 'https:' : false
  return [
    serializeCookie(COOKIE_NAME, '', {
      httpOnly: true,
      secure: isHttps,
      path: '/',
      sameSite: 'Lax',
      maxAge: 0,
    }),
    serializeCookie(REFRESH_COOKIE_NAME, '', {
      httpOnly: true,
      secure: isHttps,
      path: '/',
      sameSite: 'Lax',
      maxAge: 0,
    }),
  ]
}

function appendSetCookies(headers: Headers, cookies: string[]) {
  for (const c of cookies) headers.append('Set-Cookie', c)
}

function getDiscordRedirectUri(request: Request, env?: Bindings): string {
  const e = env ?? getRuntimeEnv()
  if (e.DISCORD_REDIRECT_URI) return e.DISCORD_REDIRECT_URI
  const u = new URL(request.url)
  return `${u.protocol}//${u.host}/auth/discord/callback`
}

export async function handleDiscordLogin(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const clientId = String(
    runtimeEnv.DISCORD_CLIENT_ID || runtimeEnv.VITE_DISCORD_CLIENT_ID || '',
  ).trim()
  const clientSecret = String(runtimeEnv.DISCORD_CLIENT_SECRET || '').trim()
  if (!clientId || !clientSecret) {
    return redirectResponse('/login?error=not_configured')
  }
  const state = toHex(crypto.getRandomValues(new Uint8Array(16)))
  const redirectUri = getDiscordRedirectUri(request, runtimeEnv)
  const stateCookie = serializeCookie('discord_oauth_state', state, {
    httpOnly: true,
    secure: new URL(request.url).protocol === 'https:',
    path: '/',
    sameSite: 'Lax',
    maxAge: 300,
  })
  const url = `https://discord.com/api/oauth2/authorize?client_id=${encodeURIComponent(
    clientId,
  )}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=identify&prompt=consent&state=${encodeURIComponent(state)}`
  return redirectResponse(url, 302, [stateCookie])
}

export async function handleDiscordCallback(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const u = new URL(request.url)
  const queryState = u.searchParams.get('state') || ''
  const cookieState = getRequestCookie(request, 'discord_oauth_state')
  const clearStateCookie = serializeCookie('discord_oauth_state', '', {
    httpOnly: true,
    secure: u.protocol === 'https:',
    path: '/',
    sameSite: 'Lax',
    maxAge: 0,
  })

  if (u.searchParams.get('error')) {
    return redirectResponse('/login?error=cancelled', 302, [clearStateCookie])
  }
  if (!queryState || !cookieState || queryState !== cookieState) {
    return redirectResponse('/login?error=state_mismatch', 302, [
      clearStateCookie,
    ])
  }

  const code = u.searchParams.get('code')
  if (!code) {
    return redirectResponse('/login?error=no_code', 302, [clearStateCookie])
  }

  const clientId = String(
    runtimeEnv.DISCORD_CLIENT_ID || runtimeEnv.VITE_DISCORD_CLIENT_ID || '',
  ).trim()
  const clientSecret = String(runtimeEnv.DISCORD_CLIENT_SECRET || '').trim()
  if (!clientId || !clientSecret) {
    return redirectResponse('/login?error=not_configured', 302, [
      clearStateCookie,
    ])
  }

  const redirectUri = getDiscordRedirectUri(request, runtimeEnv)
  const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }).toString(),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)

  if (!tokenRes || !tokenRes.ok) {
    return redirectResponse('/login?error=token_failed', 302, [
      clearStateCookie,
    ])
  }

  const tokenData = await readJson(tokenRes)
  const accessToken = tokenData.access_token
  if (!accessToken) {
    return redirectResponse('/login?error=token_failed', 302, [
      clearStateCookie,
    ])
  }

  const userRes = await fetch('https://discord.com/api/users/@me', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)

  if (!userRes || !userRes.ok) {
    return redirectResponse('/login?error=user_failed', 302, [clearStateCookie])
  }

  const userData = await readJson(userRes)
  const discordId = String(userData.id || '').trim()
  const rawHandle = String(userData.username || '').trim()
  const globalName = String(userData.global_name || '').trim()
  const discordUsername =
    globalName && rawHandle && globalName !== rawHandle
      ? `${globalName} (@${rawHandle})`
      : rawHandle
        ? `@${rawHandle}`
        : globalName || `discord_${discordId.slice(-4)}`

  if (!discordId) {
    return redirectResponse('/login?error=user_failed', 302, [clearStateCookie])
  }

  const db = getDb(runtimeEnv)
  const allowedList = getEnvAllowedDiscordIds(runtimeEnv)
  const dbWhitelist = await listDiscordWhitelist(db)
  const inEnv = allowedList.includes(discordId)
  const existingEntry = dbWhitelist.find((x) => x.discordId === discordId)
  const inDb = Boolean(existingEntry)

  if (!inEnv && !inDb) {
    return redirectResponse('/login?error=unauthorized', 302, [
      clearStateCookie,
    ])
  }

  await saveAdminDiscord(db, discordUsername, inEnv ? discordId : '')
  if (inDb) {
    await updateDiscordWhitelistEntry(db, discordId, {
      username: discordUsername,
    })
  }
  const currentAdmin = await getAdmin(db)
  const sessionUser = currentAdmin?.username || discordUsername
  const passwordHash =
    currentAdmin?.passwordHash ||
    `discord:${toHex(crypto.getRandomValues(new Uint8Array(32)))}`
  const tokenVersion = currentAdmin?.tokenVersion || 1
  const [token, refreshToken] = await Promise.all([
    createSessionToken(
      runtimeEnv,
      sessionUser,
      passwordHash,
      tokenVersion,
      discordId,
    ),
    createRefreshToken(
      runtimeEnv,
      sessionUser,
      passwordHash,
      tokenVersion,
      discordId,
    ),
  ])

  const effectivePerms: DiscordPermission[] = inEnv
    ? [...DISCORD_PERMISSIONS]
    : existingEntry?.permissions || DEFAULT_DISCORD_PERMISSIONS
  return redirectResponse(getFirstAllowedPath(effectivePerms), 302, [
    clearStateCookie,
    ...buildSessionCookies(request, runtimeEnv, token, refreshToken),
  ])
}

export function handleLogoutRedirect(request?: Request): Response {
  return redirectResponse('/login', 302, clearSessionCookieHeaders(request))
}

export async function handleManageTtsGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const ttsConfig = await resolveTtsConfig(runtimeEnv)
  return json({
    ok: true,
    ...toPublicTtsSettings(ttsConfig),
    voices: EDGE_TTS_VOICES,
  })
}

export async function handleManageTtsPut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'config')
  if (authErr) return authErr
  const body = await readJson(request)
  const current = await resolveTtsConfig(runtimeEnv)
  if (
    typeof body.externalUrl === 'string' &&
    body.externalUrl.trim() &&
    !normalizeExternalTtsUrl(body.externalUrl)
  ) {
    return json({ ok: false, error: 'INVALID_TTS_URL' }, 400)
  }
  const nextEnabled =
    typeof body.enabled === 'boolean' ? body.enabled : current.enabled
  const provider =
    body.provider !== undefined
      ? normalizeTtsProvider(body.provider)
      : current.provider
  const voice =
    typeof body.voice === 'string' && body.voice ? body.voice : current.voice
  const rate = typeof body.rate === 'string' ? body.rate : current.rate
  const pitch = typeof body.pitch === 'string' ? body.pitch : current.pitch
  const externalUrl =
    typeof body.externalUrl === 'string'
      ? normalizeExternalTtsUrl(body.externalUrl)
      : current.externalUrl
  const externalVoice =
    typeof body.externalVoice === 'string' && body.externalVoice.trim()
      ? normalizeExternalTtsVoice(body.externalVoice)
      : current.externalVoice
  const externalSpeed =
    body.externalSpeed !== undefined
      ? normalizeExternalTtsSpeed(body.externalSpeed)
      : current.externalSpeed
  const updated = await updateTtsConfig(runtimeEnv, {
    enabled: nextEnabled,
    provider,
    voice,
    rate,
    pitch,
    externalUrl,
    ...(typeof body.externalToken === 'string' && body.externalToken.trim()
      ? { externalToken: body.externalToken.trim() }
      : {}),
    ...(body.clearExternalToken === true ? { clearExternalToken: true } : {}),
    externalVoice,
    externalSpeed,
  })
  return json({
    ok: true,
    ...toPublicTtsSettings(updated),
    overlayStatus: getOverlayStatus(),
  })
}

export async function handleManageFilterGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const filterConfig = await resolveFilterConfig(runtimeEnv)
  return json({
    ok: true,
    ...filterConfig,
    defaultCount: DEFAULT_BLOCKED_WORDS.length,
  })
}

export async function handleManageFilterPut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'config')
  if (authErr) return authErr
  const body = await readJson(request)
  const current = await resolveFilterConfig(runtimeEnv)
  const nextEnabled =
    typeof body.enabled === 'boolean' ? body.enabled : current.enabled
  const words = typeof body.words === 'string' ? body.words : current.words
  const action =
    body.action === 'mute' || body.action === 'censor'
      ? body.action
      : current.action
  const updated = await updateFilterConfig(runtimeEnv, {
    enabled: nextEnabled,
    words,
    action,
  })
  return json({
    ok: true,
    ...updated,
    defaultCount: DEFAULT_BLOCKED_WORDS.length,
    overlayStatus: getOverlayStatus(),
  })
}

export async function handleManageSlipGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const dbCfg = await getSlipVerifyConfig(getDb(runtimeEnv))
  const envKey = getConfig(runtimeEnv).s2sKey
  return json({
    ok: true,
    ...toPublicSlipVerifySettings(dbCfg, envKey),
  })
}

export async function handleManageSlipPut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'config')
  if (authErr) return authErr
  const body = await readJson(request)
  if (
    body.provider !== undefined &&
    (typeof body.provider !== 'string' ||
      !SLIP_PROVIDERS.includes(
        body.provider.trim().toLowerCase() as SlipProvider,
      ))
  ) {
    return json({ ok: false, error: 'INVALID_SLIP_PROVIDER' }, 400)
  }
  if (
    typeof body.branchId === 'string' &&
    body.branchId.trim() &&
    !normalizeSlipBranchId(body.branchId)
  ) {
    return json({ ok: false, error: 'INVALID_BRANCH_ID' }, 400)
  }
  if (
    typeof body.customBankUrl === 'string' &&
    body.customBankUrl.trim() &&
    !normalizeSlipUrl(body.customBankUrl)
  ) {
    return json({ ok: false, error: 'INVALID_SLIP_URL' }, 400)
  }
  if (
    typeof body.customTrueMoneyUrl === 'string' &&
    body.customTrueMoneyUrl.trim() &&
    !normalizeSlipUrl(body.customTrueMoneyUrl)
  ) {
    return json({ ok: false, error: 'INVALID_SLIP_URL' }, 400)
  }
  if (
    typeof body.customHeader === 'string' &&
    body.customHeader.trim() &&
    !normalizeSlipHeaderName(body.customHeader)
  ) {
    return json({ ok: false, error: 'INVALID_SLIP_HEADER' }, 400)
  }
  if (
    typeof body.customField === 'string' &&
    body.customField.trim() &&
    !normalizeSlipFieldName(body.customField)
  ) {
    return json({ ok: false, error: 'INVALID_SLIP_FIELD' }, 400)
  }

  const updated = await setSlipVerifyConfig(getDb(runtimeEnv), {
    ...(body.provider !== undefined
      ? { provider: normalizeSlipProvider(body.provider) }
      : {}),
    ...(typeof body.apiKey === 'string' && body.apiKey.trim()
      ? { apiKey: body.apiKey.trim() }
      : {}),
    ...(body.clearApiKey === true ? { clearApiKey: true } : {}),
    ...(typeof body.branchId === 'string'
      ? { branchId: normalizeSlipBranchId(body.branchId) }
      : {}),
    ...(typeof body.customBankUrl === 'string'
      ? { customBankUrl: normalizeSlipUrl(body.customBankUrl) }
      : {}),
    ...(typeof body.customTrueMoneyUrl === 'string'
      ? { customTrueMoneyUrl: normalizeSlipUrl(body.customTrueMoneyUrl) }
      : {}),
    ...(typeof body.customHeader === 'string'
      ? { customHeader: normalizeSlipHeaderName(body.customHeader) || 'x-api-key' }
      : {}),
    ...(typeof body.customField === 'string'
      ? { customField: normalizeSlipFieldName(body.customField) || 'image' }
      : {}),
  })

  return json({
    ok: true,
    ...toPublicSlipVerifySettings(updated, getConfig(runtimeEnv).s2sKey),
  })
}

async function guardAccessMutation(
  request: Request,
  env: Bindings | undefined,
  db: ReturnType<typeof getDb>,
  targetId: string,
  nextPermissions?: DiscordPermission[],
  isDelete = false,
): Promise<{ status: 400 | 403; error: string } | null> {
  const envIds = getEnvAllowedDiscordIds(env)
  if (envIds.includes(targetId))
    return { status: 400, error: 'CANNOT_MODIFY_OWNER' }
  const tokenDiscordId = extractToken(request).token.split('.')[2] || ''
  if (isDelete && targetId === tokenDiscordId)
    return { status: 400, error: 'CANNOT_REMOVE_SELF' }
  if (await isOwnerSession(request, env)) return null
  if (targetId === tokenDiscordId)
    return { status: 403, error: 'CANNOT_MODIFY_SELF' }
  const [existing, callerPerms] = await Promise.all([
    getDiscordWhitelistEntry(db, targetId),
    getSessionPermissions(request, env),
  ])
  if (
    existing?.permissions.includes('access') ||
    nextPermissions?.includes('access')
  ) {
    return { status: 403, error: 'OWNER_REQUIRED' }
  }
  if (
    existing?.permissions.some((p) => !callerPerms.includes(p)) ||
    nextPermissions?.some((p) => !callerPerms.includes(p))
  ) {
    return { status: 403, error: 'FORBIDDEN' }
  }
  return null
}

export async function handleManageSetup(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const existing = await getAdmin(getDb(runtimeEnv))
  if (existing) return json({ ok: false, error: 'ADMIN_ALREADY_EXISTS' }, 409)

  const body = await readJson(request)
  const setupSecret = runtimeEnv.SESSION_SECRET || ''
  const suppliedSecret = String(
    request.headers.get('x-setup-token') || body.setupToken || '',
  )
  if (!setupSecret || suppliedSecret !== setupSecret) {
    return json(
      {
        ok: false,
        error: setupSecret ? 'INVALID_SETUP_TOKEN' : 'SETUP_DISABLED',
      },
      403,
    )
  }

  const username = String(body.username || '')
    .trim()
    .slice(0, 50)
  const password = String(body.password || '')
  if (!username || password.length < 8 || password.length > 128) {
    return json({ ok: false, error: 'INVALID_CREDENTIALS_FORMAT' }, 400)
  }

  const passwordHash = await hashPassword(password)
  if (!(await createAdmin(getDb(runtimeEnv), username, passwordHash))) {
    return json({ ok: false, error: 'SETUP_FAILED' }, 409)
  }

  const [token, refreshToken] = await Promise.all([
    createSessionToken(runtimeEnv, username, passwordHash),
    createRefreshToken(runtimeEnv, username, passwordHash),
  ])
  const headers = new Headers()
  appendSetCookies(
    headers,
    buildSessionCookies(request, runtimeEnv, token, refreshToken),
  )
  return json(
    {
      ok: true,
      username,
      token,
      refreshToken,
      sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
      expiresAt: Number(token.split('.')[0]),
      refreshExpiresAt: Number(refreshToken.split('.')[0]),
    },
    200,
    headers,
  )
}

export async function handleManageLogin(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 400)
  if (!admin.apiEnabled)
    return json({ ok: false, error: 'MANAGE_API_DISABLED' }, 403)

  const ip = request.headers.get('cf-connecting-ip') || 'local'
  const now = Date.now()
  if (loginAttempts.size > 500) {
    for (const [k, v] of loginAttempts)
      if (now >= v.resetAt) loginAttempts.delete(k)
  }
  const rate = loginAttempts.get(ip)
  const globalRate = loginAttempts.get('__global__')
  if (
    (rate && now < rate.resetAt && rate.count >= 3) ||
    (globalRate && now < globalRate.resetAt && globalRate.count >= 5)
  ) {
    return json({ ok: false, error: 'RATE_LIMITED' }, 429)
  }

  const body = await readJson(request)
  const username = String(body.username || '').trim()
  const password = String(body.password || '')

  if (!username || password.length > 128) {
    return json({ ok: false, error: 'INVALID_CREDENTIALS' }, 401)
  }

  if (
    username === admin.username &&
    (await verifyPassword(username, password, admin.passwordHash))
  ) {
    loginAttempts.delete(ip)
    loginAttempts.delete('__global__')
    const [token, refreshToken] = await Promise.all([
      createSessionToken(
        runtimeEnv,
        admin.username,
        admin.passwordHash,
        admin.tokenVersion,
      ),
      createRefreshToken(
        runtimeEnv,
        admin.username,
        admin.passwordHash,
        admin.tokenVersion,
      ),
    ])
    const headers = new Headers()
    appendSetCookies(
      headers,
      buildSessionCookies(request, runtimeEnv, token, refreshToken),
    )
    return json(
      {
        ok: true,
        username: admin.username,
        token,
        refreshToken,
        tokenVersion: admin.tokenVersion,
        sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
        expiresAt: Number(token.split('.')[0]),
        refreshExpiresAt: Number(refreshToken.split('.')[0]),
      },
      200,
      headers,
    )
  }

  loginAttempts.set(ip, {
    count: rate && now < rate.resetAt ? rate.count + 1 : 1,
    resetAt: rate && now < rate.resetAt ? rate.resetAt : now + 60_000,
  })
  loginAttempts.set('__global__', {
    count: globalRate && now < globalRate.resetAt ? globalRate.count + 1 : 1,
    resetAt:
      globalRate && now < globalRate.resetAt
        ? globalRate.resetAt
        : now + 60_000,
  })
  return json({ ok: false, error: 'INVALID_CREDENTIALS' }, 401)
}

export function handleManageLogout(request?: Request): Response {
  const headers = new Headers()
  appendSetCookies(headers, clearSessionCookieHeaders(request))
  return json({ ok: true }, 200, headers)
}

export async function handleManageAuthStatus(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  const authenticated = await isValidSession(request, runtimeEnv)
  const { token, isBearer } = extractToken(request)
  const exp =
    authenticated && token.includes('.') ? Number(token.split('.')[0]) : null
  const refreshCheck = await verifyRefreshToken(request, runtimeEnv)
  const isOwner = authenticated
    ? await isOwnerSession(request, runtimeEnv)
    : false
  const ip = request.headers.get('cf-connecting-ip') || 'local'
  const rate = loginAttempts.get(ip)
  const rateLimited = Boolean(
    rate && Date.now() < rate.resetAt && rate.count >= 3,
  )
  return json({
    ok: true,
    setupRequired: !admin,
    authenticated,
    role: authenticated ? (isOwner ? 'owner' : 'member') : null,
    authMethod: authenticated ? (isBearer ? 'bearer' : 'cookie') : null,
    username: authenticated ? admin?.username : undefined,
    apiEnabled: admin?.apiEnabled ?? true,
    tokenVersion: authenticated ? admin?.tokenVersion : undefined,
    sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
    expiresAt: exp,
    hasRefreshToken: refreshCheck.valid,
    refreshExpiresAt: refreshCheck.valid ? refreshCheck.exp : null,
    rateLimited,
  })
}

export async function handleManageAuthRefresh(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 400)
  const { isBearer } = extractToken(request)
  const body = await readJson(request)
  const hasExplicitRefresh = Boolean(
    (typeof body.refreshToken === 'string' && body.refreshToken.trim()) ||
    (typeof body.refresh_token === 'string' && body.refresh_token.trim()) ||
    (request.headers.get('x-refresh-token') || '').trim(),
  )
  if ((isBearer || hasExplicitRefresh) && !admin.apiEnabled) {
    return json({ ok: false, error: 'MANAGE_API_DISABLED' }, 403)
  }
  const rawRefresh = extractRefreshToken(
    request,
    body.refreshToken || body.refresh_token,
  )
  const refreshCheck = await verifyRefreshToken(request, runtimeEnv, rawRefresh)
  let tokenDiscordId = ''
  if (refreshCheck.valid) {
    tokenDiscordId = refreshCheck.discordId
  } else if (await isValidSession(request, runtimeEnv)) {
    tokenDiscordId = extractToken(request).token.split('.')[2] || ''
  } else {
    const headers = new Headers()
    appendSetCookies(headers, clearSessionCookieHeaders(request))
    return json({ ok: false, error: 'INVALID_REFRESH_TOKEN' }, 401, headers)
  }

  const [token, refreshToken] = await Promise.all([
    createSessionToken(
      runtimeEnv,
      admin.username,
      admin.passwordHash,
      admin.tokenVersion,
      tokenDiscordId,
    ),
    createRefreshToken(
      runtimeEnv,
      admin.username,
      admin.passwordHash,
      admin.tokenVersion,
      tokenDiscordId,
    ),
  ])
  const headers = new Headers()
  appendSetCookies(
    headers,
    buildSessionCookies(request, runtimeEnv, token, refreshToken),
  )
  return json(
    {
      ok: true,
      username: admin.username,
      token,
      refreshToken,
      tokenVersion: admin.tokenVersion,
      sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
      expiresAt: Number(token.split('.')[0]),
      refreshExpiresAt: Number(refreshToken.split('.')[0]),
    },
    200,
    headers,
  )
}

export async function handleManageAuthRevoke(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const ownerErr = await requireApiOwner(request, runtimeEnv)
  if (ownerErr) return ownerErr
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 400)
  const body = await readJson(request)
  const keepCurrent = Boolean(body.keepCurrent)
  const tokenDiscordId = extractToken(request).token.split('.')[2] || ''
  const nextVersion = await bumpTokenVersion(getDb(runtimeEnv))
  if (keepCurrent) {
    const [token, refreshToken] = await Promise.all([
      createSessionToken(
        runtimeEnv,
        admin.username,
        admin.passwordHash,
        nextVersion,
        tokenDiscordId,
      ),
      createRefreshToken(
        runtimeEnv,
        admin.username,
        admin.passwordHash,
        nextVersion,
        tokenDiscordId,
      ),
    ])
    const headers = new Headers()
    appendSetCookies(
      headers,
      buildSessionCookies(request, runtimeEnv, token, refreshToken),
    )
    return json(
      {
        ok: true,
        revoked: true,
        tokenVersion: nextVersion,
        token,
        refreshToken,
        sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
        expiresAt: Number(token.split('.')[0]),
        refreshExpiresAt: Number(refreshToken.split('.')[0]),
      },
      200,
      headers,
    )
  }
  const headers = new Headers()
  appendSetCookies(headers, clearSessionCookieHeaders(request))
  return json(
    { ok: true, revoked: true, tokenVersion: nextVersion },
    200,
    headers,
  )
}

export async function handleManageAuthConfig(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const ownerErr = await requireApiOwner(request, runtimeEnv)
  if (ownerErr) return ownerErr
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 400)
  const body = await readJson(request)
  let apiEnabled = admin.apiEnabled
  if (typeof body.apiEnabled === 'boolean') {
    apiEnabled = await setApiEnabled(getDb(runtimeEnv), body.apiEnabled)
  }
  if (body.unlockRateLimit) {
    loginAttempts.clear()
  }
  return json({
    ok: true,
    apiEnabled,
    tokenVersion: admin.tokenVersion,
    rateLimitCleared: Boolean(body.unlockRateLimit),
  })
}

export async function handleManageMe(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const [admin, stats, ttsEnabled, permissions] = await Promise.all([
    getAdmin(getDb(runtimeEnv)),
    getDonationStats(getDb(runtimeEnv)),
    resolveTtsEnabled(runtimeEnv),
    getSessionPermissions(request, runtimeEnv),
  ])
  return json({
    ok: true,
    username: admin?.username,
    permissions,
    ttsEnabled,
    stats,
    overlayStatus: getOverlayStatus(),
  })
}

export async function handleManageCredentials(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const ownerErr = await requireApiOwner(request, runtimeEnv)
  if (ownerErr) return ownerErr
  const admin = await getAdmin(getDb(runtimeEnv))
  if (!admin) return json({ ok: false, error: 'SETUP_REQUIRED' }, 400)

  const body = await readJson(request)
  const currentPassword = String(body.currentPassword || '')
  const newUsername = String(body.username || admin.username)
    .trim()
    .slice(0, 50)
  const newPassword = String(body.newPassword || '')

  if (
    !(await verifyPassword(admin.username, currentPassword, admin.passwordHash))
  ) {
    return json({ ok: false, error: 'INVALID_CURRENT_PASSWORD' }, 401)
  }
  if (
    !newUsername ||
    currentPassword.length > 128 ||
    (newPassword && (newPassword.length < 8 || newPassword.length > 128))
  ) {
    return json({ ok: false, error: 'INVALID_CREDENTIALS_FORMAT' }, 400)
  }

  const nextHash = newPassword
    ? await hashPassword(newPassword)
    : admin.passwordHash
  if (!(await updateAdmin(getDb(runtimeEnv), newUsername, nextHash))) {
    return json({ ok: false, error: 'UPDATE_FAILED' }, 500)
  }

  const tokenDiscordId = extractToken(request).token.split('.')[2] || ''
  const nextVersion = newPassword
    ? await bumpTokenVersion(getDb(runtimeEnv))
    : admin.tokenVersion
  const [token, refreshToken] = await Promise.all([
    createSessionToken(
      runtimeEnv,
      newUsername,
      nextHash,
      nextVersion,
      tokenDiscordId,
    ),
    createRefreshToken(
      runtimeEnv,
      newUsername,
      nextHash,
      nextVersion,
      tokenDiscordId,
    ),
  ])
  const headers = new Headers()
  appendSetCookies(
    headers,
    buildSessionCookies(request, runtimeEnv, token, refreshToken),
  )
  return json(
    {
      ok: true,
      username: newUsername,
      token,
      refreshToken,
      tokenVersion: nextVersion,
      sessionTimeoutMs: getSessionTimeoutMs(runtimeEnv),
      expiresAt: Number(token.split('.')[0]),
      refreshExpiresAt: Number(refreshToken.split('.')[0]),
    },
    200,
    headers,
  )
}

export async function handleManageDonationsGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'dashboard')
  if (authErr) return authErr
  const u = new URL(request.url)
  const rawLimit = Number(u.searchParams.get('limit') || 100)
  const limit = Math.min(
    500,
    Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 100),
  )
  const rawSince = Number(u.searchParams.get('since') || 0)
  const since = Number.isFinite(rawSince) ? Math.max(0, rawSince) : 0
  const includeTest =
    u.searchParams.get('includeTest') === '1' ||
    u.searchParams.get('includeTest') === 'true'
  const [items, stats] = await Promise.all([
    listDonations(getDb(runtimeEnv), limit, since, includeTest),
    getDonationStats(getDb(runtimeEnv)),
  ])
  return json({ ok: true, stats, items })
}

export async function handleManageDonationsExport(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'dashboard')
  if (authErr) return authErr
  const u = new URL(request.url)
  const from = String(u.searchParams.get('from') || '').trim()
  const to = String(u.searchParams.get('to') || '').trim()
  const dateRe = /^\d{4}-\d{2}-\d{2}$/
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return json({ ok: false, error: 'INVALID_DATE_RANGE' }, 400)
  }
  const tz = resolveTimezone(runtimeEnv)
  const all = await listAllNonTestDonations(getDb(runtimeEnv))
  const filtered = all.filter((d) => {
    const dateKey = formatDateKey(d.createdAt, tz)
    if (from && dateKey < from) return false
    if (to && dateKey > to) return false
    return true
  })
  if (filtered.length === 0) {
    return json({ ok: false, error: 'NO_DATA_IN_RANGE' }, 404)
  }
  const esc = (v: unknown) => {
    let s = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }
  const lines = ['date,time,donor,amount_thb,channel,trans_ref,message']
  for (const d of filtered) {
    lines.push(
      [
        esc(formatDateKey(d.createdAt, tz)),
        esc(formatTimeInTz(d.createdAt, tz, 'en-GB')),
        esc(d.donor),
        esc(d.amount),
        esc(d.type === 'truemoney' ? 'TRUEMONEY' : 'BANK/PP'),
        esc(d.transRef || ''),
        esc(d.message || ''),
      ].join(','),
    )
  }
  const labelFrom =
    from || formatDateKey(filtered[filtered.length - 1].createdAt, tz)
  const labelTo = to || formatDateKey(filtered[0].createdAt, tz)
  return new Response('\uFEFF' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="donations_${labelFrom}_to_${labelTo}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function handleManageDonationDelete(
  request: Request,
  id: string,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'dashboard')
  if (authErr) return authErr
  const deleted = await deleteDonation(getDb(runtimeEnv), id)
  if (!deleted) return json({ ok: false, error: 'NOT_FOUND' }, 404)
  return json({ ok: true, id })
}

export async function handleManageSubathonGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const state = await getSubathonState(getDb(runtimeEnv))
  return json({ ok: true, state })
}

export async function handleManageSubathonPut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'controls')
  if (authErr) return authErr
  const body = await readJson(request)
  const subathonState = await applySubathonCommand(getDb(runtimeEnv), {
    cmd: 'set',
    ...body,
  })
  const payload = {
    action: 'subathon',
    cmd: 'set',
    ...body,
    subathonState,
    timestamp: Date.now(),
  }
  broadcastControl(payload)
  return json({ ok: true, state: subathonState })
}

export async function handleManageOverlayGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  await resolveTtsEnabled(runtimeEnv)
  return json({ ok: true, ...getOverlayStatus() })
}

export async function handleManageOverlayControl(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  return handleEventsControl(request, env)
}

export async function handleManageAccessGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'access')
  if (authErr) return authErr
  const items = await listDiscordWhitelist(getDb(runtimeEnv))
  return json({ ok: true, envIds: getEnvAllowedDiscordIds(runtimeEnv), items })
}

export async function handleManageAccessPost(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'access')
  if (authErr) return authErr
  const body = await readJson(request)
  const discordId = String(body.discordId || body.discord_user_id || '').trim()
  const note = String(body.note || '')
    .trim()
    .slice(0, 100)
  let username =
    body.username !== undefined
      ? String(body.username || '')
          .trim()
          .slice(0, 80)
      : undefined
  if (!/^\d{15,22}$/.test(discordId)) {
    return json({ ok: false, error: 'INVALID_DISCORD_ID' }, 400)
  }
  const db = getDb(runtimeEnv)
  const isOwner = await isOwnerSession(request, runtimeEnv)
  const permissions =
    body.permissions !== undefined
      ? parseDiscordPermissions(body.permissions)
      : isOwner
        ? DEFAULT_DISCORD_PERMISSIONS
        : (await getSessionPermissions(request, runtimeEnv)).filter(
            (p) => p !== 'access',
          )
  const guardErr = await guardAccessMutation(
    request,
    runtimeEnv,
    db,
    discordId,
    permissions,
  )
  if (guardErr)
    return json({ ok: false, error: guardErr.error }, guardErr.status)
  if (!username && runtimeEnv.DISCORD_BOT_TOKEN) {
    const botRes = await fetch(
      `https://discord.com/api/v10/users/${discordId}`,
      {
        headers: { Authorization: `Bot ${runtimeEnv.DISCORD_BOT_TOKEN}` },
        signal: AbortSignal.timeout(4000),
      },
    ).catch(() => null)
    if (botRes?.ok) {
      const u = await readJson(botRes)
      const handle = String(u.username || '').trim()
      const globalName = String(u.global_name || '').trim()
      username =
        globalName && handle && globalName !== handle
          ? `${globalName} (@${handle})`
          : handle
            ? `@${handle}`
            : globalName || undefined
    }
  }
  await addDiscordWhitelist(db, discordId, note, username, permissions)
  const items = await listDiscordWhitelist(db)
  return json({
    ok: true,
    discordId,
    envIds: getEnvAllowedDiscordIds(runtimeEnv),
    items,
  })
}

export async function handleManageAccessPatch(
  request: Request,
  id: string,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'access')
  if (authErr) return authErr
  const cleanId = String(id || '').trim()
  const body = await readJson(request)
  const db = getDb(runtimeEnv)
  const permissions =
    body.permissions !== undefined
      ? parseDiscordPermissions(body.permissions)
      : undefined
  const guardErr = await guardAccessMutation(
    request,
    runtimeEnv,
    db,
    cleanId,
    permissions,
  )
  if (guardErr)
    return json({ ok: false, error: guardErr.error }, guardErr.status)
  const username =
    body.username !== undefined
      ? String(body.username || '')
          .trim()
          .slice(0, 80)
      : undefined
  const note =
    body.note !== undefined
      ? String(body.note || '')
          .trim()
          .slice(0, 100)
      : undefined
  const updated = await updateDiscordWhitelistEntry(db, cleanId, {
    username,
    note,
    permissions,
  })
  if (!updated) return json({ ok: false, error: 'NOT_FOUND' }, 404)
  const items = await listDiscordWhitelist(db)
  return json({
    ok: true,
    id: cleanId,
    envIds: getEnvAllowedDiscordIds(runtimeEnv),
    items,
  })
}

export async function handleManageAccessDelete(
  request: Request,
  id: string,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'access')
  if (authErr) return authErr
  const cleanId = String(id || '').trim()
  const db = getDb(runtimeEnv)
  const guardErr = await guardAccessMutation(
    request,
    runtimeEnv,
    db,
    cleanId,
    undefined,
    true,
  )
  if (guardErr)
    return json({ ok: false, error: guardErr.error }, guardErr.status)
  const removed = await removeDiscordWhitelist(db, cleanId)
  if (!removed) return json({ ok: false, error: 'NOT_FOUND' }, 404)
  const items = await listDiscordWhitelist(db)
  return json({
    ok: true,
    id: cleanId,
    envIds: getEnvAllowedDiscordIds(runtimeEnv),
    items,
  })
}

export async function handleManageDonateGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const donateEnabled = await resolveDonateEnabled(runtimeEnv)
  return json({ ok: true, donateEnabled, overlayStatus: getOverlayStatus() })
}

export async function handleManageDonatePut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(
    request,
    runtimeEnv,
    'dashboard',
    'config',
  )
  if (authErr) return authErr
  const body = await readJson(request)
  const current = await resolveDonateEnabled(runtimeEnv)
  const nextEnabled =
    typeof body.enabled === 'boolean' ? body.enabled : !current
  const donateEnabled = await updateDonateEnabled(runtimeEnv, nextEnabled)
  return json({ ok: true, donateEnabled, overlayStatus: getOverlayStatus() })
}

export async function handleManageThemeGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const theme = await resolveThemeConfig(runtimeEnv)
  return json({
    ok: true,
    ...theme,
    flavors: CATPPUCCIN_FLAVORS,
    accents: CATPPUCCIN_ACCENTS,
    overlayStatus: getOverlayStatus(),
  })
}

export async function handleManageThemePut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'config')
  if (authErr) return authErr
  const body = await readJson(request)
  const updated = await updateThemeConfig(runtimeEnv, {
    flavor: body.flavor,
    accent: body.accent,
  })
  return json({ ok: true, ...updated, overlayStatus: getOverlayStatus() })
}

export async function handleManageHeaderGet(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv)
  if (authErr) return authErr
  const header = await resolveHeaderConfig(runtimeEnv)
  return json({ ok: true, ...header, overlayStatus: getOverlayStatus() })
}

export async function handleManageHeaderPut(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'config')
  if (authErr) return authErr
  const body = await readJson(request)
  const updated = await updateHeaderConfig(runtimeEnv, {
    siteTitle: body.siteTitle,
    headerTitle: body.headerTitle,
    headerSubtitle: body.headerSubtitle,
  })
  return json({ ok: true, ...updated, overlayStatus: getOverlayStatus() })
}
