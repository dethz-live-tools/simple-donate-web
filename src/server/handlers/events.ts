import '@tanstack/react-start/server-only'
import { getDb } from '../../db/client'
import { extractToken, isValidSession, requireApiPermission } from './auth'
import { getConfig } from '../core/config'
import type { Bindings } from '../core/config'
import {
  applySubathonCommand,
  getDonateEnabled,
  getFilterConfig,
  getHeaderConfig,
  getLeaderboard,
  getThemeConfig,
  getTtsConfig,
  listDonations,
  setDonateEnabled,
  setFilterConfig,
  setHeaderConfig,
  setThemeConfig,
  setTtsConfig,
} from '../db/queries'
import type {
  CatppuccinAccent,
  CatppuccinFlavor,
  FilterSettings,
  HeaderSettings,
  SubathonState,
  ThemeSettings,
  TtsSettings,
} from '../db/queries'
import { getRuntimeEnv } from '../core/env'
import { json } from '../core/http'
import { readJson } from '../../lib/json'
import { syncSubathonWithTikTokLive } from './tiktok'

export type DonateEvent = {
  id: string
  donor: string
  amount: number
  message: string
  type?: string
  transRef?: string
  audioBase64?: string
  sampleRate: number
  ttsEnabled?: boolean
  createdAt: number
}

export type OverlayStatus = {
  online: boolean
  count: number
  donateEnabled?: boolean
  themeFlavor?: CatppuccinFlavor
  themeAccent?: CatppuccinAccent
  siteTitle?: string
  headerTitle?: string
  headerSubtitle?: string
  ttsEnabled: boolean
  ttsVoice?: string
  ttsRate?: string
  ttsPitch?: string
  filterEnabled?: boolean
  filterAction?: string
  timestamp: number
}

export type OverlayCommand = {
  action: 'reload' | 'clear' | 'disconnect' | 'tts' | string
  enabled?: boolean
  voice?: string
  rate?: string
  pitch?: string
  [key: string]: any
}

const listeners = new Set<(ev: DonateEvent) => void>()
const statusListeners = new Set<(status: OverlayStatus) => void>()
const controlListeners = new Set<(cmd: OverlayCommand) => void>()
const overlayConnections = new Set<string>()
let lastOverlayHeartbeat = 0
let runtimeDonateEnabled: boolean | null = null
let runtimeThemeConfig: ThemeSettings | null = null
let runtimeHeaderConfig: HeaderSettings | null = null
let runtimeTtsConfig: TtsSettings | null = null
let runtimeFilterConfig: FilterSettings | null = null
const OVERLAY_TIMEOUT_MS = 15_000
const MAX_SSE_CLIENTS = 100
const ALLOWED_CONTROL_ACTIONS = new Set([
  'reload',
  'clear',
  'disconnect',
  'tts',
  'heartbeat',
  'countdown',
  'leaderboard',
  'subathon',
  'alert',
  'bg',
  'theme',
  'music',
])

function sanitizeSongUrl(raw: unknown): string {
  const s = String(raw ?? '')
    .trim()
    .slice(0, 512)
  if (!s) return ''
  if (s.startsWith('/') && !s.startsWith('//')) return s
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}

function normalizeSongItem(
  raw: unknown,
): { src: string; title: string; artist: string } | null {
  const obj =
    typeof raw === 'string'
      ? { src: raw }
      : (raw as Record<string, unknown> | null)
  if (!obj || typeof obj !== 'object') return null
  const src = sanitizeSongUrl(obj.src)
  if (!src) return null
  return {
    src,
    title:
      String(obj.title ?? 'Unknown')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 120) || 'Unknown',
    artist:
      String(obj.artist ?? 'Unknown')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 120) || 'Unknown',
  }
}

