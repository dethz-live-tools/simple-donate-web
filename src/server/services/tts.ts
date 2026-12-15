import '@tanstack/react-start/server-only'

export const EDGE_TTS_VOICES = [
  {
    id: 'th-TH-NiwatNeural',
    name: 'Thai - Niwat (Male)',
    lang: 'th-TH',
    gender: 'Male',
  },
  {
    id: 'th-TH-PremwadeeNeural',
    name: 'Thai - Premwadee (Female)',
    lang: 'th-TH',
    gender: 'Female',
  },
  {
    id: 'en-US-AriaNeural',
    name: 'English (US) - Aria (Female)',
    lang: 'en-US',
    gender: 'Female',
  },
  {
    id: 'en-US-GuyNeural',
    name: 'English (US) - Guy (Male)',
    lang: 'en-US',
    gender: 'Male',
  },
  {
    id: 'en-US-JennyNeural',
    name: 'English (US) - Jenny (Female)',
    lang: 'en-US',
    gender: 'Female',
  },
  {
    id: 'ja-JP-NanamiNeural',
    name: 'Japanese - Nanami (Female)',
    lang: 'ja-JP',
    gender: 'Female',
  },
  {
    id: 'ja-JP-KeitaNeural',
    name: 'Japanese - Keita (Male)',
    lang: 'ja-JP',
    gender: 'Male',
  },
] as const

export const VOICE_FALLBACKS: Record<string, string> = {
  'th-TH-PremwadeeNeural': 'th-TH-NiwatNeural',
  'th-TH-NiwatNeural': 'th-TH-PremwadeeNeural',
  'en-US-AriaNeural': 'en-US-GuyNeural',
  'en-US-GuyNeural': 'en-US-AriaNeural',
  'ja-JP-NanamiNeural': 'ja-JP-KeitaNeural',
  'ja-JP-KeitaNeural': 'ja-JP-NanamiNeural',
}

const TRUSTED_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4'
const VERSION_MS_GEC = '1-155.0.4283.45'
const WSS_URL =
  'wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1'

export type TtsProvider = 'edge' | 'external'

export type EdgeTtsOptions = {
  voice?: string
  rate?: string
  pitch?: string
  volume?: string
  timeoutMs?: number
}

export type ExternalTtsOptions = {
  url: string
  token?: string
  voice?: string
  speed?: number
  timeoutMs?: number
}

export type TtsSynthesizeOptions = {
  provider?: TtsProvider
  voice?: string
  rate?: string
  pitch?: string
  externalUrl?: string
  externalToken?: string
  externalVoice?: string
  externalSpeed?: number
  timeoutMs?: number
}

const MAX_EXTERNAL_TTS_BYTES = 4 * 1024 * 1024

export function normalizeTtsProvider(raw: unknown): TtsProvider {
  return raw === 'external' ? 'external' : 'edge'
}

export function normalizeExternalTtsUrl(raw: unknown): string {
  const s = String(raw ?? '')
    .trim()
    .slice(0, 512)
  if (!s) return ''
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''
  } catch {
    return ''
  }
}

export function normalizeExternalTtsVoice(raw: unknown): string {
  const s = String(raw ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 120)
  return s || 'm_young_clear'
}

export function normalizeExternalTtsSpeed(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return 1.0
  return Math.round(Math.max(0.25, Math.min(4.0, n)) * 100) / 100
}

function readWavSampleRate(bytes: Uint8Array): number {
  if (
    bytes.length >= 44 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    const rate = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).getUint32(24, true)
    if (rate >= 8000 && rate <= 192000) return rate
  }
  return 24000
}

