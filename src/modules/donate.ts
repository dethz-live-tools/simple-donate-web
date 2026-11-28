import { Hono } from 'hono'
import { requirePermission } from './auth'
import { getConfig, type Bindings } from './config'
import { getDb } from '../db/client'
import { t, type Locale } from '../i18n'
import {
  addSubathonDonation,
  cleanDonateSessions,
  completeDonateSession,
  getDonateSessionMeta,
  getDonateSessionSlip,
  insertDonation,
  upsertDonateSession
} from './db'
import { broadcast, resolveDonateEnabled, resolveTtsConfig, resolveFilterConfig, type DonateEvent } from './events'
import { filterWordContent } from './filter'
import { isSupportedSlipImageBytes, verifySlip } from './slip2sure'
import { generateEdgeTTS } from './tts'

const inflightRefs = new Set<string>()

function sanitizeSid(raw: unknown): string {
  const s = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
  return s.length >= 16 ? s : ''
}

function sanitizeInput(text: string, maxLen: number): string {
  return String(text || '')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .trim()
    .slice(0, maxLen)
}

function detectImageMime(head: Uint8Array, declaredMime: string): string {
  if (head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
    return 'image/png'
  }
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    head.length >= 12 &&
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46 &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50
  ) {
    return 'image/webp'
  }
  return ['image/png', 'image/jpeg', 'image/webp'].includes(declaredMime) ? declaredMime : 'image/jpeg'
}

