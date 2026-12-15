import { Link } from '@tanstack/react-router'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { t } from '../i18n'
import type { Locale } from '../i18n'
import { formatTimeInTz } from '../lib/format'
import { readJson } from '../lib/json'
import type { DiscordPermission } from '../server/db/queries'
import type { OverlayStatus } from '../server/handlers/events'
import { AdminNav } from './AdminNav'
import { useAppContext } from './AppProvider'

export type ControlTab =
  'overview' | 'alert' | 'leaderboard' | 'countdown' | 'subathon' | 'music'

type LogEntry = {
  id: number
  time: string
  msg: string
  type: 'info' | 'success' | 'warn' | 'err'
}

type ControlBusContextValue = {
  overlayStatus: OverlayStatus
  sendCommand: (action: string, extra?: Record<string, any>) => Promise<any>
  log: (msg: string, type?: LogEntry['type']) => void
  showStatus: (text: string, isError?: boolean) => void
  updateState: (data: Partial<OverlayStatus> | boolean) => void
  lastControlEvent: any | null
}

const ControlBusContext = createContext<ControlBusContextValue | null>(null)

export function useControlBus() {
  const ctx = useContext(ControlBusContext)
  if (!ctx) throw new Error('useControlBus must be used inside ControlLayout')
  return ctx
}

