export function safeAudioUrl(raw: unknown): string {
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