export async function generateSecMsGec(
  trustedClientToken = TRUSTED_TOKEN,
): Promise<string> {
  const ticks = Math.floor(Date.now() / 1000) + 11644473600
  const rounded = ticks - (ticks % 300)
  const windowsTicks = (BigInt(rounded) * 10000000n).toString()
  const data = new TextEncoder().encode(`${windowsTicks}${trustedClientToken}`)
  const hashBuf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

function escapeXML(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const ALLOWED_VOICE_IDS = new Set<string>(EDGE_TTS_VOICES.map((v) => v.id))

function formatRate(rate?: string): string {
  if (!rate) return '+0%'
  const trimmed = rate.trim()
  if (/^[+-]?\d{1,3}%$/.test(trimmed)) {
    return trimmed.startsWith('+') || trimmed.startsWith('-')
      ? trimmed
      : `+${trimmed}`
  }
  const num = Number(trimmed)
  if (Number.isFinite(num) && num >= -100 && num <= 200) {
    const rounded = Math.round(num)
    return rounded >= 0 ? `+${rounded}%` : `${rounded}%`
  }
  return '+0%'
}

function formatPitch(pitch?: string): string {
  if (!pitch) return '+0Hz'
  const trimmed = pitch.trim()
  if (/^[+-]?\d{1,3}Hz$/.test(trimmed)) {
    return trimmed.startsWith('+') || trimmed.startsWith('-')
      ? trimmed
      : `+${trimmed}`
  }
  const num = Number(trimmed)
  if (Number.isFinite(num) && num >= -200 && num <= 200) {
    const rounded = Math.round(num)
    return rounded >= 0 ? `+${rounded}Hz` : `${rounded}Hz`
  }
  return '+0Hz'
}

function formatVolume(volume?: string): string {
  if (!volume) return '+0%'
  const trimmed = volume.trim()
  if (/^[+-]?\d{1,3}%$/.test(trimmed)) {
    return trimmed.startsWith('+') || trimmed.startsWith('-')
      ? trimmed
      : `+${trimmed}`
  }
  return '+0%'
}

export function normalizeTtsOptions(opts: {
  voice?: unknown
  rate?: unknown
  pitch?: unknown
}): {
  voice: string
  rate: string
  pitch: string
} {
  const v =
    typeof opts.voice === 'string' && ALLOWED_VOICE_IDS.has(opts.voice)
      ? opts.voice
      : 'th-TH-NiwatNeural'
  return {
    voice: v,
    rate: formatRate(typeof opts.rate === 'string' ? opts.rate : undefined),
    pitch: formatPitch(typeof opts.pitch === 'string' ? opts.pitch : undefined),
  }
}

export function buildSSML(
  text: string,
  voice = 'th-TH-NiwatNeural',
  rate = '+0%',
  pitch = '+0Hz',
  volume = '+0%',
): string {
  const safeVoice = ALLOWED_VOICE_IDS.has(voice) ? voice : 'th-TH-NiwatNeural'
  const lang = safeVoice.split('-').slice(0, 2).join('-') || 'th-TH'
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${lang}">
  <voice name="${safeVoice}">
    <prosody pitch="${formatPitch(pitch)}" rate="${formatRate(rate)}" volume="${formatVolume(volume)}">
      ${escapeXML(text)}
    </prosody>
  </voice>
</speak>`
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 8192
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode.apply(null, chunk as unknown as number[])
  }
  return btoa(binary)
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return result
}

export async function synthesizeEdgeTTS(
  text: string,
  options: EdgeTtsOptions = {},
): Promise<{
  audio: Uint8Array
  audioBase64: string
  sampleRate: number
  mimeType: string
}> {
  const cleanSpokenText = String(text || '')
    .replace(/[*＊]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleanSpokenText) {
    return {
      audio: new Uint8Array(0),
      audioBase64: '',
      sampleRate: 24000,
      mimeType: 'audio/mpeg',
    }
  }

  const voice = options.voice || 'th-TH-NiwatNeural'
  const rate = options.rate || '+0%'
  const pitch = options.pitch || '+0Hz'
  const timeoutMs = options.timeoutMs || 10000

  const secMsGec = await generateSecMsGec()
  const connId = crypto.randomUUID().replace(/-/g, '')
  const reqId = crypto.randomUUID().replace(/-/g, '')
  const timestamp = new Date().toISOString()
  const url = `${WSS_URL}?Ocp-Apim-Subscription-Key=${TRUSTED_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${VERSION_MS_GEC}&ConnectionId=${connId}`

  const headers: Record<string, string> = {
    Pragma: 'no-cache',
    'Cache-Control': 'no-cache',
    Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0',
  }

  const format = 'audio-24khz-48kbitrate-mono-mp3'
  const ssml = buildSSML(cleanSpokenText, voice, rate, pitch)
  const cfgMsg =
    `X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
    `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":false,"wordBoundaryEnabled":false},"outputFormat":"${format}"}}}}`
  const ssmlMsg = `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}\r\nPath:ssml\r\n\r\n${ssml}`

  const chunks: Uint8Array[] = []
  let ws: any = null

  // 1. Cloudflare Workers fetch upgrade with wss
  try {
    const httpUrl = url.replace(/^wss:\/\//i, 'https://')
    const resp = await fetch(httpUrl, {
      headers: {
        Upgrade: 'websocket',
        Connection: 'Upgrade',
        ...headers,
      },
    }).catch(() => null)
    if (resp && (resp as any).webSocket) {
      ws = (resp as any).webSocket
      ws.accept?.()
    }
  } catch {}

  // 2. Global WebSocket with headers (Bun) or plain WebSocket
  if (!ws) {
    try {
      ws = new (globalThis.WebSocket as any)(url, { headers })
    } catch {
      try {
        ws = new globalThis.WebSocket(url)
      } catch {}
    }
  }

  if (!ws) throw new Error('Failed to create WebSocket client')

  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      finish(new Error(`Edge TTS timed out for voice ${voice}`))
    }, timeoutMs)

    function finish(err?: Error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        if ('onerror' in ws) ws.onerror = () => {}
        ws?.close?.()
      } catch {}
      if (err) {
        reject(err)
      } else {
        const audio = concatChunks(chunks)
        if (audio.length === 0) {
          reject(new Error(`No audio data received for voice ${voice}`))
          return
        }
        const audioBase64 = uint8ArrayToBase64(audio)
        resolve({
          audio,
          audioBase64,
          sampleRate: 24000,
          mimeType: 'audio/mpeg',
        })
      }
    }

    try {
      ws.binaryType = 'arraybuffer'
    } catch {}

    const onOpen = () => {
      try {
        ws?.send(cfgMsg)
        ws?.send(ssmlMsg)
      } catch (err: any) {
        finish(err)
      }
    }

    if (ws.readyState === 1) {
      onOpen()
    }

    const handleMessage = (raw: any, isBinary?: boolean) => {
      let data = raw
      if (
        raw &&
        typeof raw === 'object' &&
        'data' in raw &&
        isBinary === undefined
      ) {
        data = raw.data
      }

      if (typeof data === 'string') {
        if (data.includes('Path:turn.end')) finish()
        return
      }

      if (isBinary === false) {
        const textMsg =
          data instanceof ArrayBuffer || ArrayBuffer.isView(data)
            ? new TextDecoder().decode(data)
            : String(data || '')
        if (textMsg.includes('Path:turn.end')) finish()
        return
      }

      let buf: ArrayBuffer | null = null
      let byteOffset = 0
      let byteLength = 0
      if (data instanceof ArrayBuffer) {
        buf = data
        byteOffset = 0
        byteLength = data.byteLength
      } else if (ArrayBuffer.isView(data)) {
        buf = data.buffer as ArrayBuffer
        byteOffset = data.byteOffset
        byteLength = data.byteLength
      }

      if (buf && byteLength >= 2) {
        const view = new DataView(buf, byteOffset, byteLength)
        const headerLen = view.getUint16(0)
        if (headerLen > 0 && byteLength >= 2 + headerLen) {
          const headerStr = new TextDecoder().decode(
            new Uint8Array(buf, byteOffset + 2, headerLen),
          )
          if (headerStr.includes('Path:audio')) {
            const audioSlice = new Uint8Array(
              buf,
              byteOffset + 2 + headerLen,
              byteLength - 2 - headerLen,
            )
            if (audioSlice.length > 0) chunks.push(new Uint8Array(audioSlice))
            return
          }
        }
        try {
          const textMsg = new TextDecoder().decode(
            new Uint8Array(buf, byteOffset, byteLength),
          )
          if (textMsg.includes('Path:turn.end')) {
            finish()
          }
        } catch {}
      }
    }

    const onError = (e: any) =>
      finish(new Error(e?.message || 'WebSocket synthesis error'))
    const onClose = (code?: any, reason?: any) => {
      if (code && typeof code === 'number' && code !== 1000) {
        finish(
          new Error(
            `Edge TTS closed with code ${code}: ${reason ? reason.toString() : ''}`,
          ),
        )
      } else {
        finish()
      }
    }

    if ('addEventListener' in ws) {
      ws.addEventListener('open', onOpen)
      ws.addEventListener('message', (ev: any) => handleMessage(ev))
      ws.addEventListener('error', onError)
      ws.addEventListener('close', onClose)
    } else {
      ;(ws).onopen = onOpen
      ;(ws).onmessage = (ev: any) => handleMessage(ev)
      ;(ws).onerror = onError
      ;(ws).onclose = onClose
    }
  })
}