export function sanitizeMusicCommand(
  body: Record<string, unknown>,
): OverlayCommand {
  const out: OverlayCommand = { action: 'music', timestamp: Date.now() }
  if (typeof body.play === 'boolean' || body.play === 'toggle')
    out.play = body.play
  if (typeof body.mute === 'boolean' || body.mute === 'toggle')
    out.mute = body.mute
  if (typeof body.volume === 'number' && Number.isFinite(body.volume)) {
    out.volume = Math.max(0, Math.min(1, body.volume))
  }
  if (typeof body.next === 'boolean') out.next = body.next
  if (typeof body.prev === 'boolean') out.prev = body.prev
  if (typeof body.autoPlay === 'boolean') out.autoPlay = body.autoPlay
  if (typeof body.transparent === 'boolean') out.transparent = body.transparent
  const song = normalizeSongItem(body.song)
  if (song) out.song = song
  if (Array.isArray(body.playlist)) {
    const clean = body.playlist
      .slice(0, 50)
      .map(normalizeSongItem)
      .filter(Boolean)
    if (clean.length > 0) out.playlist = clean
  }
  return out
}

export async function resolveHeaderConfig(
  env?: Bindings,
): Promise<HeaderSettings> {
  const def: HeaderSettings = runtimeHeaderConfig ?? {
    siteTitle: '',
    headerTitle: '',
    headerSubtitle: '',
  }
  try {
    const val = await getHeaderConfig(getDb(env))
    runtimeHeaderConfig = val
    return val
  } catch {
    return def
  }
}

export async function updateHeaderConfig(
  env: Bindings | undefined,
  update: Partial<HeaderSettings>,
): Promise<HeaderSettings> {
  const val = await setHeaderConfig(getDb(env), update)
  runtimeHeaderConfig = val
  broadcastOverlayStatus()
  return val
}

export async function resolveThemeConfig(
  env?: Bindings,
): Promise<ThemeSettings> {
  const def: ThemeSettings = runtimeThemeConfig ?? {
    flavor: 'macchiato',
    accent: 'blue',
  }
  try {
    const val = await getThemeConfig(getDb(env))
    runtimeThemeConfig = val
    return val
  } catch {
    return def
  }
}

export async function updateThemeConfig(
  env: Bindings | undefined,
  update: Partial<ThemeSettings>,
): Promise<ThemeSettings> {
  const val = await setThemeConfig(getDb(env), update)
  runtimeThemeConfig = val
  broadcastOverlayStatus()
  broadcastControl({
    action: 'theme',
    flavor: val.flavor,
    accent: val.accent,
    timestamp: Date.now(),
  })
  return val
}

export async function resolveDonateEnabled(env?: Bindings): Promise<boolean> {
  try {
    const val = await getDonateEnabled(
      getDb(env),
      runtimeDonateEnabled ?? false,
    )
    runtimeDonateEnabled = val
    return val
  } catch {
    return runtimeDonateEnabled ?? false
  }
}

export async function updateDonateEnabled(
  env: Bindings | undefined,
  enabled: boolean,
): Promise<boolean> {
  const val = await setDonateEnabled(getDb(env), enabled)
  runtimeDonateEnabled = val
  broadcastOverlayStatus()
  return val
}

export async function resolveTtsConfig(env?: Bindings): Promise<TtsSettings> {
  const cfg = getConfig(env)
  const val = await getTtsConfig(
    getDb(env),
    runtimeTtsConfig?.enabled ?? cfg.ttsEnabled,
  )
  runtimeTtsConfig = val
  return val
}

export async function resolveTtsEnabled(env?: Bindings): Promise<boolean> {
  const cfg = await resolveTtsConfig(env)
  return cfg.enabled
}

export async function updateTtsConfig(
  env: Bindings | undefined,
  update: Partial<TtsSettings>,
): Promise<TtsSettings> {
  const val = await setTtsConfig(getDb(env), update)
  runtimeTtsConfig = val
  broadcastOverlayStatus()
  broadcastControl({
    action: 'tts',
    enabled: val.enabled,
    voice: val.voice,
    rate: val.rate,
    pitch: val.pitch,
    timestamp: Date.now(),
  })
  return val
}

