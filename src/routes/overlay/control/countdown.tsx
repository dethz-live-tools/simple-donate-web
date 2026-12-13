import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t  } from '../../../i18n'
import type {I18nKey} from '../../../i18n';
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/countdown')({
  loader: () => getControlPageData({ data: {} }),
  component: CountdownControlRoute,
})

function CountdownControlContent() {
  const { lang } = useAppContext()
  const { sendCommand } = useControlBus()
  const T = (k: I18nKey) => t(lang, k)

  const [title, setTitle] = useState('STARTING SOON')
  const [endMsg, setEndMsg] = useState('TIME UP')
  const [minutes, setMinutes] = useState(10)
  const [seconds, setSeconds] = useState(0)
  const [transparent, setTransparent] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const safeTitle = title.trim() || 'STARTING SOON'
  const safeEnd = endMsg.trim() || 'TIME UP'
  const safeMins = Math.max(0, Number(minutes) || 0)
  const safeSecs = Math.max(0, Number(seconds) || 0)

  let path = `/overlay/countdown?minutes=${encodeURIComponent(String(safeMins))}&title=${encodeURIComponent(safeTitle)}`
  if (safeSecs > 0) path += `&seconds=${encodeURIComponent(String(safeSecs))}`
  if (safeEnd !== 'TIME UP') path += `&end=${encodeURIComponent(safeEnd)}`
  if (transparent) path += '&transparent=1'
  const fullUrl = origin ? `${origin}${path}` : path

  const startPreset = (mins: number) => {
    setMinutes(mins)
    setSeconds(0)
    sendCommand('countdown', {
      cmd: 'set',
      mode: 'countdown',
      minutes: mins,
      seconds: 0,
      title: safeTitle,
      endMsg: safeEnd,
      transparent,
    })
  }

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-primary/40 bg-ctp-crust p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_ov_cd_title')}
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
                sendCommand('countdown', {
                  cmd: 'bg',
                  mode: 'countdown',
                  transparent: next,
                })
              }}
            />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
          <p className="text-xs text-ctp-subtext0">{T('ctrl_ov_cd_desc')}</p>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_cd_controls')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_cd_controls_sub')}
        </p>

        <div className="mb-5 flex flex-wrap gap-2">
          {[5, 10, 30].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => startPreset(m)}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {m}m
            </button>
          ))}
          <button
            type="button"
            onClick={() => startPreset(60)}
            className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            1h
          </button>
          <button
            type="button"
            onClick={() =>
              sendCommand('countdown', { cmd: 'pause', mode: 'countdown' })
            }
            className="rounded-md border border-warning bg-warning px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-warning cursor-pointer"
          >
            {T('ctrl_pause')}
          </button>
          <button
            type="button"
            onClick={() =>
              sendCommand('countdown', { cmd: 'start', mode: 'countdown' })
            }
            className="rounded-md border border-success bg-success px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
          >
            {T('ctrl_resume')}
          </button>
          <button
            type="button"
            onClick={() =>
              sendCommand('countdown', { cmd: 'reset', mode: 'countdown' })
            }
            className="rounded-md border border-ctp-peach bg-ctp-peach px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-peach cursor-pointer"
          >
            {T('ctrl_reset')}
          </button>
          {[
            ['+1m', 60],
            ['+5m', 300],
            ['+10m', 600],
            ['-1m', -60],
          ].map(([label, delta]) => (
            <button
              key={String(label)}
              type="button"
              onClick={() =>
                sendCommand('countdown', {
                  cmd: 'adjust',
                  mode: 'countdown',
                  delta: Number(delta),
                })
              }
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {label}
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
            sendCommand('countdown', {
              cmd: 'set',
              mode: 'countdown',
              minutes: safeMins,
              seconds: safeSecs,
              title: safeTitle,
              endMsg: safeEnd,
              transparent,
            })
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_cd_header_label')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_cd_end_label')}
              </label>
              <input
                type="text"
                value={endMsg}
                onChange={(e) => setEndMsg(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_cd_mins_label')}
              </label>
              <input
                type="number"
                value={minutes}
                min={0}
                max={1440}
                onChange={(e) => setMinutes(Number(e.target.value))}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_cd_secs_label')}
              </label>
              <input
                type="number"
                value={seconds}
                min={0}
                max={59}
                onChange={(e) => setSeconds(Number(e.target.value))}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-md border border-primary bg-primary px-5 py-2.5 text-sm font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {T('ctrl_cd_apply_btn')}
          </button>
        </form>
      </details>
    </div>
  )
}

function CountdownControlRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="countdown"
      title={t(lang, 'ctrl_countdown_title')}
      subtitle={t(lang, 'ctrl_countdown_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay/countdown?minutes=10&title=STARTING+SOON"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <CountdownControlContent />
    </ControlLayout>
  )
}
