import '@tanstack/react-start/server-only'
import { resolveLocale } from '../../i18n'
import type { Locale } from '../../i18n'
import type { Bindings } from './config'

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') || ''
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const rawVal = part.slice(idx + 1).trim()
    try {
      out[key] = decodeURIComponent(rawVal)
    } catch {
      out[key] = rawVal
    }
  }
  return out
}

export function getRequestCookie(request: Request, name: string): string {
  return parseCookies(request)[name] ?? ''
}

export function serializeCookie(
  name: string,
  value: string,
  opts?: {
    httpOnly?: boolean
    secure?: boolean
    path?: string
    sameSite?: 'Lax' | 'Strict' | 'None'
    maxAge?: number
  },
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`]
  parts.push(`Path=${opts?.path ?? '/'}`)
  if (opts?.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`)
  if (opts?.httpOnly) parts.push('HttpOnly')
  if (opts?.secure) parts.push('Secure')
  if (opts?.sameSite) parts.push(`SameSite=${opts.sameSite}`)
  return parts.join('; ')
}

export function json(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
  }
  return new Response(JSON.stringify(data), { status, headers })
}

export function redirectResponse(
  location: string,
  status = 302,
  setCookies?: string[],
): Response {
  const headers = new Headers({ Location: location })
  if (setCookies) {
    for (const c of setCookies) headers.append('Set-Cookie', c)
  }
  return new Response(null, { status, headers })
}

export function getRequestLocale(request: Request, env?: Bindings): Locale {
  const url = new URL(request.url)
  const query: Record<string, string> = {}
  url.searchParams.forEach((v, k) => {
    query[k] = v
  })
  return resolveLocale(
    query,
    request.headers.get('cookie') ?? undefined,
    request.headers.get('accept-language') ?? undefined,
    env?.DEFAULT_LANG,
  )
}

export function isCsrfExempt(request: Request): boolean {
  const method = request.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true

  const authHeader = request.headers.get('authorization') || ''
  if (
    authHeader.toLowerCase().startsWith('bearer ') &&
    authHeader.slice(7).trim().length > 0
  ) {
    return true
  }

  const pathname = new URL(request.url).pathname
  if (
    pathname === '/api/manage/login' ||
    pathname === '/api/manage/setup' ||
    pathname === '/api/donate/session' ||
    pathname.startsWith('/api/tiktok/') ||
    pathname.startsWith('/_serverFn/')
  ) {
    return true
  }

  return false
}

export function verifyCsrf(request: Request): Response | null {
  if (isCsrfExempt(request)) return null
  const expectedOrigin = new URL(request.url).origin
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).origin === expectedOrigin) return null
    } catch {}
    return json({ ok: false, error: 'CSRF_FORBIDDEN' }, 403)
  }
  if (request.headers.get('sec-fetch-site') === 'same-origin') {
    return null
  }
  return json({ ok: false, error: 'CSRF_FORBIDDEN' }, 403)
}

const CSP_VALUE = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' https: data: blob:",
  "connect-src 'self'",
  'frame-src https://challenges.cloudflare.com',
].join('; ')

export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers)
  if (!headers.has('Content-Security-Policy'))
    headers.set('Content-Security-Policy', CSP_VALUE)
  if (!headers.has('X-Content-Type-Options'))
    headers.set('X-Content-Type-Options', 'nosniff')
  if (!headers.has('X-Frame-Options'))
    headers.set('X-Frame-Options', 'SAMEORIGIN')
  if (!headers.has('Referrer-Policy'))
    headers.set('Referrer-Policy', 'no-referrer')
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