export async function updateTtsEnabled(
  env: Bindings | undefined,
  enabled: boolean,
): Promise<boolean> {
  const updated = await updateTtsConfig(env, { enabled })
  return updated.enabled
}

export async function resolveFilterConfig(
  env?: Bindings,
): Promise<FilterSettings> {
  const val = await getFilterConfig(getDb(env))
  runtimeFilterConfig = val
  return val
}

export async function updateFilterConfig(
  env: Bindings | undefined,
  update: Partial<FilterSettings>,
): Promise<FilterSettings> {
  const val = await setFilterConfig(getDb(env), update)
  runtimeFilterConfig = val
  broadcastOverlayStatus()
  return val
}

export function isOverlayOnline(): boolean {
  if (overlayConnections.size > 0) return true
  return Date.now() - lastOverlayHeartbeat < OVERLAY_TIMEOUT_MS
}

export function getOverlayStatus(): OverlayStatus {
  return {
    online: isOverlayOnline(),
    count: overlayConnections.size,
    donateEnabled: runtimeDonateEnabled ?? false,
    themeFlavor: runtimeThemeConfig?.flavor ?? 'macchiato',
    themeAccent: runtimeThemeConfig?.accent ?? 'blue',
    siteTitle: runtimeHeaderConfig?.siteTitle ?? '',
    headerTitle: runtimeHeaderConfig?.headerTitle ?? '',
    headerSubtitle: runtimeHeaderConfig?.headerSubtitle ?? '',
    ttsEnabled: runtimeTtsConfig?.enabled ?? true,
    ttsVoice: runtimeTtsConfig?.voice ?? 'th-TH-NiwatNeural',
    ttsRate: runtimeTtsConfig?.rate ?? '+0%',
    ttsPitch: runtimeTtsConfig?.pitch ?? '+0Hz',
    filterEnabled: runtimeFilterConfig?.enabled ?? true,
    filterAction: runtimeFilterConfig?.action ?? 'censor',
    timestamp: Date.now(),
  }
}

export function broadcastOverlayStatus() {
  const status = getOverlayStatus()
  statusListeners.forEach((fn) => {
    try {
      fn(status)
    } catch {}
  })
}

export function broadcastControl(cmd: OverlayCommand) {
  if (cmd.action === 'disconnect') {
    overlayConnections.clear()
    lastOverlayHeartbeat = 0
    broadcastOverlayStatus()
  }
  controlListeners.forEach((fn) => {
    try {
      fn(cmd)
    } catch {}
  })
}

export function touchOverlayHeartbeat() {
  lastOverlayHeartbeat = Date.now()
}

export function broadcast(ev: DonateEvent) {
  listeners.forEach((fn) => {
    try {
      fn(ev)
    } catch {}
  })
}

function sanitizeEvent(ev: DonateEvent, isAdmin: boolean): DonateEvent {
  return isAdmin ? ev : { ...ev, transRef: undefined }
}

function formatSseFrame(opts: {
  event?: string
  data: string
  id?: string
}): string {
  let out = ''
  if (opts.id) out += `id: ${opts.id}\n`
  if (opts.event) out += `event: ${opts.event}\n`
  for (const line of opts.data.split('\n')) {
    out += `data: ${line}\n`
  }
  return out + '\n'
}