export async function generateEdgeTTS(
  text: string,
  options: EdgeTtsOptions = {},
): Promise<{ audioBase64?: string; sampleRate: number; mimeType?: string }> {
  if (!text || !text.trim()) return { sampleRate: 24000 }
  const primaryVoice = options.voice || 'th-TH-NiwatNeural'

  try {
    const res = await synthesizeEdgeTTS(text, {
      ...options,
      voice: primaryVoice,
    })
    return {
      audioBase64: res.audioBase64,
      sampleRate: res.sampleRate,
      mimeType: res.mimeType,
    }
  } catch (err: any) {
    console.warn(
      `Edge TTS failed for voice ${primaryVoice}:`,
      err?.message || err,
    )
    const fallbackVoice = VOICE_FALLBACKS[primaryVoice]
    if (fallbackVoice && fallbackVoice !== primaryVoice) {
      try {
        const res = await synthesizeEdgeTTS(text, {
          ...options,
          voice: fallbackVoice,
        })
        return {
          audioBase64: res.audioBase64,
          sampleRate: res.sampleRate,
          mimeType: res.mimeType,
        }
      } catch (fallbackErr: any) {
        console.error(
          `Edge TTS fallback ${fallbackVoice} failed:`,
          fallbackErr?.message || fallbackErr,
        )
      }
    }
    return { sampleRate: 24000 }
  }
}

