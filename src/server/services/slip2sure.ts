import '@tanstack/react-start/server-only'
import type { AppConfig } from '../core/config'
import { isSlipUsed } from '../db/queries'
import type { AppDatabase } from '../db/queries'
import { t } from '../../i18n'
import type { Locale } from '../../i18n'
import { readJson } from '../../lib/json'

export const SLIP_PROVIDERS = [
  'slip2sure',
  'easyslip',
  'slipok',
  'thunder',
  'custom',
] as const

export type SlipProvider = (typeof SLIP_PROVIDERS)[number]

export type SlipVerifySettings = {
  provider: SlipProvider
  apiKey: string
  branchId: string
  customBankUrl: string
  customTrueMoneyUrl: string
  customHeader: string
  customField: string
}

export type PublicSlipVerifySettings = Omit<SlipVerifySettings, 'apiKey'> & {
  hasApiKey: boolean
  hasEnvFallback: boolean
}

export const DEFAULT_SLIP_VERIFY_SETTINGS: SlipVerifySettings = {
  provider: 'slip2sure',
  apiKey: '',
  branchId: '',
  customBankUrl: '',
  customTrueMoneyUrl: '',
  customHeader: 'x-api-key',
  customField: 'image',
}

export type SlipVerifyResult =
  | { ok: true; amount: number; senderName: string; transRef: string; raw: any }
  | { ok: false; status: number; code?: string; error: string }

export function normalizeSlipProvider(raw: unknown): SlipProvider {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase()
  return SLIP_PROVIDERS.includes(s as SlipProvider)
    ? (s as SlipProvider)
    : 'slip2sure'
}

export function normalizeSlipUrl(raw: unknown): string {
  const s = String(raw ?? '').trim()
  if (!s || s.length > 512) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return u.toString()
  } catch {
    return ''
  }
}

export function normalizeSlipBranchId(raw: unknown): string {
  const s = String(raw ?? '').trim()
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : ''
}

export function normalizeSlipHeaderName(raw: unknown): string {
  const s = String(raw ?? '').trim()
  return /^[A-Za-z0-9-]{1,64}$/.test(s) ? s : ''
}

export function normalizeSlipFieldName(raw: unknown): string {
  const s = String(raw ?? '').trim()
  return /^[A-Za-z0-9_.-]{1,64}$/.test(s) ? s : ''
}

export function toPublicSlipVerifySettings(
  cfg: SlipVerifySettings,
  envFallbackKey = '',
): PublicSlipVerifySettings {
  const { apiKey, ...rest } = cfg
  const hasApiKey = Boolean(apiKey.trim())
  return {
    ...rest,
    hasApiKey,
    hasEnvFallback: Boolean(
      !hasApiKey && cfg.provider === 'slip2sure' && envFallbackKey.trim(),
    ),
  }
}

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

function asObj(v: unknown): Record<string, any> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, any>)
    : undefined
}

function firstStr(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === 'string') {
      const s = v.trim()
      if (s) return s
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      return String(v)
    }
  }
  return ''
}

function firstNum(...vals: unknown[]): number {
  for (const v of vals) {
    if (typeof v === 'number' && Number.isFinite(v)) return v
    if (typeof v === 'string' && v.trim()) {
      const n = Number(v)
      if (Number.isFinite(n)) return n
    }
  }
  return 0
}

type NormalizedSlipPayload = {
  amount: number
  transRef: string
  senderName: string
  receiverAccount: string
  receiverProxy: string
  receiverMobile: string
  isDuplicate: boolean
}

function extractSlip2Sure(data: Record<string, any>): NormalizedSlipPayload {
  const info = asObj(data.info)
  const receiver = asObj(info?.receiver)
  const sender = asObj(info?.sender)
  return {
    amount: firstNum(info?.amount),
    transRef: firstStr(info?.transRef, info?.transaction_id, info?.payload),
    senderName: firstStr(sender?.displayName, info?.account_from_name),
    receiverAccount: firstStr(asObj(receiver?.account)?.value),
    receiverProxy: firstStr(asObj(receiver?.proxy)?.value),
    receiverMobile: firstStr(info?.account_to_mobile),
    isDuplicate: Boolean(data.is_exist),
  }
}