export async function handleEventsSse(
  request: Request,
  env?: Bindings,
  forcedClient?: string,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  if (listeners.size >= MAX_SSE_CLIENTS) {
    return json({ ok: false, error: 'TOO_MANY_STREAMS' }, 503)
  }
  await Promise.all([
    resolveTtsEnabled(runtimeEnv),
    resolveDonateEnabled(runtimeEnv),
    resolveThemeConfig(runtimeEnv),
    resolveHeaderConfig(runtimeEnv),
  ])
  const isAdmin = await isValidSession(request, runtimeEnv)
  const url = new URL(request.url)
  const client =
    forcedClient ||
    url.searchParams.get('client') ||
    (url.pathname.endsWith('/overlay') ? 'overlay' : 'default')
  const isOverlay = client === 'overlay'
  const connId = crypto.randomUUID()
  const encoder = new TextEncoder()

  let cleanupFn = () => {}

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const seenIds = new Set<string>()
      let cleanedUp = false
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null

      const enqueueFrame = (frame: {
        event?: string
        data: string
        id?: string
      }) => {
        if (cleanedUp) return
        try {
          controller.enqueue(encoder.encode(formatSseFrame(frame)))
        } catch {
          cleanup()
        }
      }

      const sendDonate = (ev: DonateEvent) => {
        if (cleanedUp || seenIds.has(ev.id)) return
        if (seenIds.size >= 500) {
          const oldest = seenIds.values().next().value
          if (oldest) seenIds.delete(oldest)
        }
        seenIds.add(ev.id)
        enqueueFrame({
          event: 'donate',
          data: JSON.stringify(sanitizeEvent(ev, isAdmin)),
          id: ev.id,
        })
      }

      const sendStatus = (status: OverlayStatus) => {
        if (cleanedUp) return
        enqueueFrame({
          event: 'overlay_status',
          data: JSON.stringify(status),
        })
      }

      const sendControl = (cmd: OverlayCommand) => {
        if (cleanedUp || (!isOverlay && !isAdmin)) return
        enqueueFrame({
          event: 'control',
          data: JSON.stringify(cmd),
        })
      }

      const cleanup = () => {
        if (cleanedUp) return
        cleanedUp = true
        if (heartbeatTimer !== null) {
          clearInterval(heartbeatTimer)
          heartbeatTimer = null
        }
        listeners.delete(sendDonate)
        statusListeners.delete(sendStatus)
        controlListeners.delete(sendControl)
        if (isOverlay) {
          overlayConnections.delete(connId)
          if (overlayConnections.size === 0) {
            lastOverlayHeartbeat = 0
          }
          broadcastOverlayStatus()
        }
        try {
          controller.close()
        } catch {}
      }
      cleanupFn = cleanup

      if (isOverlay) {
        overlayConnections.add(connId)
        touchOverlayHeartbeat()
        broadcastOverlayStatus()
      }

      listeners.add(sendDonate)
      statusListeners.add(sendStatus)
      controlListeners.add(sendControl)
      request.signal.addEventListener('abort', cleanup, { once: true })

      enqueueFrame({
        event: 'heartbeat',
        data: JSON.stringify({
          ok: true,
          client,
          online: isOverlayOnline(),
          count: overlayConnections.size,
          timestamp: Date.now(),
        }),
      })
      enqueueFrame({
        event: 'overlay_status',
        data: JSON.stringify(getOverlayStatus()),
      })

      heartbeatTimer = setInterval(() => {
        if (cleanedUp) return
        if (isOverlay) touchOverlayHeartbeat()
        enqueueFrame({
          event: 'heartbeat',
          data: JSON.stringify({
            ok: true,
            online: isOverlayOnline(),
            count: overlayConnections.size,
            timestamp: Date.now(),
          }),
        })
        enqueueFrame({ event: 'ping', data: '1' })
      }, 15_000)
    },
    cancel() {
      cleanupFn()
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}

export async function handleEventsPoll(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  await Promise.all([
    resolveTtsEnabled(runtimeEnv),
    resolveDonateEnabled(runtimeEnv),
    resolveThemeConfig(runtimeEnv),
    resolveHeaderConfig(runtimeEnv),
  ])
  const isAdmin = await isValidSession(request, runtimeEnv)
  const url = new URL(request.url)
  if (url.searchParams.get('client') === 'overlay') {
    touchOverlayHeartbeat()
  }
  const minSince = Date.now() - 60_000
  const rawSince = Number(url.searchParams.get('since'))
  const since = Number.isFinite(rawSince)
    ? Math.max(rawSince, minSince)
    : minSince
  const items = await listDonations(getDb(runtimeEnv), 20, since, true)
  return json({
    ok: true,
    items: items.reverse().map((ev) => sanitizeEvent(ev, isAdmin)),
    overlayOnline: isOverlayOnline(),
    overlayStatus: getOverlayStatus(),
  })
}

