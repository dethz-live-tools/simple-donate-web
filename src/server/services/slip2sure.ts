import '@tanstack/react-start/server-only'
import type { AppConfig } from '../core/config'
import { isSlipUsed } from '../db/queries'
import type { AppDatabase } from '../db/queries'
import { t } from '../../i18n'
import type { Locale } from '../../i18n'
import { readJson } from '../../lib/json'

export type SlipVerifyResult =
  | { ok: true; amount: number; senderName: string; transRef: string; raw: any }
  | { ok: false; status: number; code?: string; error: string }

function digitsOnly(v: string) {
  return String(v || '').replace(/\D/g, '')
}

function matchMaskedDigits(masked: string, expected: string): boolean {
  const exp = digitsOnly(expected)
  const cleanMask = String(masked || '')
    .replace(/[^0-9xX*]/g, '')
    .replace(/^(00)?66/, exp.startsWith('0') ? '0' : '66')
  const visible = digitsOnly(cleanMask)
  if (!exp || visible.length < 3 || cleanMask.length > exp.length) return false
  for (let i = 1; i <= cleanMask.length; i++) {
    const mc = cleanMask[cleanMask.length - i]
    if (mc >= '0' && mc <= '9' && mc !== exp[exp.length - i]) return false
  }
  return true
}

export function isSupportedSlipImageBytes(bytes: Uint8Array): boolean {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  return isPng || isJpeg || isWebp
}

export async function verifySlip(
  form: FormData,
  cfg: AppConfig,
  db: AppDatabase,
  locale: Locale = 'th',
): Promise<SlipVerifyResult> {
  const T = (key: Parameters<typeof t>[1]) => t(locale, key)
  if (!cfg.s2sKey) {
    return { ok: false, status: 400, error: 'Missing SLIP2SURE_API_KEY' }
  }

  const type = String(form.get('type') || 'bank-image')
  if (type === 'truemoney' && !cfg.truewalletId) {
    return { ok: false, status: 400, error: T('err_truemoney_closed') }
  }
  if (type !== 'truemoney' && !cfg.bankAccount && !cfg.promptpayId) {
    return { ok: false, status: 400, error: T('err_bank_closed') }
  }

  const rawFile = form.get('image')
  if (
    !rawFile ||
    typeof rawFile === 'string' ||
    !(rawFile instanceof File) ||
    !rawFile.size
  ) {
    return { ok: false, status: 400, error: T('err_slip_required') }
  }
  const file = rawFile
  if (
    file.size > 5 * 1024 * 1024 ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
  ) {
    return { ok: false, status: 400, error: T('err_file_type') }
  }
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (!isSupportedSlipImageBytes(head)) {
    return { ok: false, status: 400, error: T('err_file_type') }
  }
  const upstream = new FormData()
  const safeName =
    (file.name || 'slip.jpg').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50) ||
    'slip.jpg'
  upstream.append('image', file, safeName)
  const endpoint =
    type === 'truemoney'
      ? 'https://api.slip2sure.com/api/v0/truemoney/v2/verify'
      : 'https://api.slip2sure.com/api/v0/bank/v0/verifyByFile'
  const s2sRes = await fetch(endpoint, {
    method: 'POST',
    headers: { 'x-api-key': cfg.s2sKey },
    body: upstream,
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!s2sRes) {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      error: T('err_upstream'),
    }
  }

  const s2sData = await readJson(s2sRes)
  if (!s2sRes.ok) {
    return {
      ok: false,
      status: s2sRes.status >= 400 && s2sRes.status < 600 ? s2sRes.status : 400,
      code: s2sData.result || 'ERROR',
      error:
        typeof s2sData.message === 'string'
          ? s2sData.message.slice(0, 200)
          : T('err_verify_failed'),
    }
  }

  const info = s2sData.info || {}
  const amount = Number(info.amount || 0)
  if (!Number.isFinite(amount) || amount < 10) {
    return {
      ok: false,
      status: 400,
      code: 'MIN_AMOUNT',
      error: T('err_min_amount'),
    }
  }

  if (type === 'truemoney' && cfg.truewalletId) {
    const toMobile = String(info.account_to_mobile || '')
    if (!toMobile || !matchMaskedDigits(toMobile, cfg.truewalletId)) {
      return {
        ok: false,
        status: 400,
        code: 'WRONG_RECEIVER',
        error: T('err_wrong_receiver_truemoney'),
      }
    }
  } else if (type !== 'truemoney' && (cfg.bankAccount || cfg.promptpayId)) {
    const recvAcc = String(info?.receiver?.account?.value || '')
    const recvProxy = String(info?.receiver?.proxy?.value || '')
    const bankOk = cfg.bankAccount
      ? matchMaskedDigits(recvAcc, cfg.bankAccount) ||
        matchMaskedDigits(recvProxy, cfg.bankAccount)
      : false
    const ppOk = cfg.promptpayId
      ? matchMaskedDigits(recvProxy, cfg.promptpayId) ||
        matchMaskedDigits(recvAcc, cfg.promptpayId)
      : false
    if ((!recvAcc && !recvProxy) || (!bankOk && !ppOk)) {
      return {
        ok: false,
        status: 400,
        code: 'WRONG_RECEIVER',
        error: T('err_wrong_receiver_bank'),
      }
    }
  }

  const refId = String(
    info.transRef || info.transaction_id || info.payload || '',
  ).trim()
  if (!refId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SLIP',
      error: T('err_invalid_slip'),
    }
  }
  if (s2sData.is_exist || (await isSlipUsed(db, refId))) {
    return {
      ok: false,
      status: 400,
      code: 'DUPLICATE_SLIP',
      error: T('err_duplicate_slip'),
    }
  }

  return {
    ok: true,
    amount,
    senderName:
      info?.sender?.displayName ||
      info?.account_from_name ||
      T('speech_supporter'),
    transRef: refId,
    raw: s2sData,
  }
}
