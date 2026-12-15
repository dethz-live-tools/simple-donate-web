import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t } from '../../../i18n'
import type { I18nKey } from '../../../i18n'
import { formatHumanDuration, formatTimerHms } from '../../../lib/format'
import { readJson } from '../../../lib/json'
import type { SubathonState } from '../../../server/db/queries'
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/subathon')({
  loader: () => getControlPageData({ data: { includeSubathon: true } }),
  component: SubathonControlRoute,
})

const GRACE_SECS = 180

function SubathonControlContent({
  initialState,
  webhookKey,
}: {
  initialState?: SubathonState
  webhookKey: string
}) {
  const { lang } = useAppContext()
  const { sendCommand, showStatus, log, updateState, lastControlEvent } =
    useControlBus()
  const T = (k: I18nKey) => t(lang, k)

  const [subState, setSubState] = useState<SubathonState>(
    initialState ?? {
      title: 'SUBATHON',
      endMsg: 'TIME UP',
      initialSeconds: 600,
      remainingSeconds: 600,
      targetEpoch: 0,
      isRunning: false,
      isGracePeriod: false,
      graceRemainingSeconds: GRACE_SECS,
      isEnded: false,
      rateCoins: 10,
      rateSeconds: 60,
      secPerThb: 6,
      maxHours: 24,
      totalAddedSecs: 0,
      totalDonations: 0,
      tiktokUsername: '',
      tiktokAutoSync: true,
      tiktokIsLive: false,
      updatedAt: Date.now(),
    },
  )

  const [initMinsInput, setInitMinsInput] = useState(
    Math.max(1, Math.round((subState.initialSeconds || 600) / 60)),
  )
  const [endMsgInput, setEndMsgInput] = useState(subState.endMsg || 'TIME UP')
  const [rateCoinsInput, setRateCoinsInput] = useState(subState.rateCoins || 10)
  const [rateSecondsInput, setRateSecondsInput] = useState(
    subState.rateSeconds || 60,
  )
  const [maxHoursInput, setMaxHoursInput] = useState(subState.maxHours || 24)
  const [tiktokUserInput, setTiktokUserInput] = useState(
    subState.tiktokUsername || '',
  )
  const [tiktokAutoSyncInput, setTiktokAutoSyncInput] = useState(
    subState.tiktokAutoSync ?? true,
  )

  const [transparent, setTransparent] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')

  const [testDonor, setTestDonor] = useState('SUBMATRON TESTER')
  const [testAmount, setTestAmount] = useState(10)
  const [testMessage, setTestMessage] = useState(T('test_message_subathon'))
  const [testTts, setTestTts] = useState(true)
  const [sendingTest, setSendingTest] = useState(false)

  const [ttTestUser, setTtTestUser] = useState('tiktok_supporter')
  const [ttTestGift, setTtTestGift] = useState('Galaxy')
  const [ttTestCoins, setTtTestCoins] = useState(20)
  const [sendingTt, setSendingTt] = useState(false)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const applySubDbState = useCallback((st: SubathonState) => {
    setSubState(st)
    if (typeof st.tiktokAutoSync === 'boolean')
      setTiktokAutoSyncInput(st.tiktokAutoSync)
  }, [])

  useEffect(() => {
    if (lastControlEvent?.subathonState) {
      applySubDbState(lastControlEvent.subathonState)
    }
  }, [applySubDbState, lastControlEvent])

  useEffect(() => {
    const tickTimer = setInterval(() => {
      setSubState((prev: SubathonState) => {
        if (prev.targetEpoch > 0) {
          const diff = Math.round((prev.targetEpoch - Date.now()) / 1000)
          if (diff > 0) {
            return {
              ...prev,
              remainingSeconds: diff,
              isRunning: true,
              isGracePeriod: false,
              graceRemainingSeconds: GRACE_SECS,
              isEnded: false,
            }
          }
          const graceRem = Math.max(0, GRACE_SECS + diff)
          return {
            ...prev,
            remainingSeconds: 0,
            isRunning: false,
            isGracePeriod: graceRem > 0,
            graceRemainingSeconds: graceRem,
            isEnded: graceRem <= 0,
          }
        }
        if (prev.isRunning) {
          const nextRem = Math.max(0, prev.remainingSeconds - 1)
          if (nextRem <= 0) {
            return {
              ...prev,
              remainingSeconds: 0,
              isRunning: false,
              isGracePeriod: true,
              graceRemainingSeconds: GRACE_SECS,
              targetEpoch: Date.now(),
            }
          }
          return { ...prev, remainingSeconds: nextRem }
        }
        if (prev.isGracePeriod) {
          const nextGrace = Math.max(0, (prev.graceRemainingSeconds ?? 0) - 1)
          return {
            ...prev,
            graceRemainingSeconds: nextGrace,
            isGracePeriod: nextGrace > 0,
            isEnded: nextGrace <= 0,
          }
        }
        return prev
      })
    }, 1000)

    const syncTimer = setInterval(async () => {
      try {
        const r = await fetch('/api/events/subathon')
        const d = await readJson(r)
        if (d.ok && d.state) applySubDbState(d.state)
      } catch {}
    }, 5000)

    return () => {
      clearInterval(tickTimer)
      clearInterval(syncTimer)
    }
  }, [applySubDbState])

  const sendSubCommand = async (extra: Record<string, any> = {}) => {
    showStatus('SAVING SUBATHON TO DB...')
    log(`Subathon command: ${extra.cmd || 'set'}`, 'warn')
    try {
      const res = await fetch('/api/events/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subathon',
          mode: 'subathon',
          ...extra,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || 'COMMAND_FAILED')
      if (d.subathonState) applySubDbState(d.subathonState)
      showStatus('OK // SUBATHON SAVED TO DATABASE')
      log(`Subathon DB state updated (${extra.cmd || 'set'})`, 'success')
      if (d.status) updateState(d.status)
    } catch (err: any) {
      showStatus(`ERROR // ${err.message}`, true)
      log(`Subathon command error: ${err.message}`, 'err')
    }
  }

  const updateTikTokLiveSync = async (opts: Record<string, any> = {}) => {
    const cleanUser = tiktokUserInput.replace(/^@+/, '').trim()
    showStatus('SYNCING TIKTOK LIVE STATUS...')
    try {
      const res = await fetch('/api/tiktok/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: webhookKey,
          username: cleanUser,
          autoSync: tiktokAutoSyncInput,
          ...opts,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || 'SYNC_FAILED')
      if (d.subathonState) applySubDbState(d.subathonState)
      showStatus(
        `OK // TIKTOK STATUS: ${d.tiktokIsLive ? 'LIVE (SUBMATRON STARTED)' : 'OFFLINE (SUBMATRON ON HOLD)'}`,
      )
    } catch (err: any) {
      showStatus(`ERROR // ${err.message}`, true)
    }
  }

  const dispatchSubTestDonate = async (customAmt?: number) => {
    const amt = Number(customAmt ?? testAmount)
    setSendingTest(true)
    try {
      const res = await fetch('/api/donate/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donor: testDonor,
          amount: amt,
          message: testMessage,
          ttsEnabled: testTts,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || 'FAILED')
      if (d.subathonState) applySubDbState(d.subathonState)
      const steps = Math.floor(amt / Math.max(0.01, subState.rateCoins))
      if (d.subathonState?.isEnded) {
        showStatus(
          'Ignored by Submatron: subathon ended (3m grace expired, reset or start timer)',
          true,
        )
      } else if (steps <= 0) {
        showStatus(
          `IGNORED BY SUBMATRON // ${amt} COINS IS BELOW MIN RATE (${subState.rateCoins} COINS)`,
          true,
        )
      } else {
        const addedSecs = Math.round(steps * subState.rateSeconds)
        showStatus(
          `OK // TEST DONATE +${amt} COINS (+${addedSecs}S) ADDED TO SUBMATRON`,
        )
      }
    } catch (err: any) {
      showStatus(`ERROR // ${err.message}`, true)
    } finally {
      setSendingTest(false)
    }
  }

  const dispatchTikTokGiftTest = async (customCoins?: number) => {
    const coins = Number(customCoins ?? ttTestCoins)
    setSendingTt(true)
    try {
      const res = await fetch('/api/tiktok/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: webhookKey,
          username: ttTestUser,
          giftName: ttTestGift,
          coins,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || 'WEBHOOK_FAILED')
      if (d.subathonState) applySubDbState(d.subathonState)
      if (!d.added) {
        showStatus(
          d.reason === 'SUBATHON_ENDED'
            ? 'TikTok gift ignored: subathon ended'
            : `TikTok gift ignored: ${coins} coins is below min step (${subState.rateCoins} coins)`,
          true,
        )
      } else {
        showStatus(
          `OK // TIKTOK GIFT [${ttTestGift}] +${coins} COINS (+${d.addedSeconds}S) ADDED`,
        )
      }
    } catch (err: any) {
      showStatus(`ERROR // ${err.message}`, true)
    } finally {
      setSendingTt(false)
    }
  }

  const copyVal = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800)
    } catch {}
  }

  const subPath = transparent
    ? '/overlay/subathon?transparent=1'
    : '/overlay/subathon'
  const subFullUrl = origin ? `${origin}${subPath}` : subPath
  const baseWebhook = `/api/tiktok/webhook?key=${encodeURIComponent(webhookKey)}`
  const tikfinityUrl = `${origin}${baseWebhook}&user={username}&coins={coins}&gift={giftName}&repeat={repeatCount}`
  const jsonWebhookUrl = `${origin}${baseWebhook}`
  const liveStartUrl = `${origin}/api/tiktok/live?key=${encodeURIComponent(webhookKey)}&status=live`
  const liveHoldUrl = `${origin}/api/tiktok/live?key=${encodeURIComponent(webhookKey)}&status=offline`

  const safeCoins = Math.max(0.01, Number(rateCoinsInput) || 10)
  const safeSecs = Math.max(1, Math.round(Number(rateSecondsInput) || 60))
  const safeMaxHrs = Math.max(1, Number(maxHoursInput) || 24)

  const clockDisplay =
    subState.remainingSeconds <= 0 &&
    subState.isGracePeriod &&
    (subState.graceRemainingSeconds ?? 0) > 0
      ? formatTimerHms(subState.graceRemainingSeconds ?? 0)
      : formatTimerHms(subState.remainingSeconds)

  const stateLabel =
    subState.remainingSeconds <= 0
      ? subState.isGracePeriod && (subState.graceRemainingSeconds ?? 0) > 0
        ? 'GRACE (3M)'
        : 'ENDED'
      : subState.isRunning
        ? 'RUNNING'
        : subState.tiktokAutoSync && !subState.tiktokIsLive
          ? 'HOLD (OFFLINE)'
          : 'HOLD / PAUSED'

  const stateOk =
    subState.remainingSeconds <= 0
      ? Boolean(
          subState.isGracePeriod && (subState.graceRemainingSeconds ?? 0) > 0,
        )
      : subState.isRunning

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-primary/40 bg-ctp-crust p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_ov_sub_title')}
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              readOnly
              value={subFullUrl}
              className="min-w-[200px] flex-1 rounded-md border border-ctp-surface2 bg-neutral px-3 py-2 font-mono text-xs text-text"
            />
            <button
              type="button"
              onClick={() => copyVal('sub', subFullUrl)}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {copiedKey === 'sub' ? T('home_copied') : T('ctrl_copy_url')}
            </button>
            <a
              href={subPath}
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
                sendCommand('subathon', {
                  cmd: 'bg',
                  mode: 'subathon',
                  transparent: next,
                })
              }}
            />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
          <p className="text-xs text-ctp-subtext0">{T('ctrl_ov_sub_desc')}</p>
        </div>
      </details>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_clock')}
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-primary">
            {clockDisplay}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_state')}
          </div>
          <div
            className={`text-2xl font-bold ${stateOk ? 'text-success' : 'text-danger'}`}
          >
            {stateLabel}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_rate')}
          </div>
          <div className="text-xl font-bold tabular-nums text-warning">
            {subState.rateCoins} COINS &rarr; +{subState.rateSeconds}S
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_added')}
          </div>
          <div className="text-2xl font-bold tabular-nums text-success">
            +{formatHumanDuration(subState.totalAddedSecs)}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_volume')}
          </div>
          <div className="text-2xl font-bold tabular-nums text-text">
            {Number(subState.totalDonations || 0).toLocaleString()} COINS
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('ctrl_sub_tiktok_status')}
          </div>
          <div
            className={`text-2xl font-bold ${subState.tiktokIsLive ? 'text-success' : 'text-danger'}`}
          >
            {subState.tiktokIsLive ? 'LIVE (ONLINE)' : 'OFFLINE (HOLD)'}
          </div>
        </div>
      </div>

      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_sub_conversion')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_sub_conversion_sub')}
        </p>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="min-w-[130px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('ctrl_sub_every_coins')}
            </label>
            <input
              type="number"
              value={rateCoinsInput}
              min={0.01}
              max={100000}
              step="any"
              onChange={(e) => setRateCoinsInput(Number(e.target.value))}
              className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
            />
          </div>
          <div className="pb-2 font-mono text-lg text-warning">&rarr;</div>
          <div className="min-w-[130px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('ctrl_sub_adds_secs')}
            </label>
            <input
              type="number"
              value={rateSecondsInput}
              min={1}
              max={86400}
              onChange={(e) => setRateSecondsInput(Number(e.target.value))}
              className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
            />
          </div>
          <div className="min-w-[130px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('ctrl_sub_max_cap')}
            </label>
            <input
              type="number"
              value={maxHoursInput}
              min={1}
              max={720}
              onChange={(e) => setMaxHoursInput(Number(e.target.value))}
              className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              sendSubCommand({
                cmd: 'rate',
                rateCoins: safeCoins,
                rateSeconds: safeSecs,
                maxHours: safeMaxHrs,
              })
            }
            className="rounded-md border border-success bg-success px-4 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
          >
            {T('ctrl_sub_update_rate_btn')}
          </button>
        </div>
        <div className="rounded-sm border border-ctp-surface1 bg-ctp-crust px-3 py-2 font-mono text-xs text-ctp-teal">
          STEP MULTIPLE: EVERY FULL {safeCoins} COINS (REMAINDER % {safeCoins}{' '}
          IGNORED) | {safeCoins} COINS = +{formatHumanDuration(safeSecs)} •{' '}
          {safeCoins * 2} COINS = +{formatHumanDuration(safeSecs * 2)} •{' '}
          {safeCoins * 5} COINS = +{formatHumanDuration(safeSecs * 5)}
        </div>
      </details>

      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_sub_timer_controls')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_sub_timer_sub')}
        </p>
        <div className="mb-5 flex flex-wrap gap-2">
          {[
            ['10m', 10],
            ['30m', 30],
            ['1h', 60],
            ['2h', 120],
          ].map(([label, mins]) => (
            <button
              key={String(label)}
              type="button"
              onClick={() => {
                setInitMinsInput(Number(mins))
                sendSubCommand({
                  cmd: 'set',
                  minutes: Number(mins),
                  title: subState.title || 'SUBATHON',
                  rateCoins: safeCoins,
                  rateSeconds: safeSecs,
                  maxHours: safeMaxHrs,
                  endMsg: endMsgInput.trim() || 'TIME UP',
                })
              }}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => sendSubCommand({ cmd: 'pause' })}
            className="rounded-md border border-warning bg-warning px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-warning cursor-pointer"
          >
            {T('ctrl_pause')}
          </button>
          <button
            type="button"
            onClick={() => sendSubCommand({ cmd: 'start' })}
            className="rounded-md border border-success bg-success px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
          >
            {T('ctrl_resume')}
          </button>
          <button
            type="button"
            onClick={() => sendSubCommand({ cmd: 'reset' })}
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
                sendSubCommand({ cmd: 'adjust', delta: Number(delta) })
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
            sendSubCommand({
              cmd: 'set',
              minutes: Math.max(1, Number(initMinsInput) || 10),
              title: subState.title || 'SUBATHON',
              rateCoins: safeCoins,
              rateSeconds: safeSecs,
              maxHours: safeMaxHrs,
              endMsg: endMsgInput.trim() || 'TIME UP',
            })
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_sub_init_mins')}
              </label>
              <input
                type="number"
                value={initMinsInput}
                min={1}
                max={14400}
                onChange={(e) => setInitMinsInput(Number(e.target.value))}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_cd_end_label')}
              </label>
              <input
                type="text"
                value={endMsgInput}
                onChange={(e) => setEndMsgInput(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-md border border-primary bg-primary px-5 py-2.5 text-sm font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {T('ctrl_sub_save_restart_btn')}
          </button>
        </form>
      </details>

      <details
        open
        className="rounded-md border border-ctp-sapphire/60 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-ctp-sapphire select-none">
          {T('ctrl_sub_tiktok_section')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_sub_tiktok_sub')}
        </p>

        <div className="mb-4 space-y-3 border-b border-ctp-surface1 pb-4">
          <div className="text-xs font-semibold text-warning">
            TIKTOK LIVE AUTO START / HOLD SYNC
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                TIKTOK @USERNAME (AUTO CHECK EVERY 15S)
              </label>
              <input
                type="text"
                value={tiktokUserInput}
                onChange={(e) => setTiktokUserInput(e.target.value)}
                placeholder="your_tiktok_username"
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <button
              type="button"
              onClick={() => updateTikTokLiveSync({ check: true })}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              SAVE &amp; CHECK TIKTOK LIVE
            </button>
            <button
              type="button"
              onClick={() => updateTikTokLiveSync({ live: true })}
              className="rounded-md border border-success bg-success px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
            >
              SET LIVE (START)
            </button>
            <button
              type="button"
              onClick={() => updateTikTokLiveSync({ live: false })}
              className="rounded-md border border-warning bg-warning px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-warning cursor-pointer"
            >
              SET OFFLINE (HOLD)
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
            <input
              type="checkbox"
              checked={tiktokAutoSyncInput}
              onChange={(e) => {
                setTiktokAutoSyncInput(e.target.checked)
                updateTikTokLiveSync({ autoSync: e.target.checked })
              }}
            />
            <span>
              AUTO START WHEN TIKTOK IS LIVE &amp; HOLD (PAUSE) WHEN TIKTOK IS
              OFFLINE
            </span>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                STREAM START WEBHOOK
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={liveStartUrl}
                  className="flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
                />
                <button
                  type="button"
                  onClick={() => copyVal('tt_start', liveStartUrl)}
                  className="rounded-md border border-primary bg-primary px-3 py-2 text-xs font-semibold text-ctp-crust cursor-pointer"
                >
                  {copiedKey === 'tt_start' ? T('home_copied') : 'COPY'}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                STREAM END / OFFLINE WEBHOOK
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={liveHoldUrl}
                  className="flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
                />
                <button
                  type="button"
                  onClick={() => copyVal('tt_hold', liveHoldUrl)}
                  className="rounded-md border border-primary bg-primary px-3 py-2 text-xs font-semibold text-ctp-crust cursor-pointer"
                >
                  {copiedKey === 'tt_hold' ? T('home_copied') : 'COPY'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              1. TIKFINITY WEBHOOK URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={tikfinityUrl}
                className="flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
              />
              <button
                type="button"
                onClick={() => copyVal('tt_tik', tikfinityUrl)}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust cursor-pointer"
              >
                {copiedKey === 'tt_tik' ? T('home_copied') : 'COPY URL'}
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              2. CUSTOM JSON WEBHOOK ENDPOINT
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={jsonWebhookUrl}
                className="flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
              />
              <button
                type="button"
                onClick={() => copyVal('tt_json', jsonWebhookUrl)}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust cursor-pointer"
              >
                {copiedKey === 'tt_json' ? T('home_copied') : 'COPY URL'}
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-ctp-surface1 pt-4 space-y-3">
          <div className="text-xs font-semibold text-warning">
            Test TikTok gift checker (adds time to Submatron only, no TTS alert)
          </div>
          <div className="flex flex-wrap gap-2">
            {[5, 20, 50, 100].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setTtTestCoins(c)
                  dispatchTikTokGiftTest(c)
                }}
                className="rounded-sm border border-ctp-sapphire bg-ctp-surface0 px-3 py-1.5 font-mono text-xs font-semibold text-ctp-sapphire hover:bg-ctp-sapphire hover:text-ctp-crust cursor-pointer"
              >
                GIFT +{c} COINS
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              dispatchTikTokGiftTest()
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  TIKTOK USERNAME
                </label>
                <input
                  type="text"
                  value={ttTestUser}
                  onChange={(e) => setTtTestUser(e.target.value)}
                  required
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  GIFT NAME
                </label>
                <input
                  type="text"
                  value={ttTestGift}
                  onChange={(e) => setTtTestGift(e.target.value)}
                  required
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  GIFT COINS (DIAMONDS)
                </label>
                <input
                  type="number"
                  value={ttTestCoins}
                  min={1}
                  max={1000000}
                  onChange={(e) => setTtTestCoins(Number(e.target.value))}
                  required
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={sendingTt}
              className="rounded-md border border-ctp-sapphire bg-ctp-sapphire px-5 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-sapphire cursor-pointer"
            >
              {sendingTt ? 'CHECKING GIFT...' : 'SEND TIKTOK GIFT TO SUBMATRON'}
            </button>
          </form>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_sub_test_section')}
        </summary>
        <p className="mt-1 mb-4 text-xs text-ctp-subtext0">
          {T('ctrl_sub_test_sub')}
        </p>
        <div className="mb-4 flex flex-wrap gap-2">
          {[10, 50, 100, 500].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setTestAmount(c)
                dispatchSubTestDonate(c)
              }}
              className="rounded-sm border border-success bg-ctp-surface0 px-3 py-1.5 font-mono text-xs font-semibold text-success hover:bg-success hover:text-ctp-crust cursor-pointer"
            >
              TEST +{c} COINS
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            dispatchSubTestDonate()
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                DONOR NAME
              </label>
              <input
                type="text"
                value={testDonor}
                onChange={(e) => setTestDonor(e.target.value)}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                COINS / AMOUNT (THB)
              </label>
              <input
                type="number"
                value={testAmount}
                min={1}
                max={1000000}
                onChange={(e) => setTestAmount(Number(e.target.value))}
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                TEST MESSAGE
              </label>
              <input
                type="text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
              <input
                type="checkbox"
                checked={testTts}
                onChange={(e) => setTestTts(e.target.checked)}
              />
              <span>ALSO PLAY ALERT TTS ON DONATION ALERT OVERLAY</span>
            </label>
            <button
              type="submit"
              disabled={sendingTest}
              className="rounded-md border border-success bg-success px-5 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
            >
              {sendingTest ? 'DISPATCHING...' : 'SEND TEST DONATE (+TIME)'}
            </button>
          </div>
        </form>
      </details>
    </div>
  )
}

function SubathonControlRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="subathon"
      title={t(lang, 'ctrl_subathon_title')}
      subtitle={t(lang, 'ctrl_subathon_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay/subathon"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <SubathonControlContent
        initialState={data.subathonState}
        webhookKey={data.tiktokWebhookKey ?? ''}
      />
    </ControlLayout>
  )
}
