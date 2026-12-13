import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t  } from '../../../i18n'
import type {I18nKey} from '../../../i18n';
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/leaderboard')({
  loader: () => getControlPageData({ data: {} }),
  component: LeaderboardControlRoute,
})

function LeaderboardControlContent() {
  const { lang } = useAppContext()
  const { sendCommand } = useControlBus()
  const T = (k: I18nKey) => t(lang, k)

  const [title, setTitle] = useState('TOP DONORS')
  const [limit, setLimit] = useState(5)
  const [transparent, setTransparent] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const safeTitle = title.trim() || 'TOP DONORS'
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 5))
  const path = `/overlay/leaderboard?limit=${encodeURIComponent(String(safeLimit))}&title=${encodeURIComponent(safeTitle)}${
    transparent ? '&transparent=1' : ''
  }`
  const fullUrl = origin ? `${origin}${path}` : path

  const applyPreset = (n: number) => {
    setLimit(n)
    sendCommand('leaderboard', { limit: n, title: safeTitle, transparent })
  }

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-primary/40 bg-ctp-crust p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_ov_lb_title')}
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              readOnly
              value={fullUrl}
              className="min-w-[200px] flex-1 rounded-md border border-ctp-surface2 bg-neutral px-3 py-2 font-mono text-xs text-text"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(fullUrl)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1800)
                } catch {}
              }}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {copied ? T('home_copied') : T('ctrl_copy_url')}
            </button>
            <a
              href={path}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs text-primary hover:underline"
            >
              {T('ctrl_open_preview')}
            </a>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
            <input
              type="checkbox"
              checked={transparent}
              onChange={(e) => {
                const next = e.target.checked
                setTransparent(next)
                sendCommand('leaderboard', {
                  title: safeTitle,
                  limit: safeLimit,
                  transparent: next,
                })
              }}
            />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
          <p className="text-xs text-ctp-subtext0">{T('ctrl_ov_lb_desc')}</p>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_lb_options')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_lb_options_sub')}
        </p>

        <div className="mb-4 flex flex-wrap gap-2">
          {[3, 5, 10, 20].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => applyPreset(n)}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              Top {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => sendCommand('reload')}
            className="rounded-md border border-ctp-sapphire bg-ctp-sapphire px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-sapphire cursor-pointer"
          >
            {T('ctrl_force_reload')}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendCommand('leaderboard', {
              title: safeTitle,
              limit: safeLimit,
              transparent,
            })
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_lb_header_label')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="TOP DONORS"
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_lb_limit_label')}
              </label>
              <input
                type="number"
                value={limit}
                min={1}
                max={50}
                onChange={(e) => setLimit(Number(e.target.value))}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-md border border-primary bg-primary px-5 py-2.5 text-sm font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {T('ctrl_lb_apply_btn')}
          </button>
        </form>
      </details>
    </div>
  )
}

function LeaderboardControlRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="leaderboard"
      title={t(lang, 'ctrl_leaderboard_title')}
      subtitle={t(lang, 'ctrl_leaderboard_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay/leaderboard?limit=5&title=TOP+DONORS"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <LeaderboardControlContent />
    </ControlLayout>
  )
}