function extractEasySlipOrThunder(
  data: Record<string, any>,
): NormalizedSlipPayload {
  const outer = asObj(data.data)
  const raw = asObj(outer?.rawSlip) ?? outer
  const receiver = asObj(raw?.receiver)
  const recvAcc = asObj(receiver?.account)
  const recvBank = asObj(recvAcc?.bank) ?? asObj(receiver?.bank)
  const recvProxy = asObj(recvAcc?.proxy) ?? asObj(receiver?.proxy)
  const sender = asObj(raw?.sender)
  const senderAcc = asObj(sender?.account)
  const senderNameObj = asObj(senderAcc?.name)
  const rawAmount = asObj(raw?.amount)
  return {
    amount: firstNum(
      outer?.amountInSlip,
      rawAmount?.amount,
      raw?.amount,
      outer?.amount,
    ),
    transRef: firstStr(
      raw?.transRef,
      raw?.transactionId,
      raw?.payload,
      outer?.transRef,
      outer?.transactionId,
    ),
    senderName: firstStr(
      senderNameObj?.th,
      senderNameObj?.en,
      senderAcc?.name,
      sender?.displayName,
      sender?.name,
    ),
    receiverAccount: firstStr(
      recvBank?.account,
      recvAcc?.bankAccount,
      recvAcc?.value,
    ),
    receiverProxy: firstStr(recvProxy?.account, recvProxy?.value),
    receiverMobile: firstStr(
      receiver?.phone,
      recvProxy?.account,
      recvBank?.account,
    ),
    isDuplicate: Boolean(outer?.isDuplicate || data.isDuplicate),
  }
}

function extractSlipOk(data: Record<string, any>): NormalizedSlipPayload {
  const d = asObj(data.data)
  const receiver = asObj(d?.receiver)
  const sender = asObj(d?.sender)
  const recvAcc = firstStr(asObj(receiver?.account)?.value)
  const recvProxy = firstStr(asObj(receiver?.proxy)?.value)
  return {
    amount: firstNum(d?.amount),
    transRef: firstStr(d?.transRef, d?.transactionId, d?.payload),
    senderName: firstStr(sender?.displayName, sender?.name),
    receiverAccount: recvAcc,
    receiverProxy: recvProxy,
    receiverMobile: firstStr(recvProxy, recvAcc),
    isDuplicate: Boolean(
      d?.isDuplicate || data.code === 1012 || String(data.code) === '1012',
    ),
  }
}

function extractNormalizedSlip(
  provider: SlipProvider,
  data: Record<string, any>,
): NormalizedSlipPayload {
  if (provider === 'slip2sure') return extractSlip2Sure(data)
  if (provider === 'easyslip' || provider === 'thunder') {
    return extractEasySlipOrThunder(data)
  }
  if (provider === 'slipok') return extractSlipOk(data)

  const candidates = [
    extractSlip2Sure(data),
    extractEasySlipOrThunder(data),
    extractSlipOk(data),
    {
      amount: firstNum(data.amount),
      transRef: firstStr(data.transRef, data.transactionId, data.payload),
      senderName: firstStr(data.senderName, data.sender),
      receiverAccount: firstStr(data.receiverAccount),
      receiverProxy: firstStr(data.receiverProxy),
      receiverMobile: firstStr(data.receiverMobile),
      isDuplicate: Boolean(data.isDuplicate || data.is_exist),
    },
  ]
  return (
    candidates.find((c) => c.transRef || c.amount > 0) ??
    candidates[candidates.length - 1]
  )
}

function extractErrorMessage(data: Record<string, any>): string {
  const errObj = asObj(data.error)
  return firstStr(data.message, errObj?.message, data.error).slice(0, 200)
}

