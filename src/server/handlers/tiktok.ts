import '@tanstack/react-start/server-only'
import { getDb } from '../../db/client'
import {
  extractToken,
  getTikTokWebhookKey,
  isValidSession,
  requireApiPermission,
} from './auth'
import type { Bindings } from '../core/config'
import {
  addSubathonDonation,
  applySubathonCommand,
  getSubathonState,
} from '../db/queries'
import type { AppDatabase, SubathonState } from '../db/queries'
import { getRuntimeEnv } from '../core/env'
import { broadcastControl } from './events'
import { json } from '../core/http'
import { readJson } from '../../lib/json'

const seenGiftIds = new Set<string>()
let lastLiveCheckAt = 0
let lastWebhookLiveAt = 0
let lastCheckedUsername = ''
const LIVE_CHECK_TTL_MS = 15_000
const WEBHOOK_OVERRIDE_TTL_MS = 120_000

function sanitizeText(val: unknown, maxLen = 50): string {
  return String(val || '')
    .replace(
      // eslint-disable-next-line no-control-regex
      /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/g,
      '',
    )
    .trim()
    .slice(0, maxLen)
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function isAuthorizedWebhook(
  request: Request,
  env: Bindings | undefined,
  body: Record<string, any>,
): Promise<boolean> {
  const { isBearer } = extractToken(request)
  const originHeader = request.headers.get('origin') || ''
  const isSafeOriginPost =
    request.method.toUpperCase() === 'POST' &&
    (request.headers.get('sec-fetch-site') === 'same-origin' ||
      originHeader === new URL(request.url).origin)
  if ((isBearer || isSafeOriginPost) && (await isValidSession(request, env)))
    return true
  const expectedKey = await getTikTokWebhookKey(env)
  const authHeader = request.headers.get('authorization') || ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''
  const u = new URL(request.url)
  const candidate = String(
    u.searchParams.get('key') ||
      u.searchParams.get('token') ||
      request.headers.get('x-webhook-key') ||
      request.headers.get('x-tiktok-key') ||
      body.key ||
      body.secret ||
      bearer ||
      '',
  ).trim()
  return safeEqual(candidate, expectedKey)
}

export async function checkTikTokUserLive(
  rawUsername: string,
): Promise<boolean | null> {
  const username = String(rawUsername || '')
    .replace(/^@+/, '')
    .trim()
  if (!username || !/^[a-zA-Z0-9._]{1,64}$/.test(username)) return null

  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: 'https://www.tiktok.com/',
  }

  try {
    const apiUrl = `https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=${encodeURIComponent(username)}`
    const res = await fetch(apiUrl, {
      headers,
      signal: AbortSignal.timeout(5000),
    })
    if (res.ok) {
      const jsonBody = await readJson<Record<string, any> | null>(res, null)
      const roomStatus =
        jsonBody?.data?.liveRoom?.status ?? jsonBody?.data?.user?.status
      if (typeof roomStatus === 'number') {
        return roomStatus === 2
      }
    }
  } catch {}

  try {
    const pageUrl = `https://www.tiktok.com/@${encodeURIComponent(username)}/live`
    const res = await fetch(pageUrl, {
      headers: {
        ...headers,
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(5000),
    })
    if (res.ok) {
      const html = await res.text()
      if (html.includes('"liveRoom"')) {
        if (
          /"liveRoom"\s*:\s*\{[^}]*"status"\s*:\s*2\b/.test(html) ||
          /"liveRoomUserInfo"[\s\S]{0,1500}"status"\s*:\s*2\b/.test(html)
        ) {
          return true
        }
        if (
          /"liveRoom"\s*:\s*\{[^}]*"status"\s*:\s*4\b/.test(html) ||
          /"liveRoomUserInfo"[\s\S]{0,1500}"status"\s*:\s*4\b/.test(html)
        ) {
          return false
        }
      }
    }
  } catch {}

  return null
}

export async function syncSubathonWithTikTokLive(
  db: AppDatabase,
  forceCheck = false,
): Promise<SubathonState> {
  const current = await getSubathonState(db)
  const username = String(current.tiktokUsername || '')
    .replace(/^@+/, '')
    .trim()

  if (!current.tiktokAutoSync || !username) {
    return current
  }

  const now = Date.now()
  if (!forceCheck && now - lastWebhookLiveAt < WEBHOOK_OVERRIDE_TTL_MS) {
    return current
  }
  if (
    !forceCheck &&
    username === lastCheckedUsername &&
    now - lastLiveCheckAt < LIVE_CHECK_TTL_MS
  ) {
    return current
  }

  lastLiveCheckAt = now
  lastCheckedUsername = username
  const liveResult = await checkTikTokUserLive(username)
  if (liveResult === null) {
    return current
  }

  const shouldSyncState =
    liveResult !== Boolean(current.tiktokIsLive) ||
    (liveResult && (!current.isRunning || current.remainingSeconds <= 0)) ||
    (!liveResult && current.isRunning)

  if (!shouldSyncState) {
    return current
  }

  const updated = await applySubathonCommand(db, {
    cmd: 'tiktok_live',
    tiktokIsLive: liveResult,
  })
  broadcastControl({
    action: 'subathon',
    cmd: 'tiktok_live',
    mode: 'subathon',
    tiktokIsLive: liveResult,
    subathonState: updated,
    timestamp: Date.now(),
  })
  return updated
}

export async function handleTikTokConfig(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'controls')
  if (authErr) return authErr
  const key = await getTikTokWebhookKey(runtimeEnv)
  return json({ ok: true, key })
}

