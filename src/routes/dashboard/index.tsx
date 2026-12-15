import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminNav } from '../../components/AdminNav'
import { useAppContext } from '../../components/AppProvider'
import { MonthlyIncomeChart } from '../../components/MonthlyIncomeChart'
import { t } from '../../i18n'
import { formatDateKey, formatDateTimeInTz } from '../../lib/format'
import { readJson } from '../../lib/json'
import type { DailyDonationSummary } from '../../server/db/queries'
import type { DonateEvent, OverlayStatus } from '../../server/handlers/events'
import { getDashboardPageData } from '../../server/loaders/pages'

export const Route = createFileRoute('/dashboard/')({
  validateSearch: (search: Record<string, unknown>) => ({
    page: Math.max(1, Math.floor(Number(search.page) || 1)),
    perPage: [10, 20, 50, 100].includes(Number(search.perPage))
      ? Number(search.perPage)
      : 20,
  }),
  loaderDeps: ({ search }) => ({ page: search.page, perPage: search.perPage }),
  loader: ({ deps }) => getDashboardPageData({ data: deps }),
  component: DashboardPage,
})

function DashboardPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate()
  const { lang, applyTheme } = useAppContext()
  const T = useCallback(
    (k: Parameters<typeof t>[1], vars?: Record<string, string | number>) =>
      t(lang, k, vars),
    [lang],
  )

  const [items, setItems] = useState<DonateEvent[]>(data.items)
  const [dailyCounts, setDailyCounts] = useState<DailyDonationSummary[]>(
    data.dailyCounts,
  )
  const [totalAmount, setTotalAmount] = useState(data.totalStats.totalAmount)
  const [totalCount, setTotalCount] = useState(data.totalStats.count)
  const [overlayStatus, setOverlayStatus] = useState<OverlayStatus>(
    data.overlayStatus,
  )
  const [testStatus, setTestStatus] = useState<{
    ok: boolean
    text: string
  } | null>(null)
  const [sendingTest, setSendingTest] = useState(false)
  const [togglingDonate, setTogglingDonate] = useState(false)
  const [exportFrom, setExportFrom] = useState(data.dailyCounts[0]?.date ?? '')
  const [exportTo, setExportTo] = useState(
    data.dailyCounts[data.dailyCounts.length - 1]?.date ?? '',
  )
  const [exporting, setExporting] = useState(false)

  const seenIdsRef = useRef<Set<string>>(new Set(data.items.map((i) => i.id)))
  const lastSeenRef = useRef<number>(data.items[0]?.createdAt || Date.now())

  useEffect(() => {
    setItems(data.items)
    setDailyCounts(data.dailyCounts)
    setTotalAmount(data.totalStats.totalAmount)
    setTotalCount(data.totalStats.count)
    setOverlayStatus(data.overlayStatus)
    seenIdsRef.current = new Set(data.items.map((i) => i.id))
    lastSeenRef.current = data.items[0]?.createdAt || Date.now()
    if (data.dailyCounts.length > 0) {
      setExportFrom(data.dailyCounts[0].date)
      setExportTo(data.dailyCounts[data.dailyCounts.length - 1].date)
    }
  }, [data])

  const addRow = useCallback(
    (h: DonateEvent) => {
      if (h.type === 'test' || seenIdsRef.current.has(h.id)) return
      seenIdsRef.current.add(h.id)
      if (h.createdAt > lastSeenRef.current) lastSeenRef.current = h.createdAt
      setTotalAmount((prev) => prev + Number(h.amount || 0))
      setTotalCount((prev) => prev + 1)

      const dateKey = formatDateKey(h.createdAt, data.timezone)
      setDailyCounts((prev) => {
        const idx = prev.findIndex((d) => d.date === dateKey)
        if (idx >= 0) {
          const copy = [...prev]
          copy[idx] = {
            ...copy[idx],
            count: copy[idx].count + 1,
            totalAmount: copy[idx].totalAmount + Number(h.amount || 0),
          }
          return copy
        }
        return [
          ...prev,
          { date: dateKey, count: 1, totalAmount: Number(h.amount || 0) },
        ].sort((a, b) => a.date.localeCompare(b.date))
      })

      if (data.page === 1) {
        setItems((prev) => [h, ...prev].slice(0, data.perPage))
      }
    },
    [data.page, data.perPage, data.timezone],
  )

  useEffect(() => {
    const updateStatus = (st: any) => {
      const online = typeof st === 'boolean' ? st : Boolean(st?.online)
      const count =
        typeof st === 'object' && typeof st?.count === 'number'
          ? st.count
          : online
            ? 1
            : 0
      if (typeof st === 'object' && (st.themeFlavor || st.themeAccent)) {
        applyTheme(st.themeFlavor, st.themeAccent)
      }
      setOverlayStatus((prev) => ({
        ...prev,
        ...(typeof st === 'object' ? st : {}),
        online,
        count,
      }))
    }

    const es = new EventSource('/api/events?client=dashboard')
    es.addEventListener('donate', (e) => {
      try {
        addRow(JSON.parse(e.data))
      } catch {}
    })
    es.addEventListener('overlay_status', (e) => {
      try {
        updateStatus(JSON.parse(e.data))
      } catch {}
    })
    es.addEventListener('heartbeat', (e) => {
      try {
        updateStatus(JSON.parse(e.data))
      } catch {}
    })

    const timer = setInterval(async () => {
      try {
        const r = await fetch(`/api/events/poll?since=${lastSeenRef.current}`)
        const d = await readJson(r)
        if (Array.isArray(d.items)) d.items.forEach(addRow)
        if (d.overlayStatus) updateStatus(d.overlayStatus)
        else if (typeof d.overlayOnline === 'boolean')
          updateStatus(d.overlayOnline)
      } catch {}
    }, 2500)

    return () => {
      es.close()
      clearInterval(timer)
    }
  }, [addRow, applyTheme])

  const donateEnabled = Boolean(overlayStatus.donateEnabled)
  const overlayOnline = Boolean(overlayStatus.online)
  const clientCount =
    typeof overlayStatus.count === 'number'
      ? overlayStatus.count
      : overlayOnline
        ? 1
        : 0

  const handleToggleDonate = async () => {
    setTogglingDonate(true)
    try {
      const res = await fetch('/api/manage/donate', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const d = await readJson(res)
      if (d.overlayStatus) setOverlayStatus(d.overlayStatus)
    } finally {
      setTogglingDonate(false)
    }
  }

  const handleTestDonate = async () => {
    setSendingTest(true)
    setTestStatus(null)
    try {
      const res = await fetch('/api/donate/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donor: 'TEST DONOR',
          amount: 99,
          message: T('test_message'),
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || 'TEST FAILED')
      setTestStatus({ ok: true, text: T('dash_test_sent') })
    } catch (err: any) {
      setTestStatus({ ok: false, text: `Error: ${err.message}` })
    } finally {
      setSendingTest(false)
    }
  }

  const handleExportCsv = async () => {
    if (!dailyCounts.length) {
      setTestStatus({ ok: false, text: T('dash_export_no_data') })
      return
    }
    let from = exportFrom
    let to = exportTo
    if (from && to && from > to) [from, to] = [to, from]
    setExporting(true)
    setTestStatus(null)
    try {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      const res = await fetch(
        `/api/manage/donations/export?${params.toString()}`,
      )
      if (!res.ok) {
        const errData = await readJson(res)
        throw new Error(errData.error || `HTTP ${res.status}`)
      }
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const match = /filename="([^"]+)"/.exec(cd)
      const filename = match
        ? match[1]
        : `donations_${from || 'all'}_to_${to || 'all'}.csv`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setTestStatus({ ok: false, text: `Error: ${err.message}` })
    } finally {
      setExporting(false)
    }
  }

  const startItem = totalCount === 0 ? 0 : (data.page - 1) * data.perPage + 1
  const endItem = Math.min(
    totalCount,
    (data.page - 1) * data.perPage + items.length,
  )

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
      <AdminNav
        active="dashboard"
        lang={lang}
        overlayStatus={overlayStatus}
        openOverlayHref="/overlay"
        permissions={data.permissions}
        sessionTimeoutMs={data.sessionTimeoutMs}
      />

      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[2rem] font-bold leading-tight text-primary">
          {T('dash_title')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingDonate}
            onClick={handleToggleDonate}
            className={`rounded-md border px-4 py-2 text-xs font-semibold text-ctp-crust cursor-pointer ${
              donateEnabled
                ? 'border-danger bg-danger hover:bg-neutral hover:text-danger'
                : 'border-success bg-success hover:bg-neutral hover:text-success'
            }`}
          >
            {donateEnabled
              ? T('dash_toggle_donate_close')
              : T('dash_toggle_donate_open')}
          </button>
          <button
            type="button"
            disabled={sendingTest}
            onClick={handleTestDonate}
            className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {sendingTest ? T('dash_sending') : T('dash_test_donate_btn')}
          </button>
        </div>
      </div>
      <p className="mb-6 border-b border-ctp-surface1 pb-4 text-sm text-ctp-subtext0">
        {T('dash_subtitle')}
      </p>

      {testStatus && (
        <div
          className={`mb-4 rounded-md border bg-ctp-crust px-4 py-3 font-mono text-sm ${
            testStatus.ok
              ? 'border-success text-success'
              : 'border-danger text-danger'
          }`}
        >
          {testStatus.text}
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_total_volume')}
          </div>
          <div className="text-2xl font-bold tabular-nums text-text">
            {totalAmount.toLocaleString()} THB
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_count')}
          </div>
          <div className="text-2xl font-bold tabular-nums text-text">
            {totalCount}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_donate_receiving')}
          </div>
          <div
            className={`text-2xl font-bold ${donateEnabled ? 'text-success' : 'text-danger'}`}
          >
            {donateEnabled ? T('status_open') : T('status_closed')}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_overlay_status')}
          </div>
          <div
            className={`text-2xl font-bold ${overlayOnline ? 'text-success' : 'text-danger'}`}
          >
            {overlayOnline ? T('status_online') : T('status_offline')}
          </div>
          <div className="mt-1 font-mono text-xs text-ctp-subtext0">
            {overlayOnline
              ? T('dash_clients_connected', { count: clientCount })
              : T('dash_no_overlay')}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_tts_label')}
          </div>
          <div
            className={`text-2xl font-bold ${overlayStatus.ttsEnabled !== false ? 'text-success' : 'text-danger'}`}
          >
            {overlayStatus.ttsEnabled !== false
              ? T('status_online')
              : T('status_muted')}
          </div>
          <div className="mt-1 font-mono text-xs text-ctp-subtext0">
            {overlayStatus.ttsVoice || 'th-TH-NiwatNeural'}
          </div>
        </div>
        <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4">
          <div className="mb-1 text-xs font-semibold text-ctp-lavender">
            {T('dash_music_label')}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/overlay/control/music"
              className="rounded-sm border border-ctp-peach bg-ctp-peach px-3 py-1.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-peach"
            >
              {T('dash_music_open')}
            </Link>
          </div>
        </div>
      </div>

      <div className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-text">
            {T('dash_chart_title')}
          </h2>
          <p className="text-xs text-ctp-subtext0">
            {T('dash_chart_subtitle', { tz: data.timezone })}
          </p>
        </div>
        <MonthlyIncomeChart dailyCounts={dailyCounts} lang={lang} />
      </div>

      <div className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-text">
            {T('dash_tx_list_title')}
          </h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-ctp-subtext0">
              <span className="mb-1 block">{T('dash_export_from')}</span>
              <select
                value={exportFrom}
                onChange={(e) => setExportFrom(e.target.value)}
                className="min-w-[130px] rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2.5 py-1.5 font-mono text-xs text-text"
              >
                {dailyCounts.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.date}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-ctp-subtext0">
              <span className="mb-1 block">{T('dash_export_to')}</span>
              <select
                value={exportTo}
                onChange={(e) => setExportTo(e.target.value)}
                className="min-w-[130px] rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2.5 py-1.5 font-mono text-xs text-text"
              >
                {dailyCounts.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.date}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={dailyCounts.length === 0 || exporting}
              onClick={handleExportCsv}
              className="rounded-sm border border-primary bg-primary px-3.5 py-1.5 font-mono text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary disabled:opacity-50 cursor-pointer"
            >
              {T('dash_export_btn')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-ctp-surface2">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-ctp-crust text-left font-mono text-xs text-primary">
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_time')}
                </th>
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_donor')}
                </th>
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_amount')}
                </th>
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_channel')}
                </th>
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_ref')}
                </th>
                <th className="border-b border-ctp-surface2 p-3">
                  {T('dash_th_message')}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-6 text-center font-mono text-xs text-ctp-subtext0"
                  >
                    {T('dash_empty_tx')}
                  </td>
                </tr>
              ) : (
                items.map((h) => (
                  <tr
                    key={h.id}
                    className="border-b border-ctp-surface1 hover:bg-ctp-surface0/60"
                  >
                    <td className="p-3 font-mono text-xs whitespace-nowrap tabular-nums text-ctp-subtext0">
                      {formatDateTimeInTz(h.createdAt, data.timezone)}
                    </td>
                    <td className="p-3 font-semibold text-text">{h.donor}</td>
                    <td className="p-3 font-mono font-semibold tabular-nums text-success">
                      {h.amount.toLocaleString()} THB
                    </td>
                    <td className="p-3">
                      <span className="inline-block rounded-sm border border-primary/50 bg-ctp-crust px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        {h.type === 'truemoney' ? 'TRUEMONEY' : 'BANK/PP'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-xs text-ctp-subtext0">
                      {h.transRef || '-'}
                    </td>
                    <td className="p-3 text-text">{h.message || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ctp-surface1 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-ctp-subtext0">
              {T('dash_page_showing', {
                start: startItem,
                end: endItem,
                total: totalCount,
              })}
            </span>
            <label className="inline-flex items-center gap-2 font-mono text-xs text-ctp-subtext0">
              <span>{T('dash_per_page')}</span>
              <select
                value={String(data.perPage)}
                onChange={(e) =>
                  navigate({
                    to: '/dashboard',
                    search: { page: 1, perPage: Number(e.target.value) },
                  })
                }
                className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2 py-1 font-mono text-xs text-text"
              >
                {[10, 20, 50, 100].map((n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            {data.page > 1 ? (
              <Link
                to="/dashboard"
                search={{ page: data.page - 1, perPage: data.perPage }}
                className="rounded-sm border border-ctp-surface2 bg-ctp-crust px-3 py-1 font-mono text-xs text-text hover:border-primary hover:text-primary"
              >
                &larr; {T('dash_page_prev')}
              </Link>
            ) : (
              <span className="rounded-sm border border-ctp-surface1 bg-ctp-crust px-3 py-1 font-mono text-xs text-ctp-overlay0 opacity-50">
                &larr; {T('dash_page_prev')}
              </span>
            )}
            <span className="px-2 font-mono text-xs text-text">
              {T('dash_page_info', { page: data.page, total: data.totalPages })}
            </span>
            {data.page < data.totalPages ? (
              <Link
                to="/dashboard"
                search={{ page: data.page + 1, perPage: data.perPage }}
                className="rounded-sm border border-ctp-surface2 bg-ctp-crust px-3 py-1 font-mono text-xs text-text hover:border-primary hover:text-primary"
              >
                {T('dash_page_next')} &rarr;
              </Link>
            ) : (
              <span className="rounded-sm border border-ctp-surface1 bg-ctp-crust px-3 py-1 font-mono text-xs text-ctp-overlay0 opacity-50">
                {T('dash_page_next')} &rarr;
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