function isProviderDuplicateError(
  provider: SlipProvider,
  data: Record<string, any>,
): boolean {
  if (provider === 'slipok') {
    return data.code === 1012 || String(data.code) === '1012'
  }
  const errObj = asObj(data.error)
  const code = firstStr(errObj?.code, data.code).toUpperCase()
  return code === 'DUPLICATE_SLIP'
}

function buildUpstreamRequest(
  provider: SlipProvider,
  apiKey: string,
  type: string,
  file: File,
  safeName: string,
  slipConfig?: SlipVerifySettings,
): { url: string; headers: Record<string, string>; body: FormData } {
  const body = new FormData()
  if (provider === 'easyslip') {
    body.append('image', file, safeName)
    body.append('checkDuplicate', 'true')
    return {
      url:
        type === 'truemoney'
          ? 'https://api.easyslip.com/v2/verify/truewallet'
          : 'https://api.easyslip.com/v2/verify/bank',
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
    }
  }
  if (provider === 'slipok') {
    const branchId = normalizeSlipBranchId(slipConfig?.branchId)
    body.append('files', file, safeName)
    body.append('log', 'true')
    return {
      url: `https://api.slipok.com/api/line/apikey/${encodeURIComponent(branchId)}`,
      headers: { 'x-authorization': apiKey },
      body,
    }
  }
  if (provider === 'thunder') {
    body.append('image', file, safeName)
    body.append('checkDuplicate', 'true')
    return {
      url:
        type === 'truemoney'
          ? 'https://api.thunder.in.th/v2/verify/truewallet'
          : 'https://api.thunder.in.th/v2/verify/bank',
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
    }
  }
  if (provider === 'custom') {
    const bankUrl = normalizeSlipUrl(slipConfig?.customBankUrl)
    const tmUrl = normalizeSlipUrl(slipConfig?.customTrueMoneyUrl) || bankUrl
    const headerName =
      normalizeSlipHeaderName(slipConfig?.customHeader) || 'x-api-key'
    const fieldName =
      normalizeSlipFieldName(slipConfig?.customField) || 'image'
    body.append(fieldName, file, safeName)
    const headers: Record<string, string> = {}
    if (apiKey) {
      headers[headerName] =
        headerName.toLowerCase() === 'authorization' &&
        !/^(bearer|basic)\s+/i.test(apiKey)
          ? `Bearer ${apiKey}`
          : apiKey
    }
    return {
      url: type === 'truemoney' ? tmUrl : bankUrl,
      headers,
      body,
    }
  }
  body.append('image', file, safeName)
  return {
    url:
      type === 'truemoney'
        ? 'https://api.slip2sure.com/api/v0/truemoney/v2/verify'
        : 'https://api.slip2sure.com/api/v0/bank/v0/verifyByFile',
    headers: { 'x-api-key': apiKey },
    body,
  }
}