export async function handleTikTokLiveStatusWebhook(
  request: Request,
  env?: Bindings,
  parsedBody?: Record<string, any>,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const method = request.method.toUpperCase()
  const body =
    parsedBody ??
    (method === 'POST' || method === 'PUT'
      ? ((await request.json().catch(() => ({}))) as Record<string, any>)
      : ({} as Record<string, any>))

  if (!(await isAuthorizedWebhook(request, runtimeEnv, body))) {
    return json({ ok: false, error: 'UNAUTHORIZED_WEBHOOK_KEY' }, 401)
  }

  const u = new URL(request.url)
  const rawUsername =
    body.tiktokUsername ??
    body.username ??
    body.user ??
    u.searchParams.get('username') ??
    u.searchParams.get('user')

  const rawAutoSync =
    body.tiktokAutoSync ?? body.autoSync ?? u.searchParams.get('autoSync')
  const rawStatus = String(
    body.status ??
      body.event ??
      body.type ??
      body.state ??
      u.searchParams.get('status') ??
      u.searchParams.get('event') ??
      u.searchParams.get('type') ??
      u.searchParams.get('state') ??
      '',
  )
    .toLowerCase()
    .trim()

  let nextLive: boolean | undefined
  if (typeof body.live === 'boolean') nextLive = body.live
  else if (typeof body.tiktokIsLive === 'boolean') nextLive = body.tiktokIsLive
  else if (typeof body.online === 'boolean') nextLive = body.online
  else if (
    [
      'live',
      'online',
      'start',
      'started',
      'stream_start',
      'live_start',
      '1',
      'true',
    ].includes(rawStatus)
  ) {
    nextLive = true
  } else if (
    [
      'offline',
      'hold',
      'pause',
      'paused',
      'end',
      'ended',
      'stream_end',
      'live_end',
      'stop',
      'stopped',
      '0',
      'false',
    ].includes(rawStatus)
  ) {
    nextLive = false
  }

  if (typeof nextLive === 'boolean') {
    lastWebhookLiveAt = Date.now()
    lastLiveCheckAt = Date.now()
  }

  const db = getDb(runtimeEnv)
  const current = await getSubathonState(db)
  const targetUsername =
    typeof rawUsername === 'string'
      ? rawUsername.replace(/^@+/, '').trim()
      : current.tiktokUsername || ''

  const shouldProbe =
    body.check === true ||
    u.searchParams.get('check') === '1' ||
    (nextLive === undefined && Boolean(targetUsername))

  let probedLive: boolean | null = null
  if (shouldProbe && targetUsername) {
    lastLiveCheckAt = Date.now()
    lastCheckedUsername = targetUsername
    probedLive = await checkTikTokUserLive(targetUsername)
    if (probedLive !== null && nextLive === undefined) {
      nextLive = probedLive
    }
  }

  const updated = await applySubathonCommand(db, {
    cmd: 'tiktok_live',
    ...(typeof rawUsername === 'string'
      ? { tiktokUsername: targetUsername }
      : {}),
    ...(typeof rawAutoSync === 'boolean'
      ? { tiktokAutoSync: rawAutoSync }
      : rawAutoSync === '1' || rawAutoSync === 'true'
        ? { tiktokAutoSync: true }
        : rawAutoSync === '0' || rawAutoSync === 'false'
          ? { tiktokAutoSync: false }
          : {}),
    ...(typeof nextLive === 'boolean' ? { tiktokIsLive: nextLive } : {}),
  })

  broadcastControl({
    action: 'subathon',
    cmd: 'tiktok_live',
    mode: 'subathon',
    tiktokIsLive: updated.tiktokIsLive,
    subathonState: updated,
    timestamp: Date.now(),
  })

  return json({
    ok: true,
    tiktokUsername: updated.tiktokUsername,
    tiktokAutoSync: updated.tiktokAutoSync,
    tiktokIsLive: updated.tiktokIsLive,
    probedLive,
    isRunning: updated.isRunning,
    subathonState: updated,
  })
}

