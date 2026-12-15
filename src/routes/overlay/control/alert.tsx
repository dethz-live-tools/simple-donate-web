import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t } from '../../../i18n'
import type { I18nKey } from '../../../i18n'
import { readJson } from '../../../lib/json'
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/alert')({
  loader: () => getControlPageData({ data: {} }),
  component: AlertControlRoute,
})

function AlertControlContent() {
  const { lang } = useAppContext()
  const { overlayStatus, sendCommand, showStatus, log } = useControlBus()
  const T = (k: I18nKey) => t(lang, k)

  const [transparent, setTransparent] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')
  const [donor, setDonor] = useState('TEST DONOR')
  const [amount, setAmount] = useState('99')
  const [message, setMessage] = useState(T('test_message'))
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const path = transparent ? '/overlay?transparent=1' : '/overlay'
  const fullUrl = origin ? `${origin}${path}` : path
  const ttsEnabled =
    typeof overlayStatus.ttsEnabled === 'boolean'
      ? overlayStatus.ttsEnabled
      : true

  const handleTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    showStatus(T('dash_sending'))
    try {
      const res = await fetch('/api/donate/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ donor, amount: Number(amount) || 99, message }),
      })
      const data = await readJson(res)
      if (!res.ok || !data.ok)
        throw new Error(data.error || 'TEST_ALERT_FAILED')
      showStatus(T('dash_test_sent'))
      log(`Test donation dispatched: ${donor} (${amount} THB)`, 'success')
    } catch (err: any) {
      showStatus(`Error: ${err.message}`, true)
      log(`Test donation failed: ${err.message}`, 'err')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-primary/40 bg-ctp-crust p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_ov_alert_title')}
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
                sendCommand('alert', { transparent: next })
              }}
            />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
          <p className="text-xs text-ctp-subtext0">
            {T('ctrl_obs_audio_hint')}
          </p>
        </div>
      </details>

      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_alert_quick_actions')}
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => sendCommand('clear')}
              className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_clear_queue')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('reload')}
              className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_force_reload')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('tts')}
              className="rounded-md border border-primary bg-primary px-4 py-3 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {ttsEnabled ? T('ctrl_tts_on_btn') : T('ctrl_tts_off_btn')}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ctp-surface1 pt-3">
            <span className="text-xs text-ctp-subtext0">
              {T('ctrl_alert_config_hint')}
            </span>
            <Link
              to="/dashboard/config"
              className="rounded-sm border border-primary/60 bg-ctp-crust px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary hover:text-ctp-crust"
            >
              {T('ctrl_open_system_config')} &rarr;
            </Link>
          </div>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_test_alert_section')}
        </summary>
        <form onSubmit={handleTestSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_test_donor_label')}
              </label>
              <input
                type="text"
                value={donor}
                onChange={(e) => setDonor(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_test_amount_label')}
              </label>
              <input
                type="number"
                value={amount}
                min={10}
                max={1000000}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('ctrl_test_msg_label')}
            </label>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-md border border-primary bg-primary px-6 py-3 text-sm font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {sending ? T('dash_sending') : T('ctrl_dispatch_test_btn')}
          </button>
        </form>
      </details>
    </div>
  )
}

function AlertControlRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="alert"
      title={t(lang, 'ctrl_alert_title')}
      subtitle={t(lang, 'ctrl_alert_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <AlertControlContent />
    </ControlLayout>
  )
}
