import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t } from '../../../i18n'
import type { I18nKey } from '../../../i18n'
import { readJson } from '../../../lib/json'
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/')({
  loader: () => getControlPageData({ data: {} }),
  component: OverlayControlOverviewRoute,
})

function OverlayUrlCard({
  title,
  desc,
  btnLabel,
  btnTo,
  basePath,
  cmdAction,
  cmdExtra = {},
}: {
  title: string
  desc: string
  btnLabel: string
  btnTo: string
  basePath: string
  cmdAction: string
  cmdExtra?: Record<string, any>
}) {
  const { lang } = useAppContext()
  const { sendCommand } = useControlBus()
  const [transparent, setTransparent] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const sep = basePath.includes('?') ? '&' : '?'
  const path = transparent ? `${basePath}${sep}transparent=1` : basePath
  const fullUrl = origin ? `${origin}${path}` : path

  return (
    <details
      open
      className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
    >
      <summary className="cursor-pointer font-semibold text-primary select-none">
        {title}
      </summary>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs text-ctp-subtext0">{desc}</span>
          <Link
            to={btnTo}
            className="rounded-sm border border-primary bg-primary px-3 py-1.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary"
          >
            {btnLabel} &rarr;
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            readOnly
            value={fullUrl}
            className="min-w-[200px] flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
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
            {copied ? t(lang, 'home_copied') : t(lang, 'ctrl_copy')}
          </button>
          <a
            href={path}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-xs text-primary hover:underline"
          >
            {t(lang, 'ctrl_test')}
          </a>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
          <input
            type="checkbox"
            checked={transparent}
            onChange={(e) => {
              const next = e.target.checked
              setTransparent(next)
              sendCommand(cmdAction, { ...cmdExtra, transparent: next })
            }}
          />
          <span>{t(lang, 'ctrl_transparent_bg')}</span>
        </label>
      </div>
    </details>
  )
}

function OverviewContent() {
  const { lang } = useAppContext()
  const { overlayStatus, sendCommand, showStatus, log, updateState } =
    useControlBus()
  const T = (k: I18nKey) => t(lang, k)
  const ttsEnabled =
    typeof overlayStatus.ttsEnabled === 'boolean'
      ? overlayStatus.ttsEnabled
      : true

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-primary/40 bg-ctp-crust p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_select_overlay')}
        </summary>
        <div className="mt-4 space-y-4">
          <OverlayUrlCard
            title={T('ctrl_ov_alert_title')}
            desc={T('ctrl_ov_alert_desc')}
            btnLabel={T('ctrl_ov_alert_btn')}
            btnTo="/overlay/control/alert"
            basePath="/overlay"
            cmdAction="alert"
          />
          <OverlayUrlCard
            title={T('ctrl_ov_lb_title')}
            desc={T('ctrl_ov_lb_desc')}
            btnLabel={T('ctrl_ov_lb_btn')}
            btnTo="/overlay/control/leaderboard"
            basePath="/overlay/leaderboard?limit=5"
            cmdAction="leaderboard"
          />
          <OverlayUrlCard
            title={T('ctrl_ov_cd_title')}
            desc={T('ctrl_ov_cd_desc')}
            btnLabel={T('ctrl_ov_cd_btn')}
            btnTo="/overlay/control/countdown"
            basePath="/overlay/countdown?minutes=10&title=STARTING+SOON"
            cmdAction="countdown"
            cmdExtra={{ cmd: 'bg', mode: 'countdown' }}
          />
          <OverlayUrlCard
            title={T('ctrl_ov_sub_title')}
            desc={T('ctrl_ov_sub_desc')}
            btnLabel={T('ctrl_ov_sub_btn')}
            btnTo="/overlay/control/subathon"
            basePath="/overlay/subathon?minutes=10&rate=6"
            cmdAction="subathon"
            cmdExtra={{ cmd: 'bg', mode: 'subathon' }}
          />
          <p className="text-xs leading-relaxed text-ctp-subtext0">
            {T('ctrl_obs_audio_hint')}
          </p>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_global_actions')}
        </summary>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => sendCommand('reload')}
            className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {T('ctrl_force_reload')}
          </button>
          <button
            type="button"
            onClick={() => sendCommand('clear')}
            className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {T('ctrl_clear_queue')}
          </button>
          <button
            type="button"
            onClick={() => sendCommand('disconnect')}
            className="rounded-md border border-danger bg-danger px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-danger cursor-pointer"
          >
            {T('ctrl_disconnect_reset')}
          </button>
          <button
            type="button"
            onClick={async () => {
              showStatus(T('dash_sending'))
              try {
                const res = await fetch('/api/events/heartbeat', {
                  method: 'POST',
                })
                const d = await readJson<Record<string, any> | null>(res, null)
                showStatus(`${T('dash_saved')} (heartbeat)`)
                log('Manual heartbeat ping sent', 'success')
                if (d) updateState(d)
              } catch (err: any) {
                showStatus(`Error: ${err.message}`, true)
                log(`Heartbeat ping failed: ${err.message}`, 'err')
              }
            }}
            className="rounded-md border border-ctp-sapphire bg-ctp-sapphire px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-sapphire cursor-pointer"
          >
            {T('ctrl_ping_heartbeat')}
          </button>
          <button
            type="button"
            onClick={() => sendCommand('tts')}
            className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {ttsEnabled ? T('ctrl_tts_on_btn') : T('ctrl_tts_off_btn')}
          </button>
        </div>
      </details>
    </div>
  )
}

function OverlayControlOverviewRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="overview"
      title={t(lang, 'ctrl_overview_title')}
      subtitle={t(lang, 'ctrl_overview_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <OverviewContent />
    </ControlLayout>
  )
}
