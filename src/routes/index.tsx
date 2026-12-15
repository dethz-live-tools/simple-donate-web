import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppContext } from '../components/AppProvider'
import { LangSwitch } from '../components/LangSwitch'
import { OverlayBadge } from '../components/OverlayBadge'
import { t } from '../i18n'
import { readJson } from '../lib/json'
import { buildPromptPayPayload, generateQrSvg } from '../lib/promptpay'
import { getHomePageData } from '../server/loaders/pages'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>) => ({
    sid:
      typeof search.sid === 'string'
        ? search.sid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
        : '',
  }),
  loader: () => getHomePageData(),
  component: HomePage,
})

const REMEMBER_KEY = 'donate_remember_donor'
const DONOR_NAME_KEY = 'donate_donor_name'

function HomePage() {
  const loaderData = Route.useLoaderData()
  const { sid: urlSid } = Route.useSearch()
  const { lang, applyTheme, setSiteTitle } = useAppContext()
  const T = useCallback(
    (k: Parameters<typeof t>[1], vars?: Record<string, string | number>) =>
      t(lang, k, vars),
    [lang],
  )

  const isMobileLinked = urlSid.length >= 16
  const [sid, setSid] = useState<string>(isMobileLinked ? urlSid : '')
  const [overlayOnline, setOverlayOnline] = useState(loaderData.overlayOnline)
  const [donateOpen, setDonateOpen] = useState(loaderData.donateEnabled)
  const [header, setHeader] = useState(loaderData.header)

  const [donor, setDonor] = useState('')
  const [rememberDonor, setRememberDonor] = useState(true)
  const [slipType, setSlipType] = useState<'bank-image' | 'truemoney'>(
    loaderData.config.bankAccount || loaderData.config.promptpayId
      ? 'bank-image'
      : 'truemoney',
  )
  const [message, setMessage] = useState('')
  const [ppAmount, setPpAmount] = useState('10')

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [dropzoneLabel, setDropzoneLabel] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [statusBox, setStatusBox] = useState<{
    ok: boolean
    text: string
  } | null>(null)

  const [mobileBanner, setMobileBanner] = useState<{
    color: string
    text: string
  }>({
    color: 'text-success',
    text: T('home_mobile_connected'),
  })
  const [mobileStatusText, setMobileStatusText] = useState<string>(
    T('home_mobile_waiting'),
  )
  const [mobileStatusColor, setMobileStatusColor] = useState('text-warning')
  const [sumInfo, setSumInfo] = useState({
    donor: '',
    type: 'bank-image',
    message: '',
  })
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [mobileQrSvg, setMobileQrSvg] = useState('')

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const lastSyncedSlipAtRef = useRef(0)
  const lastCompletedIdRef = useRef('')
  const mobileBootstrappedRef = useRef(false)
  const metaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const formMetaRef = useRef({ donor, slipType, message })
  formMetaRef.current = { donor, slipType, message }

  const hasBankOrPP = Boolean(
    loaderData.config.bankAccount || loaderData.config.promptpayId,
  )
  const hasTrueMoney = Boolean(loaderData.config.truewalletId)
  const hasPaymentInfo = hasBankOrPP || hasTrueMoney

  useEffect(() => {
    try {
      const remPref = localStorage.getItem(REMEMBER_KEY)
      if (remPref === '0') setRememberDonor(false)
      const savedDonor = localStorage.getItem(DONOR_NAME_KEY)
      if (savedDonor && remPref !== '0') setDonor(savedDonor)
    } catch {}

    let resolvedSid = isMobileLinked ? urlSid : ''
    if (!resolvedSid) {
      try {
        resolvedSid = sessionStorage.getItem('donate_sid') || ''
      } catch {}
    }
    if (!resolvedSid || resolvedSid.length < 16) {
      resolvedSid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2).padEnd(12, '0')}`
    }
    try {
      sessionStorage.setItem('donate_sid', resolvedSid)
    } catch {}
    setSid(resolvedSid)

    if (!isMobileLinked && typeof window !== 'undefined') {
      const url = `${window.location.origin}/?sid=${encodeURIComponent(resolvedSid)}`
      setMobileQrSvg(generateQrSvg(url, 3))
    }
  }, [isMobileLinked, urlSid])

  useEffect(() => {
    const siteKey = loaderData.config.turnstileSiteKey
    if (!siteKey || isMobileLinked) return
    const w = window as unknown as {
      turnstile?: {
        render: (
          el: HTMLElement,
          opts: { sitekey: string; theme: string },
        ) => void
      }
    }
    if (
      w.turnstile &&
      turnstileRef.current &&
      turnstileRef.current.childElementCount === 0
    ) {
      try {
        w.turnstile.render(turnstileRef.current, {
          sitekey: siteKey,
          theme: 'dark',
        })
      } catch {}
      return
    }
    const existing = document.querySelector(
      'script[src*="challenges.cloudflare.com/turnstile"]',
    )
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }
  }, [isMobileLinked, loaderData.config.turnstileSiteKey])

  useEffect(() => {
    return () => {
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const ppQrSvg = useMemo(() => {
    if (!loaderData.config.promptpayId) return ''
    const val = Math.max(10, Number(ppAmount) || 10)
    return generateQrSvg(
      buildPromptPayPayload(loaderData.config.promptpayId, val),
      4,
    )
  }, [loaderData.config.promptpayId, ppAmount])

  const syncRememberedDonor = useCallback(
    (nextDonor: string, nextRemember: boolean) => {
      try {
        if (nextRemember) {
          localStorage.setItem(REMEMBER_KEY, '1')
          localStorage.setItem(DONOR_NAME_KEY, nextDonor.trim())
        } else {
          localStorage.setItem(REMEMBER_KEY, '0')
          localStorage.removeItem(DONOR_NAME_KEY)
        }
      } catch {}
    },
    [],
  )

  const pushSessionMeta = useCallback(
    (
      nextDonor = formMetaRef.current.donor,
      nextType = formMetaRef.current.slipType,
      nextMessage = formMetaRef.current.message,
    ) => {
      if (isMobileLinked || !sid) return
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current)
      metaTimerRef.current = setTimeout(() => {
        fetch('/api/donate/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sid,
            donor: nextDonor,
            type: nextType,
            message: nextMessage,
          }),
        }).catch(() => {})
      }, 200)
    },
    [isMobileLinked, sid],
  )

  const setSlipPreview = useCallback((fileOrBlob: Blob | null) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return fileOrBlob ? URL.createObjectURL(fileOrBlob) : ''
    })
  }, [])

  const uploadSlipToSession = useCallback(
    async (file: File) => {
      if (!sid) return
      if (!donateOpen) {
        setStatusBox({ ok: false, text: T('err_donate_closed') })
        return
      }
      const fd = new FormData()
      fd.append('sid', sid)
      if (!isMobileLinked) {
        fd.append('donor', donor)
        fd.append('type', slipType)
        fd.append('message', message)
      }
      fd.append('image', file)
      if (isMobileLinked) {
        setMobileBanner({ color: 'text-warning', text: T('home_syncing_slip') })
      }
      try {
        const r = await fetch('/api/donate/session', {
          method: 'POST',
          body: fd,
        })
        const d = await readJson<Record<string, any> | null>(r, null)
        if (!r.ok || !d?.ok) {
          const errMsg = d?.error || T('err_verify_failed')
          setStatusBox({ ok: false, text: errMsg })
          if (isMobileLinked)
            setMobileBanner({ color: 'text-danger', text: errMsg })
          return
        }
        lastSyncedSlipAtRef.current = d.slipUpdatedAt || Date.now()
        const name = d.slipName || file.name
        if (isMobileLinked)
          setMobileBanner({
            color: 'text-success',
            text: T('home_slip_synced', { name }),
          })
        setMobileStatusColor('text-success')
        setMobileStatusText(T('home_slip_ready', { name }))
      } catch (err: any) {
        const errMsg = err?.message || T('err_upstream')
        setStatusBox({ ok: false, text: errMsg })
        if (isMobileLinked)
          setMobileBanner({ color: 'text-danger', text: errMsg })
      }
    },
    [T, donateOpen, donor, isMobileLinked, message, sid, slipType],
  )

  const handleFilePicked = useCallback(
    (file: File | null) => {
      if (!file) return
      if (!donateOpen) {
        setStatusBox({ ok: false, text: T('err_donate_closed') })
        return
      }
      const okTypes = ['image/png', 'image/jpeg', 'image/webp']
      const okExt = /\.(png|jpe?g|webp)$/i.test(file.name || '')
      if (
        (!okTypes.includes(file.type) &&
          !(!file.type && okExt) &&
          !(file.type === 'application/octet-stream' && okExt)) ||
        file.size > 5 * 1024 * 1024
      ) {
        if (fileInputRef.current) fileInputRef.current.value = ''
        setSelectedFile(null)
        setSlipPreview(null)
        setStatusBox({ ok: false, text: T('err_file_type') })
        return
      }
      setSelectedFile(file)
      setSlipPreview(file)
      setDropzoneLabel(T('home_selected_file', { name: file.name }))
      uploadSlipToSession(file)
    },
    [T, donateOpen, setSlipPreview, uploadSlipToSession],
  )

  useEffect(() => {
    if (!sid) return
    const poll = async () => {
      try {
        const r = await fetch(
          `/api/donate/session?sid=${encodeURIComponent(sid)}`,
        )
        const d = await readJson(r)
        if (!d.ok) return
        if (!d.exists) {
          if (isMobileLinked && !mobileBootstrappedRef.current) {
            mobileBootstrappedRef.current = true
            fetch('/api/donate/session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sid }),
            }).catch(() => {})
          } else if (!isMobileLinked) {
            pushSessionMeta()
          }
          return
        }

        setSumInfo({
          donor: d.donor || '',
          type: d.type || 'bank-image',
          message: d.message || '',
        })

        if (d.hasSlip && d.slipUpdatedAt > lastSyncedSlipAtRef.current) {
          const name = d.slipName || 'slip.jpg'
          setDropzoneLabel(T('home_selected_mobile', { name }))
          setMobileStatusColor('text-success')
          setMobileStatusText(T('home_received_mobile', { name }))
          if (!isMobileLinked) {
            try {
              const imgRes = await fetch(
                `/api/donate/session/slip?sid=${encodeURIComponent(sid)}`,
              )
              if (imgRes.ok) {
                const blob = await imgRes.blob()
                lastSyncedSlipAtRef.current = d.slipUpdatedAt
                const syncedFile = new File([blob], name, {
                  type: d.slipMime || blob.type || 'image/jpeg',
                })
                setSelectedFile(syncedFile)
                setSlipPreview(blob)
              }
            } catch {}
          } else {
            lastSyncedSlipAtRef.current = d.slipUpdatedAt
          }
        }

        if (
          d.completedEvent &&
          d.completedEvent.id !== lastCompletedIdRef.current
        ) {
          lastCompletedIdRef.current = d.completedEvent.id
          setStatusBox({
            ok: true,
            text: T('home_donate_ok', {
              amount: d.completedEvent.amount,
              donor: d.completedEvent.donor,
            }),
          })
          if (isMobileLinked) {
            setMobileBanner({
              color: 'text-success',
              text: T('home_completed_desktop', {
                amount: d.completedEvent.amount,
              }),
            })
          }
          setSelectedFile(null)
          if (fileInputRef.current) fileInputRef.current.value = ''
          setSlipPreview(null)
          setDropzoneLabel(null)
          setMobileStatusColor('text-success')
          setMobileStatusText(
            T('home_completed_short', { amount: d.completedEvent.amount }),
          )
        }
      } catch {}
    }

    poll()
    const timer = setInterval(poll, 2000)
    return () => clearInterval(timer)
  }, [T, isMobileLinked, pushSessionMeta, setSlipPreview, sid])

  useEffect(() => {
    const updateStatus = (data: any) => {
      const online = typeof data === 'boolean' ? data : Boolean(data?.online)
      setOverlayOnline(online)
      if (data && typeof data === 'object') {
        if (typeof data.donateEnabled === 'boolean')
          setDonateOpen(data.donateEnabled)
        if (data.themeFlavor || data.themeAccent)
          applyTheme(data.themeFlavor, data.themeAccent)
        if (
          !isMobileLinked &&
          (typeof data.siteTitle === 'string' ||
            typeof data.headerTitle === 'string' ||
            typeof data.headerSubtitle === 'string')
        ) {
          if (typeof data.siteTitle === 'string') setSiteTitle(data.siteTitle)
          setHeader((prev) => ({
            siteTitle:
              typeof data.siteTitle === 'string'
                ? data.siteTitle
                : prev.siteTitle,
            headerTitle:
              typeof data.headerTitle === 'string'
                ? data.headerTitle
                : prev.headerTitle,
            headerSubtitle:
              typeof data.headerSubtitle === 'string'
                ? data.headerSubtitle
                : prev.headerSubtitle,
          }))
        }
      }
    }

    const es = new EventSource('/api/events')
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
    es.onerror = () => {
      fetch('/api/events/status')
        .then((r) => readJson<Record<string, any> | null>(r, null))
        .then((d) => {
          if (d) updateStatus(d)
        })
        .catch(() => {})
    }
    const timer = setInterval(async () => {
      try {
        const r = await fetch('/api/events/status')
        const d = await readJson<Record<string, any> | null>(r, null)
        if (d) updateStatus(d)
      } catch {}
    }, 5000)
    return () => {
      es.close()
      clearInterval(timer)
    }
  }, [applyTheme, isMobileLinked, setSiteTitle])

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500)
    } catch {}
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!donateOpen) {
      setStatusBox({ ok: false, text: T('err_donate_closed') })
      return
    }
    syncRememberedDonor(donor, rememberDonor)
    setSubmitting(true)
    setStatusBox(null)

    try {
      const fd = new FormData(e.currentTarget)
      if (selectedFile) fd.set('image', selectedFile)
      if (sid) fd.set('sid', sid)
      if (turnstileRef.current && !fd.get('cf-turnstile-response')) {
        throw new Error(T('err_turnstile_required'))
      }
      const res = await fetch('/api/donate', { method: 'POST', body: fd })
      const data = await readJson(res)
      if (!res.ok || !data.ok) {
        throw new Error(
          (data.code ? `[${data.code}] ` : '') +
            (data.error || `HTTP ${res.status}`),
        )
      }
      lastCompletedIdRef.current = data.event?.id || ''
      setStatusBox({
        ok: true,
        text: T('home_donate_ok', {
          amount: data.event.amount,
          donor: data.event.donor,
        }),
      })
      setMessage('')
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSlipPreview(null)
      setDropzoneLabel(null)
      setPpAmount('10')
      if (!rememberDonor) setDonor('')
    } catch (err: any) {
      setStatusBox({ ok: false, text: err.message })
    } finally {
      setSubmitting(false)
      const w = window as unknown as { turnstile?: { reset: () => void } }
      if (w.turnstile) {
        try {
          w.turnstile.reset()
        } catch {}
      }
    }
  }

  const navBrandText = header.siteTitle.trim() || T('home_nav_brand')
  const mainTitleText = isMobileLinked
    ? T('home_title_mobile')
    : header.headerTitle.trim() || T('home_title')
  const subTitleText = isMobileLinked
    ? T('home_subtitle_mobile')
    : header.headerSubtitle.trim() || T('home_subtitle')
  const mobileUploadUrl =
    typeof window !== 'undefined' && sid
      ? `${window.location.origin}/?sid=${encodeURIComponent(sid)}`
      : ''

  return (
    <div className="mx-auto max-w-[640px] px-4 py-8 pb-20">
      <nav className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-ctp-surface1 pb-4">
        <span className="font-mono text-sm font-semibold text-text">
          {navBrandText}
        </span>
        <div className="flex items-center gap-2">
          <OverlayBadge online={overlayOnline} lang={lang} />
          <LangSwitch lang={lang} />
        </div>
      </nav>

      <h1 className="text-[2rem] font-bold leading-tight text-primary">
        {mainTitleText}
      </h1>
      <p className="mt-1 mb-6 border-b border-ctp-surface1 pb-4 text-sm text-ctp-subtext0">
        {subTitleText}
      </p>

      {!donateOpen && (
        <div className="mb-6 rounded-md border border-danger/60 bg-ctp-crust px-4 py-3 font-mono text-sm text-danger">
          {T('home_donate_closed_banner')}
        </div>
      )}

      {!isMobileLinked && hasPaymentInfo && donateOpen && (
        <div className="mb-6 space-y-2 rounded-md border border-primary/40 bg-ctp-crust p-4 font-mono text-sm">
          {loaderData.config.accountName && (
            <div>
              {T('home_account_name')}{' '}
              <strong className="text-text">
                {loaderData.config.accountName}
              </strong>
            </div>
          )}
          {loaderData.config.bankAccount && (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {T('home_bank')}
                {loaderData.config.bankName
                  ? ` [${loaderData.config.bankName}]`
                  : ''}
                :{' '}
                <strong className="tabular-nums text-text">
                  {loaderData.config.bankAccount}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => copyText('bank', loaderData.config.bankAccount)}
                className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary hover:text-ctp-crust cursor-pointer"
              >
                {copiedKey === 'bank' ? T('home_copied') : T('ctrl_copy')}
              </button>
            </div>
          )}
          {loaderData.config.promptpayId && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  {T('home_promptpay')}{' '}
                  <strong className="tabular-nums text-text">
                    {loaderData.config.promptpayId}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => copyText('pp', loaderData.config.promptpayId)}
                  className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary hover:text-ctp-crust cursor-pointer"
                >
                  {copiedKey === 'pp' ? T('home_copied') : T('ctrl_copy')}
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('home_qr_amount')}
                </label>
                <input
                  type="number"
                  min={10}
                  step="any"
                  value={ppAmount}
                  disabled={!donateOpen}
                  onChange={(e) => setPpAmount(e.target.value)}
                  onBlur={() => {
                    if ((Number(ppAmount) || 0) < 10) setPpAmount('10')
                  }}
                  className="mb-3 w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm tabular-nums text-text"
                />
                {ppQrSvg && (
                  <div
                    className="inline-block rounded-sm bg-white p-3"
                    dangerouslySetInnerHTML={{ __html: ppQrSvg }}
                  />
                )}
              </div>
            </div>
          )}
          {loaderData.config.truewalletId && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span>
                {T('home_truemoney')}{' '}
                <strong className="tabular-nums text-text">
                  {loaderData.config.truewalletId}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => copyText('tm', loaderData.config.truewalletId)}
                className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary hover:text-ctp-crust cursor-pointer"
              >
                {copiedKey === 'tm' ? T('home_copied') : T('ctrl_copy')}
              </button>
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6"
      >
        <fieldset
          disabled={!donateOpen}
          className="space-y-4 border-none p-0 m-0 min-w-0"
        >
          {isMobileLinked ? (
            <div className="rounded-md border border-primary/40 bg-ctp-crust p-4 font-mono text-sm">
              <div className="mb-2 text-xs font-semibold uppercase text-ctp-lavender">
                {T('home_session_summary')}
              </div>
              <div>
                {T('home_sum_donor_label')}{' '}
                <strong>{sumInfo.donor || T('home_sum_donor_default')}</strong>
              </div>
              <div>
                {T('home_sum_channel_label')}{' '}
                <strong>
                  {sumInfo.type === 'truemoney'
                    ? T('home_sum_channel_truemoney')
                    : T('home_sum_channel_bank')}
                </strong>
              </div>
              <div>
                {T('home_sum_message_label')}{' '}
                <strong>{sumInfo.message || '-'}</strong>
              </div>
              <div
                className={`mt-3 border-t border-ctp-surface1 pt-2 text-xs ${mobileBanner.color}`}
              >
                {mobileBanner.text}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('home_donor_label')}
                </label>
                <input
                  type="text"
                  name="donor"
                  value={donor}
                  placeholder={T('home_donor_placeholder')}
                  onChange={(e) => {
                    const val = e.target.value
                    setDonor(val)
                    syncRememberedDonor(val, rememberDonor)
                    pushSessionMeta(val, slipType, message)
                  }}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2.5 font-mono text-sm text-text hover:bg-ctp-surface1"
                />
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 font-mono text-xs text-ctp-subtext0">
                  <input
                    type="checkbox"
                    checked={rememberDonor}
                    onChange={(e) => {
                      setRememberDonor(e.target.checked)
                      syncRememberedDonor(donor, e.target.checked)
                    }}
                  />
                  <span>{T('home_remember_donor')}</span>
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('home_channel_label')}
                </label>
                <select
                  name="type"
                  value={slipType}
                  onChange={(e) => {
                    const val = e.target.value as 'bank-image' | 'truemoney'
                    setSlipType(val)
                    pushSessionMeta(donor, val, message)
                  }}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2.5 font-mono text-sm text-text"
                >
                  {hasBankOrPP && (
                    <option value="bank-image">
                      {T('home_channel_bank_option')}
                    </option>
                  )}
                  {hasTrueMoney && (
                    <option value="truemoney">
                      {T('home_channel_truemoney_option')}
                    </option>
                  )}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('home_slip_label')}
            </label>
            <div
              onDragEnter={(e) => {
                e.preventDefault()
                if (donateOpen) setDragOver(true)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                if (donateOpen) setDragOver(true)
              }}
              onDragLeave={(e) => {
                e.preventDefault()
                setDragOver(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                if (!donateOpen) {
                  setStatusBox({ ok: false, text: T('err_donate_closed') })
                  return
                }
                if (e.dataTransfer.files.length) {
                  handleFilePicked(e.dataTransfer.files[0])
                }
              }}
              className={`relative rounded-md border-2 border-dashed p-6 text-center font-mono text-sm transition-colors ${
                !donateOpen
                  ? 'cursor-not-allowed border-danger/60 bg-ctp-crust text-danger'
                  : dragOver
                    ? 'border-primary bg-ctp-surface1 text-text'
                    : 'cursor-pointer border-ctp-surface2 bg-ctp-surface0 text-ctp-subtext0 hover:border-primary hover:bg-ctp-surface1 hover:text-text'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                name="image"
                accept="image/png,image/jpeg,image/webp"
                disabled={!donateOpen}
                required={!selectedFile}
                onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <div>
                {!donateOpen
                  ? T('home_donate_closed_banner')
                  : (dropzoneLabel ??
                    (isMobileLinked
                      ? T('home_dropzone_mobile')
                      : T('home_dropzone_desktop')))}
              </div>
            </div>

            {previewUrl && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-ctp-surface2 bg-ctp-crust p-3">
                <img
                  src={previewUrl}
                  alt="Slip preview"
                  className="max-h-24 max-w-40 rounded-sm border border-ctp-surface1 object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null)
                    if (fileInputRef.current) fileInputRef.current.value = ''
                    setSlipPreview(null)
                    setDropzoneLabel(null)
                    fetch('/api/donate/session', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ sid, clearSlip: true }),
                    }).catch(() => {})
                  }}
                  className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-3 py-1.5 text-xs font-medium text-text hover:bg-ctp-surface1 cursor-pointer"
                >
                  {T('home_clear_slip')}
                </button>
              </div>
            )}

            {!isMobileLinked && donateOpen && (
              <details
                onToggle={(e) => {
                  if (e.currentTarget.open) pushSessionMeta()
                }}
                className="mt-4 hidden rounded-md border border-primary/40 bg-ctp-crust p-4 md:block"
              >
                <summary className="cursor-pointer font-mono text-xs font-semibold text-ctp-lavender select-none">
                  {T('home_mobile_fold_summary')}
                </summary>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {mobileQrSvg && (
                    <div
                      className="inline-block shrink-0 rounded-sm bg-white p-2.5"
                      dangerouslySetInnerHTML={{ __html: mobileQrSvg }}
                    />
                  )}
                  <div className="min-w-[200px] flex-1 space-y-2">
                    <div className="text-xs text-text">
                      {T('home_mobile_scan_hint')}
                    </div>
                    <div className={`font-mono text-xs ${mobileStatusColor}`}>
                      {mobileStatusText}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText('mobile', mobileUploadUrl)}
                      className="rounded-sm border border-primary bg-primary px-3 py-1.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
                    >
                      {copiedKey === 'mobile'
                        ? T('home_copied')
                        : T('home_copy_mobile_link')}
                    </button>
                  </div>
                </div>
              </details>
            )}
          </div>

          {!isMobileLinked && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('home_message_label')}
                </label>
                <textarea
                  name="message"
                  rows={2}
                  value={message}
                  placeholder={T('home_message_placeholder')}
                  onChange={(e) => {
                    const val = e.target.value
                    setMessage(val)
                    pushSessionMeta(donor, slipType, val)
                  }}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text hover:bg-ctp-surface1"
                />
              </div>

              {loaderData.config.turnstileSiteKey && (
                <div
                  ref={turnstileRef}
                  className="cf-turnstile"
                  data-sitekey={loaderData.config.turnstileSiteKey}
                  data-theme="dark"
                />
              )}

              <button
                type="submit"
                disabled={!hasPaymentInfo || !donateOpen || submitting}
                className="w-full rounded-md border border-primary bg-primary px-6 py-3.5 text-base font-semibold text-ctp-crust transition-colors hover:bg-neutral hover:text-primary disabled:cursor-not-allowed disabled:border-ctp-surface1 disabled:bg-ctp-surface0 disabled:text-ctp-overlay0 cursor-pointer"
              >
                {submitting
                  ? T('home_verifying_btn')
                  : !donateOpen
                    ? T('home_donate_closed_btn')
                    : hasPaymentInfo
                      ? T('home_submit_btn')
                      : T('home_no_account_btn')}
              </button>
            </>
          )}
        </fieldset>

        {statusBox && (
          <div
            className={`mt-4 rounded-md border bg-ctp-crust px-4 py-3 font-mono text-sm ${
              statusBox.ok
                ? 'border-success text-success'
                : 'border-danger text-danger'
            }`}
          >
            {statusBox.text}
          </div>
        )}
      </form>
    </div>
  )
}