export async function handleEventsStatus(env?: Bindings): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  await Promise.all([
    resolveTtsEnabled(runtimeEnv),
    resolveDonateEnabled(runtimeEnv),
    resolveThemeConfig(runtimeEnv),
    resolveHeaderConfig(runtimeEnv),
  ])
  return json({ ok: true, ...getOverlayStatus() })
}

export async function handleEventsLeaderboard(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const rawLimit = Number(new URL(request.url).searchParams.get('limit'))
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 5
  const items = await getLeaderboard(getDb(runtimeEnv), limit)
  return json({ ok: true, items })
}

export async function handleEventsSubathon(env?: Bindings): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const state = await syncSubathonWithTikTokLive(getDb(runtimeEnv))
  return json({ ok: true, state })
}

export async function handleEventsHeartbeat(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(request, runtimeEnv, 'controls')
  if (authErr) return authErr
  if (
    request.method.toUpperCase() === 'GET' &&
    !extractToken(request).isBearer
  ) {
    return json({ ok: false, error: 'USE_POST_FOR_HEARTBEAT' }, 405)
  }
  touchOverlayHeartbeat()
  broadcastOverlayStatus()
  return json({ ok: true, ...getOverlayStatus() })
}

export async function handleEventsControl(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(
    request,
    runtimeEnv,
    'controls',
    'config',
  )
  if (authErr) return authErr
  const body = await readJson<OverlayCommand>(request, {} as OverlayCommand)
  const action = String(body.action || '').trim()
  if (!action) {
    return json({ ok: false, error: 'ACTION_REQUIRED' }, 400)
  }
  if (!ALLOWED_CONTROL_ACTIONS.has(action)) {
    return json({ ok: false, error: 'INVALID_ACTION' }, 400)
  }

  if (action === 'heartbeat') {
    touchOverlayHeartbeat()
    broadcastOverlayStatus()
    return json({ ok: true, status: getOverlayStatus() })
  }

  if (action === 'tts') {
    const current = await resolveTtsConfig(runtimeEnv)
    const nextEnabled =
      typeof body.enabled === 'boolean' ? body.enabled : !current.enabled
    const voice =
      typeof body.voice === 'string' && body.voice ? body.voice : current.voice
    const rate = typeof body.rate === 'string' ? body.rate : current.rate
    const pitch = typeof body.pitch === 'string' ? body.pitch : current.pitch
    const updated = await updateTtsConfig(runtimeEnv, {
      enabled: nextEnabled,
      voice,
      rate,
      pitch,
    })
    return json({
      ok: true,
      command: {
        action: 'tts',
        enabled: updated.enabled,
        voice: updated.voice,
        rate: updated.rate,
        pitch: updated.pitch,
        timestamp: Date.now(),
      },
      status: getOverlayStatus(),
    })
  }
  if (action === 'music') {
    const payload = sanitizeMusicCommand(body)
    broadcastControl(payload)
    return json({ ok: true, command: payload, status: getOverlayStatus() })
  }
  let subathonState: SubathonState | undefined
  if (
    body.cmd !== 'bg' &&
    (action === 'subathon' ||
      (action === 'countdown' && body.mode !== 'countdown'))
  ) {
    subathonState = await applySubathonCommand(getDb(runtimeEnv), body)
  }

  const payload = {
    ...body,
    action,
    ...(subathonState ? { subathonState } : {}),
    timestamp: Date.now(),
  }
  broadcastControl(payload)
  return json({
    ok: true,
    command: payload,
    ...(subathonState ? { subathonState } : {}),
    status: getOverlayStatus(),
  })
}
