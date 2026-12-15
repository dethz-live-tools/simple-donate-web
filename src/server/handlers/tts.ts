import '@tanstack/react-start/server-only'
import { requireApiPermission } from './auth'
import type { Bindings } from '../core/config'
import { getRuntimeEnv } from '../core/env'
import { readJson } from '../../lib/json'
import { resolveTtsConfig } from './events'
import {
  normalizeExternalTtsSpeed,
  normalizeExternalTtsUrl,
  normalizeExternalTtsVoice,
  normalizeTtsOptions,
  normalizeTtsProvider,
  synthesizeTTS,
} from '../services/tts'

export async function handleTtsPreview(
  request: Request,
  env?: Bindings,
): Promise<Response> {
  const runtimeEnv = env ?? getRuntimeEnv()
  const authErr = await requireApiPermission(
    request,
    runtimeEnv,
    'config',
    'controls',
  )
  if (authErr) return authErr

  const isPost = request.method.toUpperCase() === 'POST'
  const u = new URL(request.url)
  const body = isPost ? await readJson(request) : ({} as Record<string, any>)

  const text = String(
    isPost ? (body.text ?? '') : (u.searchParams.get('text') ?? ''),
  ).slice(0, 500)
  if (!text.trim()) return new Response('Text is required', { status: 400 })

  const ttsConfig = await resolveTtsConfig(runtimeEnv)
  const rawProvider = isPost ? body.provider : u.searchParams.get('provider')
  const provider = normalizeTtsProvider(rawProvider ?? ttsConfig.provider)

  const { voice, rate, pitch } = normalizeTtsOptions({
    voice: (isPost ? body.voice : u.searchParams.get('voice')) || ttsConfig.voice,
    rate: (isPost ? body.rate : u.searchParams.get('rate')) || ttsConfig.rate,
    pitch:
      (isPost ? body.pitch : u.searchParams.get('pitch')) || ttsConfig.pitch,
  })

  const rawExternalUrl = isPost
    ? body.externalUrl
    : u.searchParams.get('externalUrl')
  const externalUrl =
    typeof rawExternalUrl === 'string' && rawExternalUrl.trim()
      ? normalizeExternalTtsUrl(rawExternalUrl)
      : ttsConfig.externalUrl
  const externalToken =
    isPost &&
    typeof body.externalToken === 'string' &&
    body.externalToken.trim()
      ? body.externalToken.trim()
      : ttsConfig.externalToken
  const rawExternalVoice = isPost
    ? body.externalVoice
    : u.searchParams.get('externalVoice')
  const externalVoice =
    typeof rawExternalVoice === 'string' && rawExternalVoice.trim()
      ? normalizeExternalTtsVoice(rawExternalVoice)
      : ttsConfig.externalVoice
  const rawExternalSpeed = isPost
    ? body.externalSpeed
    : u.searchParams.get('externalSpeed')
  const externalSpeed =
    rawExternalSpeed !== undefined &&
    rawExternalSpeed !== null &&
    rawExternalSpeed !== ''
      ? normalizeExternalTtsSpeed(rawExternalSpeed)
      : ttsConfig.externalSpeed

  if (provider === 'external' && !externalUrl) {
    return new Response('External TTS URL is required', { status: 400 })
  }

  try {
    const res = await synthesizeTTS(text, {
      provider,
      voice,
      rate,
      pitch,
      externalUrl,
      externalToken,
      externalVoice,
      externalSpeed,
    })
    return new Response(new Uint8Array(res.audio), {
      headers: {
        'Content-Type': res.mimeType || 'audio/mpeg',
        'Cache-Control': isPost ? 'no-store' : 'private, max-age=3600',
      },
    })
  } catch (err: any) {
    return new Response(err?.message || 'TTS synthesis failed', { status: 500 })
  }
}