export async function verifySlip(
  form: FormData,
  cfg: AppConfig,
  db: AppDatabase,
  locale: Locale = 'th',
  slipConfig?: SlipVerifySettings,
): Promise<SlipVerifyResult> {
  const T = (key: Parameters<typeof t>[1]) => t(locale, key)
  const provider = slipConfig
    ? normalizeSlipProvider(slipConfig.provider)
    : 'slip2sure'
  const apiKey =
    (slipConfig?.apiKey || '').trim() ||
    (provider === 'slip2sure' ? cfg.s2sKey.trim() : '')

  if (provider !== 'custom' && !apiKey) {
    return {
      ok: false,
      status: 400,
      code: 'MISSING_API_KEY',
      error: T('err_slip_api_key_missing'),
    }
  }

  const type = String(form.get('type') || 'bank-image')
  if (type === 'truemoney' && !cfg.truewalletId) {
    return { ok: false, status: 400, error: T('err_truemoney_closed') }
  }
  if (type !== 'truemoney' && !cfg.bankAccount && !cfg.promptpayId) {
    return { ok: false, status: 400, error: T('err_bank_closed') }
  }

  if (provider === 'slipok') {
    if (type === 'truemoney') {
      return {
        ok: false,
        status: 400,
        code: 'UNSUPPORTED_CHANNEL',
        error: T('err_slip_truemoney_unsupported'),
      }
    }
    if (!normalizeSlipBranchId(slipConfig?.branchId)) {
      return {
        ok: false,
        status: 400,
        code: 'MISSING_BRANCH_ID',
        error: T('err_slip_branch_missing'),
      }
    }
  }

  if (provider === 'custom') {
    const bankUrl = normalizeSlipUrl(slipConfig?.customBankUrl)
    const tmUrl = normalizeSlipUrl(slipConfig?.customTrueMoneyUrl) || bankUrl
    if (!(type === 'truemoney' ? tmUrl : bankUrl)) {
      return {
        ok: false,
        status: 400,
        code: 'MISSING_SLIP_URL',
        error: T('err_slip_url_missing'),
      }
    }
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

  const safeName =
    (file.name || 'slip.jpg').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50) ||
    'slip.jpg'
  const reqSpec = buildUpstreamRequest(
    provider,
    apiKey,
    type,
    file,
    safeName,
    slipConfig,
  )
  const upstreamRes = await fetch(reqSpec.url, {
    method: 'POST',
    headers: reqSpec.headers,
    body: reqSpec.body,
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!upstreamRes) {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      error: T('err_upstream'),
    }
  }

  const upstreamData = await readJson<Record<string, any>>(upstreamRes, {})
  if (!upstreamRes.ok || upstreamData.success === false) {
    if (isProviderDuplicateError(provider, upstreamData)) {
      return {
        ok: false,
        status: 400,
        code: 'DUPLICATE_SLIP',
        error: T('err_duplicate_slip'),
      }
    }
    return {
      ok: false,
      status:
        upstreamRes.status >= 400 && upstreamRes.status < 600
          ? upstreamRes.status
          : 400,
      code:
        firstStr(
          upstreamData.result,
          asObj(upstreamData.error)?.code,
          upstreamData.code,
        ) || 'ERROR',
      error: extractErrorMessage(upstreamData) || T('err_verify_failed'),
    }
  }

  const parsed = extractNormalizedSlip(provider, upstreamData)
  if (!Number.isFinite(parsed.amount) || parsed.amount < 10) {
    return {
      ok: false,
      status: 400,
      code: 'MIN_AMOUNT',
      error: T('err_min_amount'),
    }
  }

  if (type === 'truemoney' && cfg.truewalletId) {
    if (
      !parsed.receiverMobile ||
      !matchMaskedDigits(parsed.receiverMobile, cfg.truewalletId)
    ) {
      return {
        ok: false,
        status: 400,
        code: 'WRONG_RECEIVER',
        error: T('err_wrong_receiver_truemoney'),
      }
    }
  } else if (type !== 'truemoney' && (cfg.bankAccount || cfg.promptpayId)) {
    const bankOk = cfg.bankAccount
      ? matchMaskedDigits(parsed.receiverAccount, cfg.bankAccount) ||
        matchMaskedDigits(parsed.receiverProxy, cfg.bankAccount)
      : false
    const ppOk = cfg.promptpayId
      ? matchMaskedDigits(parsed.receiverProxy, cfg.promptpayId) ||
        matchMaskedDigits(parsed.receiverAccount, cfg.promptpayId)
      : false
    if ((!parsed.receiverAccount && !parsed.receiverProxy) || (!bankOk && !ppOk)) {
      return {
        ok: false,
        status: 400,
        code: 'WRONG_RECEIVER',
        error: T('err_wrong_receiver_bank'),
      }
    }
  }

  const refId = parsed.transRef.trim()
  if (!refId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SLIP',
      error: T('err_invalid_slip'),
    }
  }
  if (parsed.isDuplicate || (await isSlipUsed(db, refId))) {
    return {
      ok: false,
      status: 400,
      code: 'DUPLICATE_SLIP',
      error: T('err_duplicate_slip'),
    }
  }

  return {
    ok: true,
    amount: parsed.amount,
    senderName: parsed.senderName || T('speech_supporter'),
    transRef: refId,
    raw: upstreamData,
  }
}
