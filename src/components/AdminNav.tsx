import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { t  } from '../i18n'
import type {Locale} from '../i18n';
import { DISCORD_PERMISSIONS  } from '../lib/permissions'
import type {DiscordPermission} from '../lib/permissions';
import type { OverlayStatus } from '../server/handlers/events'
import { useAppContext } from './AppProvider'
import { LangSwitch } from './LangSwitch'
import { OverlayBadge } from './OverlayBadge'

export type AdminSection = 'dashboard' | 'controls' | 'config' | 'access'

export function AdminNav({
  active,
  lang: langProp,
  overlayStatus,
  openOverlayHref = '/overlay',
  permissions,
  sessionTimeoutMs = 3_600_000,
}: {
  active: AdminSection
  lang?: Locale
  overlayStatus?: OverlayStatus
  openOverlayHref?: string
  permissions?: DiscordPermission[]
  sessionTimeoutMs?: number
}) {
  const { lang: ctxLang } = useAppContext()
  const lang = langProp ?? ctxLang
  const [urlError, setUrlError] = useState<'forbidden' | 'unauthorized' | null>(
    null,
  )

  const overlayOnline = Boolean(overlayStatus?.online)
  const clientCount = overlayStatus?.count ?? (overlayOnline ? 1 : 0)
  const effectivePerms: readonly DiscordPermission[] =
    permissions && permissions.length > 0 ? permissions : DISCORD_PERMISSIONS
  const can = (section: DiscordPermission) => effectivePerms.includes(section)

  useEffect(() => {
    try {
      const u = new URL(window.location.href)
      const err = u.searchParams.get('error')
      if (err === 'unauthorized' || err === 'forbidden') {
        setUrlError(err)
        u.searchParams.delete('error')
        window.history.replaceState(null, '', u.pathname + u.search + u.hash)
      }
    } catch {}
  }, [])

  useEffect(() => {
    const timeoutMs = Math.max(60_000, sessionTimeoutMs)
    const refreshIntervalMs = Math.max(30_000, Math.floor(timeoutMs * 0.5))
    let lastActive = Date.now()
    let lastRefresh = Date.now()
    let dirty = false

    const touch = () => {
      lastActive = Date.now()
      dirty = true
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((ev) =>
      window.addEventListener(ev, touch, { passive: true }),
    )

    const timer = setInterval(() => {
      const now = Date.now()
      if (now - lastActive >= timeoutMs) {
        fetch('/api/manage/logout', { method: 'POST' }).finally(() => {
          window.location.replace('/login?error=session_expired')
        })
        return
      }
      if (dirty && now - lastRefresh >= refreshIntervalMs) {
        dirty = false
        lastRefresh = now
        fetch('/api/manage/auth/refresh', { method: 'POST' })
          .then((r) => {
            if (r.status === 401)
              window.location.replace('/login?error=session_expired')
          })
          .catch(() => {})
      }
    }, 15_000)

    return () => {
      clearInterval(timer)
      events.forEach((ev) => window.removeEventListener(ev, touch))
    }
  }, [sessionTimeoutMs])

  const pillClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 font-mono text-xs font-medium whitespace-nowrap transition-colors ${
      isActive
        ? 'border-primary bg-primary text-ctp-crust'
        : 'border-ctp-surface2 bg-ctp-crust text-text hover:border-primary/60 hover:bg-ctp-surface0 hover:text-primary'
    }`

  return (
    <>
      <nav className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-ctp-surface1 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {can('dashboard') && (
            <Link
              to="/dashboard"
              search={{ page: 1, perPage: 20 }}
              className={pillClass(active === 'dashboard')}
            >
              {t(lang, 'nav_dashboard')}
            </Link>
          )}
          {can('controls') && (
            <Link
              to="/overlay/control"
              className={pillClass(active === 'controls')}
            >
              {t(lang, 'dash_overlay_controls')}
            </Link>
          )}
          {can('config') && (
            <Link
              to="/dashboard/config"
              className={pillClass(active === 'config')}
            >
              {t(lang, 'nav_config')}
            </Link>
          )}
          {can('access') && (
            <Link
              to="/dashboard/access"
              className={pillClass(active === 'access')}
            >
              {t(lang, 'dash_access_link')}
            </Link>
          )}
          <Link
            to="/"
            search={{ sid: '' }}
            className="inline-flex items-center gap-1.5 rounded-sm border border-ctp-surface1 bg-ctp-crust px-3 py-1.5 font-mono text-xs font-medium text-ctp-subtext0 whitespace-nowrap transition-colors hover:border-primary/60 hover:text-primary"
          >
            {t(lang, 'ctrl_donate_page')} &rarr;
          </Link>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {overlayStatus !== undefined && (
            <OverlayBadge
              online={overlayOnline}
              count={clientCount}
              lang={lang}
            />
          )}
          <a
            href={openOverlayHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-sm border border-primary/60 bg-ctp-crust px-3 py-1.5 font-mono text-xs font-medium text-primary whitespace-nowrap transition-colors hover:bg-primary hover:text-ctp-crust"
          >
            {t(lang, 'dash_open_overlay')} &#8599;
          </a>
          <LangSwitch lang={lang} />
          <form method="post" action="/logout" className="m-0 inline">
            <button
              type="submit"
              className="rounded-sm border border-danger bg-danger px-3 py-1.5 font-mono text-xs font-semibold text-ctp-crust whitespace-nowrap transition-colors hover:bg-ctp-crust hover:text-danger cursor-pointer"
            >
              {t(lang, 'dash_logout')}
            </button>
          </form>
        </div>
      </nav>

      {urlError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-md border border-danger/60 bg-ctp-crust px-4 py-3 text-sm text-danger"
        >
          <span>
            <strong className="font-semibold">
              {t(lang, 'swal_unauthorized_title')}:{' '}
            </strong>
            {t(
              lang,
              urlError === 'forbidden'
                ? 'swal_forbidden_text'
                : 'swal_unauthorized_text',
            )}
          </span>
          <button
            type="button"
            onClick={() => setUrlError(null)}
            className="rounded-sm border border-danger/40 px-2 py-0.5 font-mono text-xs hover:bg-danger hover:text-ctp-crust cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}
    </>
  )
}