export const donateRoute = new Hono<{ Bindings: Bindings }>()
  .get('/session', async (c) => {
    const sid = sanitizeSid(c.req.query('sid'))
    if (!sid) return c.json({ ok: false, error: 'INVALID_SID' }, 400)
    const db = getDb(c.env)
    const sess = await getDonateSessionMeta(db, sid)
    if (!sess) {
      return c.json({ ok: true, exists: false, sid })
    }
    return c.json({
      ok: true,
      exists: true,
      sid,
      donor: sess.donor,
      type: sess.type,
      message: sess.message,
      hasSlip: sess.hasSlip,
      slipName: sess.slipName || '',
      slipMime: sess.slipMime || '',
      slipUpdatedAt: sess.slipUpdatedAt || 0,
      completedEvent: sess.completedEvent || null,
      updatedAt: sess.updatedAt
    })
  })
  .get('/session/slip', async (c) => {
    const sid = sanitizeSid(c.req.query('sid'))
    if (!sid) return c.text('Not found', 404)
    const slip = await getDonateSessionSlip(getDb(c.env), sid)
    if (!slip) return c.text('Not found', 404)
    return new Response(slip.bytes, {
      headers: {
        'Content-Type': slip.slipMime || 'image/jpeg',
        'Cache-Control': 'no-store'
      }
    })
  })
  .post('/session', async (c) => {
    const T = (k: Parameters<typeof t>[1]) => t((c.get('lang') || 'th') as Locale, k)
    const contentType = c.req.header('content-type') || ''
    let sid = ''
    let donor: string | undefined
    let type: string | undefined
    let message: string | undefined
    let clearSlip = false
    let file: File | null = null

    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.formData()
      sid = sanitizeSid(form.get('sid'))
      if (form.has('donor')) donor = sanitizeInput(String(form.get('donor') || ''), 50)
      if (form.has('type')) type = form.get('type') === 'truemoney' ? 'truemoney' : 'bank-image'
      if (form.has('message')) message = sanitizeInput(String(form.get('message') || ''), 200)
      const rawFile = form.get('image')
      if (rawFile && typeof rawFile !== 'string' && rawFile instanceof File && rawFile.size > 0) {
        file = rawFile
      }
    } else {
      const body = (await c.req.json().catch(() => ({}))) as any
      sid = sanitizeSid(body.sid)
      if (typeof body.donor === 'string') donor = sanitizeInput(body.donor, 50)
      if (typeof body.type === 'string') type = body.type === 'truemoney' ? 'truemoney' : 'bank-image'
      if (typeof body.message === 'string') message = sanitizeInput(body.message, 200)
      if (body.clearSlip === true) clearSlip = true
    }

    if (!sid) return c.json({ ok: false, error: 'INVALID_SID' }, 400)

    const db = getDb(c.env)
    cleanDonateSessions(db).catch(() => {})

    let slipPayload: { buffer: ArrayBuffer; name: string; mime: string } | undefined
    if (file) {
      if (!(await resolveDonateEnabled(c.env))) {
        return c.json({ ok: false, code: 'DONATE_CLOSED', error: T('err_donate_closed') }, 403)
      }
      if (file.size > 5 * 1024 * 1024) {
        return c.json({ ok: false, error: T('err_file_type') }, 400)
      }
      const buf = await file.arrayBuffer()
      const head = new Uint8Array(buf, 0, Math.min(12, buf.byteLength))
      if (!isSupportedSlipImageBytes(head)) {
        return c.json({ ok: false, error: T('err_file_type') }, 400)
      }
      const safeName = (file.name || 'slip.jpg').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50) || 'slip.jpg'
      slipPayload = {
        buffer: buf,
        name: safeName,
        mime: detectImageMime(head, file.type)
      }
    }

    const updated = await upsertDonateSession(db, sid, {
      donor,
      type,
      message,
      clearSlip,
      slip: slipPayload
    })

    return c.json({
      ok: true,
      sid,
      donor: updated.donor,
      type: updated.type,
      message: updated.message,
      hasSlip: updated.hasSlip,
      slipName: updated.slipName || '',
      slipUpdatedAt: updated.slipUpdatedAt || 0,
      updatedAt: updated.updatedAt
    })
  })
  .post('/', async (c) => {
    const T = (k: Parameters<typeof t>[1]) => t((c.get('lang') || 'th') as Locale, k)
    if (!(await resolveDonateEnabled(c.env))) {
      return c.json({ ok: false, code: 'DONATE_CLOSED', error: T('err_donate_closed') }, 403)
    }
    const db = getDb(c.env)
    cleanDonateSessions(db).catch(() => {})
    const cfg = getConfig(c.env)
    const form = await c.req.formData()
    const sid = sanitizeSid(form.get('sid'))
    const sess = sid ? await getDonateSessionMeta(db, sid) : null
    const donorInput = sanitizeInput(String(form.get('donor') || sess?.donor || ''), 50)
    const message = sanitizeInput(String(form.get('message') || sess?.message || ''), 200)

    const rawImage = form.get('image')
    if ((!rawImage || typeof rawImage === 'string' || !(rawImage instanceof File) || rawImage.size === 0) && sid && sess?.hasSlip) {
      const slip = await getDonateSessionSlip(db, sid)
      if (slip) {
        form.set(
          'image',
          new File([slip.bytes], slip.slipName || 'slip.jpg', { type: slip.slipMime || 'image/jpeg' })
        )
      }
    }

    // ponytail: native fetch to cloudflare turnstile siteverify, saves slip2sure api quota
    const turnstileSecret = c.env?.TURNSTILE_SECRET_KEY || cfg.turnstileSecret
    if (turnstileSecret) {
      const token = String(form.get('cf-turnstile-response') || '')
      if (!token) {
        return c.json({ ok: false, code: 'TURNSTILE_REQUIRED', error: T('err_turnstile_required') }, 400)
      }
      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: turnstileSecret,
          response: token,
          remoteip: c.req.header('cf-connecting-ip') || ''
        }),
        signal: AbortSignal.timeout(8000)
      }).catch(() => null)
      const outcome = verifyRes
        ? ((await verifyRes.json().catch(() => ({ success: false }))) as { success: boolean; 'error-codes'?: string[] })
        : { success: false }
      if (!outcome.success) {
        return c.json({ ok: false, code: 'TURNSTILE_FAILED', error: T('err_turnstile_failed') }, 400)
      }
    }

  const verified = await verifySlip(form, cfg, getDb(c.env), c.get('lang') as Locale | undefined)
    if (!verified.ok) {
      return c.json({ ok: false, code: verified.code, error: verified.error }, verified.status as any)
    }

    if (inflightRefs.has(verified.transRef)) {
      return c.json({ ok: false, code: 'DUPLICATE_SLIP', error: T('err_duplicate_slip') }, 400)
    }
    inflightRefs.add(verified.transRef)

    try {
      const type = form.get('type') === 'truemoney' ? 'truemoney' : 'bank-image'
      let donor = (donorInput || verified.senderName).slice(0, 50)
      let msg = message

      const filterConfig = await resolveFilterConfig(c.env)
      let shouldMuteTts = false
      let speechDonor = donor
      let speechMsg = msg
      if (filterConfig.enabled) {
        const fDonor = filterWordContent(donor, filterConfig)
        const fMsg = filterWordContent(msg, filterConfig)
        donor = fDonor.cleanText
        msg = fMsg.cleanText
        speechDonor = fDonor.speechText || T('speech_supporter')
        speechMsg = fMsg.speechText
        if (fDonor.shouldMuteTts || fMsg.shouldMuteTts) {
          shouldMuteTts = true
        }
      }

      const ttsConfig = await resolveTtsConfig(c.env)
      const ttsActive = ttsConfig.enabled && !shouldMuteTts
      const speechText = speechMsg
        ? `${t((c.get('lang') || 'th') as Locale, 'speech_donation', { donor: speechDonor, amount: verified.amount, message: speechMsg ? ' ' + speechMsg : '' })}`
        : `${t((c.get('lang') || 'th') as Locale, 'speech_donation', { donor: speechDonor, amount: verified.amount, message: '' })}`
      const tts = ttsActive
        ? await generateEdgeTTS(speechText, {
            voice: ttsConfig.voice,
            rate: ttsConfig.rate,
            pitch: ttsConfig.pitch
          })
        : { sampleRate: 0 }

      const ev: DonateEvent = {
        id: crypto.randomUUID(),
        donor,
        amount: verified.amount,
        message: msg,
        type,
        transRef: verified.transRef,
        audioBase64: tts.audioBase64,
        sampleRate: tts.sampleRate || 24000,
        ttsEnabled: ttsActive,
        createdAt: Date.now()
      }

      if (!(await insertDonation(db, ev))) {
        return c.json({ ok: false, code: 'DUPLICATE_SLIP', error: T('err_duplicate_slip') }, 400)
      }
      if (sid && sess) {
        await completeDonateSession(db, sid, {
          id: ev.id,
          donor: ev.donor,
          amount: ev.amount,
          createdAt: ev.createdAt
        })
      }
      const subathonState = await addSubathonDonation(db, verified.amount)
      broadcast(ev)
      return c.json({ ok: true, event: ev, subathonState })
    } finally {
      inflightRefs.delete(verified.transRef)
    }
  })
  .post('/test', requirePermission('dashboard', 'controls'), async (c) => {
    const T = (k: Parameters<typeof t>[1]) => t((c.get('lang') || 'th') as Locale, k)
    const cfg = getConfig(c.env)
    const body = (await c.req.json().catch(() => ({}))) as any
    const rawDonor = sanitizeInput(String(body.donor || 'TEST DONOR'), 50) || 'TEST DONOR'
    const rawAmt = Number(body.amount)
    const amount = Math.min(1_000_000, Math.max(1, Number.isFinite(rawAmt) ? rawAmt : 99))
    const rawMsg = sanitizeInput(String(body.message || T('test_message')), 200)

    const filterConfig = await resolveFilterConfig(c.env)
    let donor = rawDonor
    let message = rawMsg
    let shouldMuteTts = false
    let speechDonor = rawDonor
    let speechMsg = rawMsg
    if (filterConfig.enabled) {
      const fDonor = filterWordContent(donor, filterConfig)
      const fMsg = filterWordContent(message, filterConfig)
      donor = fDonor.cleanText
      message = fMsg.cleanText
      speechDonor = fDonor.speechText || T('speech_supporter')
      speechMsg = fMsg.speechText
      if (fDonor.shouldMuteTts || fMsg.shouldMuteTts) {
        shouldMuteTts = true
      }
    }

    const ttsConfig = await resolveTtsConfig(c.env)
    const ttsEnabled = (typeof body.ttsEnabled === 'boolean' ? body.ttsEnabled : ttsConfig.enabled) && !shouldMuteTts
    const voice = typeof body.voice === 'string' && body.voice ? body.voice : ttsConfig.voice
    const rate = typeof body.rate === 'string' ? body.rate : ttsConfig.rate
    const pitch = typeof body.pitch === 'string' ? body.pitch : ttsConfig.pitch
    const speechText = speechMsg ? `${t((c.get('lang') || 'th') as Locale, 'speech_donation', { donor: speechDonor, amount, message: speechMsg ? ' ' + speechMsg : '' })}` : `${t((c.get('lang') || 'th') as Locale, 'speech_donation', { donor: speechDonor, amount, message: '' })}`
    const tts = ttsEnabled
      ? await generateEdgeTTS(speechText, { voice, rate, pitch })
      : { sampleRate: 0 }

    const ev: DonateEvent = {
      id: crypto.randomUUID(),
      donor,
      amount,
      message,
      type: 'test',
      transRef: `TEST-${Date.now()}`,
      audioBase64: tts.audioBase64,
      sampleRate: tts.sampleRate || 24000,
      ttsEnabled,
      createdAt: Date.now()
    }
    await insertDonation(getDb(c.env), ev)
    const subathonState = await addSubathonDonation(getDb(c.env), amount)
    broadcast(ev)
    return c.json({ ok: true, event: ev, subathonState })
  })