export async function synthesizeExternalTTS(
  text: string,
  options: ExternalTtsOptions,
): Promise<{
  audio: Uint8Array
  audioBase64: string
  sampleRate: number
  mimeType: string
}> {
  const cleanSpokenText = String(text || '')
    .replace(/[*＊]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleanSpokenText) {
    return {
      audio: new Uint8Array(0),
      audioBase64: '',
      sampleRate: 24000,
      mimeType: 'audio/wav',
    }
  }

  const url = normalizeExternalTtsUrl(options.url)
  if (!url) throw new Error('External TTS URL is required')

  const voice = normalizeExternalTtsVoice(options.voice)
  const speed = normalizeExternalTtsSpeed(options.speed)
  const token = String(options.token || '').trim()
  const timeoutMs = options.timeoutMs || 15000

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'audio/*, application/octet-stream',
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: cleanSpokenText, voice, speed }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    throw new Error(`External TTS HTTP ${res.status}`)
  }

  const chunks: Uint8Array[] = []
  let total = 0
  if (res.body) {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value.byteLength > 0) {
        total += value.byteLength
        if (total > MAX_EXTERNAL_TTS_BYTES) {
          await reader.cancel().catch(() => {})
          throw new Error('External TTS audio exceeds size limit')
        }
        chunks.push(value)
      }
    }
  } else {
    const ab = await res.arrayBuffer()
    if (ab.byteLength > MAX_EXTERNAL_TTS_BYTES) {
      throw new Error('External TTS audio exceeds size limit')
    }
    if (ab.byteLength > 0) chunks.push(new Uint8Array(ab))
  }

  const audio = concatChunks(chunks)
  if (audio.length === 0) {
    throw new Error('External TTS returned empty audio')
  }

  const rawContentType = res.headers
    .get('content-type')
    ?.split(';')[0]
    ?.trim()
    .toLowerCase()
  const mimeType =
    rawContentType && rawContentType.startsWith('audio/')
      ? rawContentType
      : 'audio/wav'

  return {
    audio,
    audioBase64: uint8ArrayToBase64(audio),
    sampleRate: readWavSampleRate(audio),
    mimeType,
  }
}

export async function synthesizeTTS(
  text: string,
  options: TtsSynthesizeOptions = {},
): Promise<{
  audio: Uint8Array
  audioBase64: string
  sampleRate: number
  mimeType: string
}> {
  if (normalizeTtsProvider(options.provider) === 'external') {
    return synthesizeExternalTTS(text, {
      url: options.externalUrl || '',
      token: options.externalToken,
      voice: options.externalVoice,
      speed: options.externalSpeed,
      timeoutMs: options.timeoutMs,
    })
  }
  return synthesizeEdgeTTS(text, {
    voice: options.voice,
    rate: options.rate,
    pitch: options.pitch,
    timeoutMs: options.timeoutMs,
  })
}

export async function generateTTS(
  text: string,
  options: TtsSynthesizeOptions = {},
): Promise<{ audioBase64?: string; sampleRate: number; mimeType?: string }> {
  if (!text || !text.trim()) return { sampleRate: 24000 }
  if (normalizeTtsProvider(options.provider) === 'external') {
    try {
      const res = await synthesizeExternalTTS(text, {
        url: options.externalUrl || '',
        token: options.externalToken,
        voice: options.externalVoice,
        speed: options.externalSpeed,
        timeoutMs: options.timeoutMs,
      })
      return {
        audioBase64: res.audioBase64,
        sampleRate: res.sampleRate,
        mimeType: res.mimeType,
      }
    } catch (err: any) {
      console.warn('External TTS failed:', err?.message || err)
      return { sampleRate: 24000 }
    }
  }
  return generateEdgeTTS(text, {
    voice: options.voice,
    rate: options.rate,
    pitch: options.pitch,
    timeoutMs: options.timeoutMs,
  })
}