export async function handleTikTokGiftWebhook(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const method = request.method.toUpperCase()
  const body =
    method === 'POST' || method === 'PUT'
      ? ((await request.json().catch(() => ({}))) as Record<string, any>)
      : ({} as Record<string, any>)

  if (!(await isAuthorizedWebhook(request, runtimeEnv, body))) {
    return json({ ok: false, error: 'UNAUTHORIZED_WEBHOOK_KEY' }, 401)
  }

  const u = new URL(request.url)
  const rawEvent = String(
    body.event ??
      body.type ??
      body.status ??
      body.state ??
      u.searchParams.get('event') ??
      u.searchParams.get('type') ??
      u.searchParams.get('status') ??
      '',
  )
    .toLowerCase()
    .trim()
  if (
    typeof body.live === 'boolean' ||
    typeof body.tiktokIsLive === 'boolean' ||
    typeof body.online === 'boolean' ||
    [
      'live',
      'online',
      'start',
      'started',
      'stream_start',
      'live_start',
      'offline',
      'hold',
      'pause',
      'paused',
      'end',
      'ended',
      'stream_end',
      'live_end',
      'stop',
      'stopped',
    ].includes(rawEvent)
  ) {
    return handleTikTokLiveStatusWebhook(request, runtimeEnv, body)
  }

  const giftType = Number(
    body.giftType ?? body.gift_type ?? u.searchParams.get('giftType') ?? 0,
  )
  const repeatEnd =
    body.repeatEnd ?? body.repeat_end ?? u.searchParams.get('repeatEnd')
  if (
    giftType === 1 &&
    (repeatEnd === false ||
      repeatEnd === 'false' ||
      repeatEnd === '0' ||
      body.streaking === true)
  ) {
    return json({
      ok: true,
      added: false,
      ignored: true,
      reason: 'STREAK_IN_PROGRESS',
    })
  }

  const eventId = sanitizeText(
    body.msgId ||
      body.eventId ||
      body.id ||
      u.searchParams.get('msgId') ||
      u.searchParams.get('eventId') ||
      u.searchParams.get('id'),
    100,
  )
  if (eventId) {
    if (seenGiftIds.has(eventId)) {
      return json({
        ok: true,
        added: false,
        ignored: true,
        reason: 'DUPLICATE_EVENT_ID',
        eventId,
      })
    }
    if (seenGiftIds.size >= 500) {
      const oldest = seenGiftIds.values().next().value
      if (oldest) seenGiftIds.delete(oldest)
    }
    seenGiftIds.add(eventId)
  }

  const donor =
    sanitizeText(
      body.nickname ||
        body.username ||
        body.uniqueId ||
        body.user ||
        body.donor ||
        body.sender ||
        u.searchParams.get('user') ||
        u.searchParams.get('username') ||
        u.searchParams.get('nickname') ||
        u.searchParams.get('donor'),
      50,
    ) || 'TIKTOK GIFTER'

  const giftName =
    sanitizeText(
      body.giftName ||
        body.gift_name ||
        body.gift ||
        body.item ||
        u.searchParams.get('gift') ||
        u.searchParams.get('giftName'),
      50,
    ) || 'TIKTOK GIFT'

  const repeatCount = Math.min(
    10_000,
    Math.max(
      1,
      Math.round(
        Number(
          body.repeatCount ??
            body.repeat_count ??
            body.repeat ??
            body.count ??
            body.combo ??
            u.searchParams.get('repeat') ??
            u.searchParams.get('repeatCount') ??
            u.searchParams.get('count') ??
            1,
        ) || 1,
      ),
    ),
  )

  const rawDiamonds =
    body.diamondCount ??
    body.diamond_count ??
    body.diamonds ??
    body.unitCoins ??
    u.searchParams.get('diamonds') ??
    u.searchParams.get('diamondCount')

  const rawTotalCoins =
    body.coins ??
    body.totalCoins ??
    body.total_coins ??
    body.amount ??
    body.value ??
    u.searchParams.get('coins') ??
    u.searchParams.get('amount')

  const coins =
    rawDiamonds !== undefined && rawDiamonds !== '' && rawDiamonds !== null
      ? Number(rawDiamonds) * repeatCount
      : Number(rawTotalCoins)

  if (!Number.isFinite(coins) || coins <= 0 || coins > 10_000_000) {
    return json(
      {
        ok: false,
        error: 'INVALID_COINS',
        message:
          'Provide positive coins (<= 10000000) or diamondCount parameter',
      },
      400,
    )
  }

  const db = getDb(runtimeEnv)
  let current = await getSubathonState(db)
  if (current.tiktokAutoSync && !current.tiktokIsLive) {
    current = await applySubathonCommand(db, {
      cmd: 'tiktok_live',
      tiktokIsLive: true,
    })
  }

  if (current.isEnded) {
    return json({
      ok: true,
      added: false,
      reason: 'SUBATHON_ENDED',
      donor,
      giftName,
      coins,
      repeatCount,
      addedSeconds: 0,
      subathonState: current,
    })
  }
  const rateCoins = Math.max(0.01, current.rateCoins || 1)
  const rateSeconds = Math.max(1, current.rateSeconds || current.secPerThb || 6)
  const steps = Math.floor(coins / rateCoins)
  const remainder = Number((coins % rateCoins).toFixed(2))

  if (steps <= 0) {
    broadcastControl({
      action: 'subathon',
      cmd: 'gift_ignored',
      mode: 'subathon',
      subathonState: current,
      gift: {
        donor,
        giftName,
        coins,
        repeatCount,
        steps: 0,
        remainder,
        addedSecs: 0,
      },
      timestamp: Date.now(),
    })
    return json({
      ok: true,
      added: false,
      reason: 'BELOW_MIN_RATE',
      donor,
      giftName,
      coins,
      repeatCount,
      rateCoins,
      rateSeconds,
      steps: 0,
      remainder,
      addedSeconds: 0,
      subathonState: current,
    })
  }

  const addedSeconds = Math.round(steps * rateSeconds)
  const updatedState = await addSubathonDonation(db, coins)

  broadcastControl({
    action: 'subathon',
    cmd: 'gift',
    mode: 'subathon',
    subathonState: updatedState,
    gift: {
      donor,
      giftName,
      coins,
      repeatCount,
      steps,
      remainder,
      addedSecs: addedSeconds,
    },
    timestamp: Date.now(),
  })

  return json({
    ok: true,
    added: true,
    donor,
    giftName,
    coins,
    repeatCount,
    rateCoins,
    rateSeconds,
    steps,
    remainder,
    addedSeconds,
    subathonState: updatedState,
  })
}