export function ControlLayout({
  activeTab,
  title,
  subtitle,
  overlayStatus: initialStatus,
  openOverlayHref = '/overlay',
  lang: langProp,
  permissions,
  sessionTimeoutMs,
  children,
}: {
  activeTab: ControlTab
  title: string
  subtitle: string
  overlayStatus: OverlayStatus
  openOverlayHref?: string
  lang?: Locale
  permissions?: DiscordPermission[]
  sessionTimeoutMs?: number
  children: ReactNode
}) {
  const { lang: ctxLang, applyTheme, timezone } = useAppContext()
  const lang = langProp ?? ctxLang
  const [status, setStatus] = useState<OverlayStatus>(initialStatus)
  const [lastHeartbeatTime, setLastHeartbeatTime] = useState<number>(
    initialStatus.online ? Date.now() : 0,
  )
  const [heartbeatAge, setHeartbeatAge] = useState<string>(
    initialStatus.online ? '0s' : '-',
  )
  const [actionStatus, setActionStatus] = useState<{
    text: string
    isError: boolean
  } | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [lastControlEvent, setLastControlEvent] = useState<any | null>(null)
  const logSeqRef = useRef(0)
  const logBoxRef = useRef<HTMLDivElement | null>(null)

  const log = useCallback(
    (msg: string, type: LogEntry['type'] = 'info') => {
      const time = formatTimeInTz(Date.now(), timezone || 'Asia/Bangkok')
      const id = ++logSeqRef.current
      setLogs((prev) => [...prev.slice(-199), { id, time, msg, type }])
    },
    [timezone],
  )

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight
    }
  }, [logs])

  const showStatus = useCallback((text: string, isError = false) => {
    setActionStatus({ text, isError })
  }, [])

  const updateState = useCallback(
    (data: Partial<OverlayStatus> | boolean) => {
      const online = typeof data === 'boolean' ? data : Boolean(data.online)
      const count =
        typeof data === 'object' && typeof data.count === 'number'
          ? data.count
          : online
            ? 1
            : 0
      if (online) {
        setLastHeartbeatTime(Date.now())
      } else if (count === 0) {
        setLastHeartbeatTime(0)
      }
      if (typeof data === 'object' && (data.themeFlavor || data.themeAccent)) {
        applyTheme(data.themeFlavor, data.themeAccent)
      }
      setStatus((prev) => ({
        ...prev,
        ...(typeof data === 'object' ? data : {}),
        online,
        count,
      }))
    },
    [applyTheme],
  )

  useEffect(() => {
    const timer = setInterval(() => {
      if (!lastHeartbeatTime) {
        setHeartbeatAge('-')
      } else {
        setHeartbeatAge(
          `${Math.floor((Date.now() - lastHeartbeatTime) / 1000)}s`,
        )
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [lastHeartbeatTime])

  useEffect(() => {
    log('Connecting to SSE bus /api/events?client=controller...', 'info')
    const es = new EventSource('/api/events?client=controller')
    es.onopen = () => log('Connected to real-time event bus', 'success')
    es.onerror = () => log('EventSource disconnected, reconnecting...', 'warn')
    es.addEventListener('heartbeat', (e) => {
      try {
        const d = JSON.parse(e.data)
        updateState(d)
        log(`Heartbeat received (online=${d.online}, count=${d.count})`, 'info')
      } catch {}
    })
    es.addEventListener('overlay_status', (e) => {
      try {
        const d = JSON.parse(e.data)
        updateState(d)
        log(
          `Overlay status changed (online=${d.online}, count=${d.count})`,
          'warn',
        )
      } catch {}
    })
    es.addEventListener('donate', (e) => {
      try {
        const d = JSON.parse(e.data)
        log(`Donate event: ${d.donor} donated ${d.amount} THB`, 'success')
      } catch {}
    })
    es.addEventListener('control', (e) => {
      try {
        const d = JSON.parse(e.data)
        setLastControlEvent(d)
        if (d.cmd === 'gift' && d.gift) {
          log(
            `TikTok Gift: ${d.gift.donor} sent ${d.gift.giftName} (${d.gift.coins} coins -> +${d.gift.addedSecs}s)`,
            'success',
          )
        } else if (d.cmd === 'gift_ignored' && d.gift) {
          log(
            `TikTok Gift ignored (< min rate): ${d.gift.donor} sent ${d.gift.giftName} (${d.gift.coins} coins)`,
            'warn',
          )
        } else if (d.cmd === 'tiktok_live') {
          log(
            `TikTok LIVE status: ${d.tiktokIsLive ? 'LIVE (Submatron STARTED)' : 'OFFLINE (Submatron on HOLD)'}`,
            d.tiktokIsLive ? 'success' : 'warn',
          )
        } else {
          log(
            `Control event broadcast: ${d.action}${d.cmd ? ` (${d.cmd})` : ''}`,
            'warn',
          )
        }
      } catch {}
    })

    const pollTimer = setInterval(async () => {
      try {
        const r = await fetch('/api/events/status')
        const d = await readJson<Record<string, any> | null>(r, null)
        if (d) updateState(d)
      } catch {}
    }, 3000)

    return () => {
      es.close()
      clearInterval(pollTimer)
    }
  }, [log, updateState])

  const sendCommand = useCallback(
    async (action: string, extra: Record<string, any> = {}) => {
      showStatus(t(lang, 'dash_sending'))
      log(
        `Sending command: ${action}${extra.cmd ? ` (${extra.cmd})` : ''}`,
        'warn',
      )
      try {
        const res = await fetch('/api/events/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, ...extra }),
        })
        const data = await readJson(res)
        if (!res.ok || !data.ok) throw new Error(data.error || 'COMMAND_FAILED')
        showStatus(`${t(lang, 'dash_saved')} (${action})`)
        log(`Command executed successfully: ${action}`, 'success')
        if (data.status) updateState(data.status)
        return data
      } catch (err: any) {
        showStatus(`Error: ${err.message}`, true)
        log(`Command error (${action}): ${err.message}`, 'err')
        return null
      }
    },
    [lang, log, showStatus, updateState],
  )

  const tabs: Array<{ id: ControlTab; label: string; to: string }> = [
    {
      id: 'overview',
      label: t(lang, 'ctrl_tab_overview'),
      to: '/overlay/control',
    },
    {
      id: 'alert',
      label: t(lang, 'ctrl_tab_alert'),
      to: '/overlay/control/alert',
    },
    {
      id: 'leaderboard',
      label: t(lang, 'ctrl_tab_leaderboard'),
      to: '/overlay/control/leaderboard',
    },
    {
      id: 'countdown',
      label: t(lang, 'ctrl_tab_countdown'),
      to: '/overlay/control/countdown',
    },
    {
      id: 'subathon',
      label: t(lang, 'ctrl_tab_subathon'),
      to: '/overlay/control/subathon',
    },
    {
      id: 'music',
      label: t(lang, 'ctrl_tab_music'),
      to: '/overlay/control/music',
    },
  ]

  const overlayOnline = Boolean(status.online)
  const clientCount =
    typeof status.count === 'number' ? status.count : overlayOnline ? 1 : 0
  const ttsEnabled =
    typeof status.ttsEnabled === 'boolean' ? status.ttsEnabled : true
  const filterEnabled =
    typeof status.filterEnabled === 'boolean' ? status.filterEnabled : true

  return (
    <ControlBusContext.Provider
      value={{
        overlayStatus: status,
        sendCommand,
        log,
        showStatus,
        updateState,
        lastControlEvent,
      }}
    >
      <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
        <AdminNav
          active="controls"
          lang={lang}
          overlayStatus={status}
          openOverlayHref={openOverlayHref}
          permissions={permissions}
          sessionTimeoutMs={sessionTimeoutMs}
        />

        <div className="mb-6 flex flex-wrap gap-2 border-b border-ctp-surface1 pb-4">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab
            return (
              <Link
                key={tab.id}
                to={tab.to}
                className={`rounded-sm border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-primary bg-primary text-ctp-crust'
                    : 'border-ctp-surface2 bg-ctp-crust text-text hover:border-primary/60 hover:bg-ctp-surface0 hover:text-primary'
                }`}
              >
                {tab.label}
              </Link>
            )
          })}
        </div>

        <h1 className="text-[2rem] font-bold leading-tight text-primary">
          {title}
        </h1>
        <p className="mt-1 mb-6 border-b border-ctp-surface1 pb-4 text-sm text-ctp-subtext0">
          {subtitle}
        </p>

        {actionStatus && (
          <div
            className={`mb-6 rounded-md border bg-ctp-crust px-4 py-3 font-mono text-sm ${
              actionStatus.isError
                ? 'border-danger text-danger'
                : 'border-success text-success'
            }`}
          >
            {actionStatus.text}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ctp-subtext0">
              {t(lang, 'ctrl_conn_state')}
            </div>
            <div
              className={`text-2xl font-bold ${overlayOnline ? 'text-success' : 'text-danger'}`}
            >
              {overlayOnline
                ? t(lang, 'status_online')
                : t(lang, 'status_offline')}
            </div>
          </div>
          <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ctp-subtext0">
              {t(lang, 'ctrl_active_clients')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-text">
              {clientCount}
            </div>
          </div>
          <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ctp-subtext0">
              {t(lang, 'ctrl_heartbeat_age')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-text">
              {heartbeatAge}
            </div>
          </div>
          <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ctp-subtext0">
              {t(lang, 'ctrl_tts_voice')}
            </div>
            <div
              className={`text-2xl font-bold ${ttsEnabled ? 'text-success' : 'text-danger'}`}
            >
              {ttsEnabled ? t(lang, 'status_on') : t(lang, 'status_off')}
            </div>
          </div>
          <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ctp-subtext0">
              {t(lang, 'ctrl_word_filter')}
            </div>
            <div
              className={`text-2xl font-bold ${filterEnabled ? 'text-success' : 'text-danger'}`}
            >
              {filterEnabled ? t(lang, 'status_on') : t(lang, 'status_off')}
            </div>
          </div>
        </div>

        {children}

        <details className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-base font-semibold text-primary select-none">
            <span>{t(lang, 'ctrl_bus_log')}</span>
            <span className="rounded-sm border border-ctp-surface2 bg-ctp-crust px-2 py-0.5 font-mono text-xs text-ctp-subtext0">
              {logs.length}
            </span>
          </summary>
          <div className="mt-3 mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setLogs([])}
              className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2.5 py-1 font-mono text-xs text-text hover:bg-ctp-surface1 cursor-pointer"
            >
              {t(lang, 'ctrl_clear_log')}
            </button>
          </div>
          <div
            ref={logBoxRef}
            className="max-h-60 overflow-y-auto rounded-md border border-ctp-surface2 bg-ctp-crust p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
          >
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={`mb-1 ${
                  entry.type === 'success'
                    ? 'text-success'
                    : entry.type === 'warn'
                      ? 'text-warning'
                      : entry.type === 'err'
                        ? 'text-danger'
                        : 'text-ctp-subtext0'
                }`}
              >
                [{entry.time}] {entry.msg}
              </div>
            ))}
          </div>
        </details>
      </div>
    </ControlBusContext.Provider>
  )
}
