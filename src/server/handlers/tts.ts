import '@tanstack/react-start/server-only'
import { requireApiPermission } from './auth'
import type { Bindings } from '../core/config'
import { getRuntimeEnv } from '../core/env'
import { resolveTtsConfig } from './events'
import { normalizeTtsOptions, synthesizeEdgeTTS } from '../services/tts'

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
  const u = new URL(request.url)
  const text = (u.searchParams.get('text') || '').slice(0, 500)
  if (!text.trim()) return new Response('Text is required', { status: 400 })
  const ttsConfig = await resolveTtsConfig(runtimeEnv)
  const { voice, rate, pitch } = normalizeTtsOptions({
    voice: u.searchParams.get('voice') || ttsConfig.voice,
    rate: u.searchParams.get('rate') || ttsConfig.rate,
    pitch: u.searchParams.get('pitch') || ttsConfig.pitch,
  })
  try {
    const res = await synthesizeEdgeTTS(text, { voice, rate, pitch })
    return new Response(new Uint8Array(res.audio), {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch (err: any) {
    return new Response(err?.message || 'TTS synthesis failed', { status: 500 })
  }
}
