import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { AdminNav } from '../../components/AdminNav'
import { useAppContext } from '../../components/AppProvider'
import { t } from '../../i18n'
import { readJson } from '../../lib/json'
import { CATPPUCCIN_ACCENTS, CATPPUCCIN_FLAVORS } from '../../lib/theme'
import type { CatppuccinAccent, CatppuccinFlavor } from '../../lib/theme'
import type { OverlayStatus } from '../../server/handlers/events'
import type { SlipProvider } from '../../server/services/slip2sure'
import { getConfigPageData } from '../../server/loaders/pages'

export const Route = createFileRoute('/dashboard/config')({
  loader: () => getConfigPageData(),
  component: ConfigPage,
})

const FLAVOR_LABELS: Record<CatppuccinFlavor, string> = {
  latte: 'LATTE (LIGHT)',
  frappe: 'FRAPPÉ (MEDIUM DARK)',
  macchiato: 'MACCHIATO (DARK)',
  mocha: 'MOCHA (DEEP DARK)',
}

function ConfigPage() {
  const data = Route.useLoaderData()
  const { lang, applyTheme, setSiteTitle: setGlobalSiteTitle } = useAppContext()
  const T = (
    k: Parameters<typeof t>[1],
    vars?: Record<string, string | number>,
  ) => t(lang, k, vars)

  const [overlayStatus, setOverlayStatus] = useState<OverlayStatus>(
    data.overlayStatus,
  )
  const [siteTitle, setSiteTitle] = useState(data.headerConfig.siteTitle)
  const [headerTitle, setHeaderTitle] = useState(data.headerConfig.headerTitle)
  const [headerSubtitle, setHeaderSubtitle] = useState(
    data.headerConfig.headerSubtitle,
  )
  const [headerMsg, setHeaderMsg] = useState('')
  const [savingHeader, setSavingHeader] = useState(false)

  const [flavor, setFlavor] = useState<CatppuccinFlavor>(
    data.themeConfig.flavor,
  )
  const [accent, setAccent] = useState<CatppuccinAccent>(
    data.themeConfig.accent,
  )

  const [ttsEnabled, setTtsEnabled] = useState(data.ttsConfig.enabled)
  const [ttsProvider, setTtsProvider] = useState<'edge' | 'external'>(
    data.ttsConfig.provider,
  )
  const [ttsVoice, setTtsVoice] = useState(data.ttsConfig.voice)
  const [ttsRate, setTtsRate] = useState(data.ttsConfig.rate)
  const [ttsPitch, setTtsPitch] = useState(data.ttsConfig.pitch)
  const [ttsExternalUrl, setTtsExternalUrl] = useState(
    data.ttsConfig.externalUrl,
  )
  const [ttsExternalToken, setTtsExternalToken] = useState('')
  const [hasExternalToken, setHasExternalToken] = useState(
    data.ttsConfig.hasExternalToken,
  )
  const [clearExternalToken, setClearExternalToken] = useState(false)
  const [ttsExternalVoice, setTtsExternalVoice] = useState(
    data.ttsConfig.externalVoice,
  )
  const [ttsExternalSpeed, setTtsExternalSpeed] = useState(
    String(data.ttsConfig.externalSpeed),
  )
  const [ttsMsg, setTtsMsg] = useState('')
  const [savingTts, setSavingTts] = useState(false)
  const [previewState, setPreviewState] = useState<
    'idle' | 'loading' | 'playing'
  >('idle')

  const [filterEnabled, setFilterEnabled] = useState(data.filterConfig.enabled)
  const [filterAction, setFilterAction] = useState<'censor' | 'mute'>(
    data.filterConfig.action,
  )
  const [filterWords, setFilterWords] = useState(data.filterConfig.words)
  const [filterMsg, setFilterMsg] = useState('')
  const [savingFilter, setSavingFilter] = useState(false)

  const [slipProvider, setSlipProvider] = useState<SlipProvider>(
    data.slipConfig.provider,
  )
  const [slipApiKey, setSlipApiKey] = useState('')
  const [hasSlipApiKey, setHasSlipApiKey] = useState(
    data.slipConfig.hasApiKey,
  )
  const [hasSlipEnvFallback, setHasSlipEnvFallback] = useState(
    data.slipConfig.hasEnvFallback,
  )
  const [clearSlipApiKey, setClearSlipApiKey] = useState(false)
  const [slipBranchId, setSlipBranchId] = useState(data.slipConfig.branchId)
  const [slipCustomBankUrl, setSlipCustomBankUrl] = useState(
    data.slipConfig.customBankUrl,
  )
  const [slipCustomTrueMoneyUrl, setSlipCustomTrueMoneyUrl] = useState(
    data.slipConfig.customTrueMoneyUrl,
  )
  const [slipCustomHeader, setSlipCustomHeader] = useState(
    data.slipConfig.customHeader,
  )
  const [slipCustomField, setSlipCustomField] = useState(
    data.slipConfig.customField,
  )
  const [slipMsg, setSlipMsg] = useState('')
  const [savingSlip, setSavingSlip] = useState(false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const previewBlobUrlRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (previewBlobUrlRef.current) {
        URL.revokeObjectURL(previewBlobUrlRef.current)
        previewBlobUrlRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const es = new EventSource('/api/events?client=config')
    const sync = (st: any) => {
      if (!st || typeof st !== 'object') return
      setOverlayStatus((prev) => ({ ...prev, ...st }))
      if (st.themeFlavor || st.themeAccent) {
        if (st.themeFlavor) setFlavor(st.themeFlavor)
        if (st.themeAccent) setAccent(st.themeAccent)
        applyTheme(st.themeFlavor, st.themeAccent)
      }
      if (typeof st.siteTitle === 'string') setGlobalSiteTitle(st.siteTitle)
      if (typeof st.ttsEnabled === 'boolean') setTtsEnabled(st.ttsEnabled)
    }
    es.addEventListener('overlay_status', (e) => {
      try {
        sync(JSON.parse(e.data))
      } catch {}
    })
    es.addEventListener('heartbeat', (e) => {
      try {
        sync(JSON.parse(e.data))
      } catch {}
    })
    return () => es.close()
  }, [applyTheme, setGlobalSiteTitle])

  const donateEnabled = Boolean(overlayStatus.donateEnabled)

  const handleThemeChange = async (
    nextFlavor: CatppuccinFlavor,
    nextAccent: CatppuccinAccent,
  ) => {
    setFlavor(nextFlavor)
    setAccent(nextAccent)
    applyTheme(nextFlavor, nextAccent)
    await fetch('/api/manage/theme', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flavor: nextFlavor, accent: nextAccent }),
    }).catch(() => {})
  }

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingHeader(true)
    setHeaderMsg(T('dash_saving'))
    try {
      const res = await fetch('/api/manage/header', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteTitle, headerTitle, headerSubtitle }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setGlobalSiteTitle(d.siteTitle || '')
      setHeaderMsg(T('dash_saved'))
      setTimeout(() => setHeaderMsg(''), 3000)
    } catch (err: any) {
      setHeaderMsg(`Error: ${err.message}`)
    } finally {
      setSavingHeader(false)
    }
  }

  const handleToggleDonate = async () => {
    try {
      const res = await fetch('/api/manage/donate', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const d = await readJson(res)
      if (res.ok && d.ok && d.overlayStatus) setOverlayStatus(d.overlayStatus)
    } catch {}
  }

  const handleToggleTts = async () => {
    try {
      const res = await fetch('/api/manage/tts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !ttsEnabled }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      if (typeof d.enabled === 'boolean') setTtsEnabled(d.enabled)
      if (d.overlayStatus) setOverlayStatus(d.overlayStatus)
    } catch (err: any) {
      setTtsMsg(`Error: ${err.message}`)
    }
  }

  const handleSaveTts = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingTts(true)
    setTtsMsg(T('dash_saving'))
    try {
      const res = await fetch('/api/manage/tts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: ttsProvider,
          voice: ttsVoice,
          rate: ttsRate,
          pitch: ttsPitch,
          externalUrl: ttsExternalUrl,
          externalVoice: ttsExternalVoice,
          externalSpeed: Number(ttsExternalSpeed) || 1,
          ...(ttsExternalToken.trim()
            ? { externalToken: ttsExternalToken.trim() }
            : {}),
          ...(clearExternalToken ? { clearExternalToken: true } : {}),
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setHasExternalToken(Boolean(d.hasExternalToken))
      setTtsExternalToken('')
      setClearExternalToken(false)
      setTtsMsg(T('dash_saved'))
      setTimeout(() => setTtsMsg(''), 3000)
    } catch (err: any) {
      setTtsMsg(`Error: ${err.message}`)
    } finally {
      setSavingTts(false)
    }
  }

  const handlePreviewTts = async () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (previewBlobUrlRef.current) {
      URL.revokeObjectURL(previewBlobUrlRef.current)
      previewBlobUrlRef.current = null
    }
    setPreviewState('loading')
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: T('tts_sample'),
          provider: ttsProvider,
          voice: ttsVoice,
          rate: ttsRate,
          pitch: ttsPitch,
          externalUrl: ttsExternalUrl,
          ...(ttsExternalToken.trim()
            ? { externalToken: ttsExternalToken.trim() }
            : {}),
          externalVoice: ttsExternalVoice,
          externalSpeed: Number(ttsExternalSpeed) || 1,
        }),
      })
      if (!res.ok) {
        const errText = (await res.text().catch(() => '')).trim()
        setTtsMsg(errText || T('dash_preview_failed'))
        setPreviewState('idle')
        return
      }
      const blobUrl = URL.createObjectURL(await res.blob())
      previewBlobUrlRef.current = blobUrl
      const audio = new Audio(blobUrl)
      audioRef.current = audio
      const cleanupBlob = () => {
        if (previewBlobUrlRef.current === blobUrl) {
          URL.revokeObjectURL(blobUrl)
          previewBlobUrlRef.current = null
        }
      }
      audio.onended = () => {
        cleanupBlob()
        setPreviewState('idle')
      }
      audio.onerror = () => {
        cleanupBlob()
        setTtsMsg(T('dash_preview_failed'))
        setPreviewState('idle')
      }
      await audio.play()
      setPreviewState('playing')
    } catch (err: any) {
      setTtsMsg(`Error: ${err.message}`)
      setPreviewState('idle')
    }
  }

  const handleToggleFilter = async () => {
    const next = !filterEnabled
    try {
      const res = await fetch('/api/manage/filter', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setFilterEnabled(Boolean(d.enabled))
      setFilterMsg(
        d.enabled ? T('dash_filter_enabled') : T('dash_filter_disabled'),
      )
      setTimeout(() => setFilterMsg(''), 3000)
    } catch (err: any) {
      setFilterMsg(`Error: ${err.message}`)
    }
  }

  const handleSaveFilter = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingFilter(true)
    setFilterMsg(T('dash_saving'))
    try {
      const res = await fetch('/api/manage/filter', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: filterAction,
          words: filterWords,
          enabled: filterEnabled,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setFilterMsg(T('dash_saved'))
      setTimeout(() => setFilterMsg(''), 3000)
    } catch (err: any) {
      setFilterMsg(`Error: ${err.message}`)
    } finally {
      setSavingFilter(false)
    }
  }

  const handleSaveSlip = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSlip(true)
    setSlipMsg(T('dash_saving'))
    try {
      const res = await fetch('/api/manage/slip', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: slipProvider,
          ...(slipApiKey.trim() ? { apiKey: slipApiKey.trim() } : {}),
          ...(clearSlipApiKey ? { clearApiKey: true } : {}),
          branchId: slipBranchId,
          customBankUrl: slipCustomBankUrl,
          customTrueMoneyUrl: slipCustomTrueMoneyUrl,
          customHeader: slipCustomHeader,
          customField: slipCustomField,
        }),
      })
      const d = await readJson(res)
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setHasSlipApiKey(Boolean(d.hasApiKey))
      setHasSlipEnvFallback(Boolean(d.hasEnvFallback))
      setSlipApiKey('')
      setClearSlipApiKey(false)
      setSlipMsg(T('dash_saved'))
      setTimeout(() => setSlipMsg(''), 3000)
    } catch (err: any) {
      setSlipMsg(`Error: ${err.message}`)
    } finally {
      setSavingSlip(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
      <AdminNav
        active="config"
        lang={lang}
        overlayStatus={overlayStatus}
        openOverlayHref="/overlay"
        permissions={data.permissions}
        sessionTimeoutMs={data.sessionTimeoutMs}
      />

      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[2rem] font-bold leading-tight text-primary">
          {T('cfg_title')}
        </h1>
        <button
          type="button"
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
      </div>
      <p className="mb-6 border-b border-ctp-surface1 pb-4 text-sm text-ctp-subtext0">
        {T('cfg_subtitle')}
      </p>

      <div className="space-y-6">
        <section className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
          <h2 className="text-lg font-semibold text-primary">
            {T('cfg_header_title')}
          </h2>
          <p className="mb-4 text-xs text-ctp-subtext0">
            {T('cfg_header_subtitle')}
          </p>
          <form onSubmit={handleSaveHeader} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('cfg_site_title_label')}
                </label>
                <input
                  type="text"
                  value={siteTitle}
                  onChange={(e) => setSiteTitle(e.target.value)}
                  placeholder={T('cfg_site_title_placeholder')}
                  maxLength={80}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('cfg_header_h1_label')}
                </label>
                <input
                  type="text"
                  value={headerTitle}
                  onChange={(e) => setHeaderTitle(e.target.value)}
                  placeholder={T('cfg_header_h1_placeholder')}
                  maxLength={80}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('cfg_header_sub_label')}
              </label>
              <input
                type="text"
                value={headerSubtitle}
                onChange={(e) => setHeaderSubtitle(e.target.value)}
                placeholder={T('cfg_header_sub_placeholder')}
                maxLength={200}
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingHeader}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
              >
                {T('dash_save_settings')}
              </button>
              {headerMsg && (
                <span className="font-mono text-xs text-success">
                  {headerMsg}
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
          <h2 className="text-lg font-semibold text-primary">
            {T('cfg_theme_title')}
          </h2>
          <p className="mb-4 text-xs text-ctp-subtext0">
            {T('cfg_theme_subtitle')}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('cfg_flavor_label')}
              </label>
              <select
                aria-label="Catppuccin Flavor"
                value={flavor}
                onChange={(e) =>
                  handleThemeChange(e.target.value as CatppuccinFlavor, accent)
                }
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              >
                {CATPPUCCIN_FLAVORS.map((f) => (
                  <option key={f} value={f}>
                    {FLAVOR_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('cfg_accent_label')}
              </label>
              <select
                aria-label="Catppuccin Accent"
                value={accent}
                onChange={(e) =>
                  handleThemeChange(flavor, e.target.value as CatppuccinAccent)
                }
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              >
                {CATPPUCCIN_ACCENTS.map((a) => (
                  <option key={a} value={a}>
                    {a.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
          <h2 className="text-lg font-semibold text-primary">
            {T('cfg_slip_title')}
          </h2>
          <p className="mb-4 text-xs text-ctp-subtext0">
            {T('cfg_slip_subtitle')}
          </p>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-ctp-surface0/60 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-ctp-crust">
                {T('cfg_slip_recommended_badge')}
              </span>
              <span className="text-text">{T('cfg_slip_recommend_desc')}</span>
            </div>
            <a
              href="https://slip2sure.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono font-semibold text-primary underline hover:opacity-80"
            >
              https://slip2sure.com ↗
            </a>
          </div>
          <form onSubmit={handleSaveSlip} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('cfg_slip_provider_label')}
                </label>
                <select
                  value={slipProvider}
                  onChange={(e) =>
                    setSlipProvider(e.target.value as SlipProvider)
                  }
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                >
                  <option value="slip2sure">
                    {T('cfg_slip_provider_slip2sure')}
                  </option>
                  <option value="easyslip">
                    {T('cfg_slip_provider_easyslip')}
                  </option>
                  <option value="slipok">
                    {T('cfg_slip_provider_slipok')}
                  </option>
                  <option value="thunder">
                    {T('cfg_slip_provider_thunder')}
                  </option>
                  <option value="custom">
                    {T('cfg_slip_provider_custom')}
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {slipProvider === 'custom'
                    ? T('cfg_slip_api_key_optional_label')
                    : T('cfg_slip_api_key_label')}
                </label>
                <input
                  type="password"
                  value={slipApiKey}
                  onChange={(e) => {
                    setSlipApiKey(e.target.value)
                    if (e.target.value) setClearSlipApiKey(false)
                  }}
                  placeholder={
                    hasSlipApiKey && !clearSlipApiKey
                      ? T('cfg_slip_key_saved')
                      : hasSlipEnvFallback && slipProvider === 'slip2sure'
                        ? T('cfg_slip_key_env_fallback')
                        : T('cfg_slip_key_placeholder')
                  }
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
                {hasSlipApiKey && (
                  <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-ctp-subtext0">
                    <input
                      type="checkbox"
                      checked={clearSlipApiKey}
                      onChange={(e) => setClearSlipApiKey(e.target.checked)}
                    />
                    <span>{T('cfg_slip_key_clear')}</span>
                  </label>
                )}
              </div>
            </div>

            {slipProvider === 'slipok' && (
              <div className="space-y-2">
                <div className="sm:max-w-xs">
                  <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                    {T('cfg_slip_branch_label')}
                  </label>
                  <input
                    type="text"
                    value={slipBranchId}
                    onChange={(e) => setSlipBranchId(e.target.value)}
                    placeholder="12345"
                    className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                  />
                </div>
                <p className="font-mono text-xs text-ctp-subtext0">
                  {T('cfg_slip_slipok_hint')}
                </p>
              </div>
            )}

            {slipProvider === 'custom' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('cfg_slip_custom_bank_url_label')}
                    </label>
                    <input
                      type="url"
                      value={slipCustomBankUrl}
                      onChange={(e) => setSlipCustomBankUrl(e.target.value)}
                      placeholder="https://api.example.com/verify/bank"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('cfg_slip_custom_tm_url_label')}
                    </label>
                    <input
                      type="url"
                      value={slipCustomTrueMoneyUrl}
                      onChange={(e) =>
                        setSlipCustomTrueMoneyUrl(e.target.value)
                      }
                      placeholder="https://api.example.com/verify/truemoney"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('cfg_slip_custom_header_label')}
                    </label>
                    <input
                      type="text"
                      value={slipCustomHeader}
                      onChange={(e) => setSlipCustomHeader(e.target.value)}
                      placeholder="x-api-key"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('cfg_slip_custom_field_label')}
                    </label>
                    <input
                      type="text"
                      value={slipCustomField}
                      onChange={(e) => setSlipCustomField(e.target.value)}
                      placeholder="image"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                </div>
                <p className="font-mono text-xs text-ctp-subtext0">
                  {T('cfg_slip_custom_hint')}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingSlip}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
              >
                {T('dash_save_settings')}
              </button>
              {slipMsg && (
                <span className="font-mono text-xs text-success">
                  {slipMsg}
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-primary">
                {T('dash_tts_options_summary')}
              </h2>
              <p className="text-xs text-ctp-subtext0">
                {T('dash_tts_options_subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleTts}
              className="rounded-sm border border-primary bg-primary px-3.5 py-1.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {ttsEnabled
                ? T('dash_toggle_tts_mute')
                : T('dash_toggle_tts_unmute')}
            </button>
          </div>

          <form onSubmit={handleSaveTts} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('dash_tts_provider_label')}
              </label>
              <select
                value={ttsProvider}
                onChange={(e) =>
                  setTtsProvider(
                    e.target.value === 'external' ? 'external' : 'edge',
                  )
                }
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text sm:max-w-xs"
              >
                <option value="edge">{T('dash_tts_provider_edge')}</option>
                <option value="external">
                  {T('dash_tts_provider_external')}
                </option>
              </select>
            </div>

            {ttsProvider === 'edge' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                    {T('dash_voice_label')}
                  </label>
                  <select
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                  >
                    <option value="th-TH-NiwatNeural">
                      Thai - Niwat (Male)
                    </option>
                    <option value="th-TH-PremwadeeNeural">
                      Thai - Premwadee (Female)
                    </option>
                    <option value="en-US-AriaNeural">
                      English (US) - Aria (Female)
                    </option>
                    <option value="en-US-GuyNeural">
                      English (US) - Guy (Male)
                    </option>
                    <option value="en-US-JennyNeural">
                      English (US) - Jenny (Female)
                    </option>
                    <option value="ja-JP-NanamiNeural">
                      Japanese - Nanami (Female)
                    </option>
                    <option value="ja-JP-KeitaNeural">
                      Japanese - Keita (Male)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                    {T('dash_speed_label')}
                  </label>
                  <select
                    value={ttsRate}
                    onChange={(e) => setTtsRate(e.target.value)}
                    className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                  >
                    <option value="-20%">{T('dash_rate_m20')}</option>
                    <option value="-10%">{T('dash_rate_m10')}</option>
                    <option value="+0%">{T('dash_rate_0')}</option>
                    <option value="+10%">{T('dash_rate_p10')}</option>
                    <option value="+20%">{T('dash_rate_p20')}</option>
                    <option value="+30%">{T('dash_rate_p30')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                    {T('dash_pitch_label')}
                  </label>
                  <select
                    value={ttsPitch}
                    onChange={(e) => setTtsPitch(e.target.value)}
                    className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                  >
                    <option value="-10Hz">{T('dash_pitch_m10')}</option>
                    <option value="-5Hz">{T('dash_pitch_m5')}</option>
                    <option value="+0Hz">{T('dash_pitch_0')}</option>
                    <option value="+5Hz">{T('dash_pitch_p5')}</option>
                    <option value="+10Hz">{T('dash_pitch_p10')}</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('dash_tts_ext_url_label')}
                    </label>
                    <input
                      type="url"
                      value={ttsExternalUrl}
                      onChange={(e) => setTtsExternalUrl(e.target.value)}
                      placeholder="http://localhost:8000/api/tts"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('dash_tts_ext_token_label')}
                    </label>
                    <input
                      type="password"
                      value={ttsExternalToken}
                      onChange={(e) => {
                        setTtsExternalToken(e.target.value)
                        if (e.target.value) setClearExternalToken(false)
                      }}
                      placeholder={
                        hasExternalToken && !clearExternalToken
                          ? T('dash_tts_ext_token_saved')
                          : 'Bearer token'
                      }
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                    {hasExternalToken && (
                      <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-ctp-subtext0">
                        <input
                          type="checkbox"
                          checked={clearExternalToken}
                          onChange={(e) =>
                            setClearExternalToken(e.target.checked)
                          }
                        />
                        <span>{T('dash_tts_ext_token_clear')}</span>
                      </label>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('dash_tts_ext_voice_label')}
                    </label>
                    <input
                      type="text"
                      value={ttsExternalVoice}
                      onChange={(e) => setTtsExternalVoice(e.target.value)}
                      placeholder="m_young_clear"
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                      {T('dash_tts_ext_speed_label')}
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.25"
                      max="4"
                      value={ttsExternalSpeed}
                      onChange={(e) => setTtsExternalSpeed(e.target.value)}
                      className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                    />
                  </div>
                </div>
                <p className="font-mono text-xs text-ctp-subtext0">
                  {T('dash_tts_ext_hint')}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingTts}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
              >
                {T('dash_save_settings')}
              </button>
              <button
                type="button"
                disabled={previewState === 'loading'}
                onClick={handlePreviewTts}
                className="rounded-md border border-ctp-surface2 bg-ctp-surface0 px-4 py-2 text-xs font-semibold text-text hover:bg-ctp-surface1 cursor-pointer"
              >
                {previewState === 'loading'
                  ? T('dash_loading')
                  : previewState === 'playing'
                    ? T('dash_playing')
                    : T('dash_test_audio')}
              </button>
              {ttsMsg && (
                <span className="font-mono text-xs text-success">{ttsMsg}</span>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-primary">
                {T('dash_filter_summary')}
              </h2>
              <p className="text-xs text-ctp-subtext0">
                {T('dash_filter_subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleFilter}
              className="rounded-sm border border-primary bg-primary px-3.5 py-1.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {filterEnabled
                ? T('dash_filter_enabled')
                : T('dash_filter_disabled')}
            </button>
          </div>

          <form onSubmit={handleSaveFilter} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('dash_filter_action_label')}
                </label>
                <select
                  value={filterAction}
                  onChange={(e) =>
                    setFilterAction(e.target.value as 'censor' | 'mute')
                  }
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                >
                  <option value="censor">
                    {T('dash_filter_action_censor')}
                  </option>
                  <option value="mute">{T('dash_filter_action_mute')}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                  {T('dash_filter_words_label')}
                </label>
                <input
                  type="text"
                  value={filterWords}
                  onChange={(e) => setFilterWords(e.target.value)}
                  placeholder={T('placeholder_badwords')}
                  className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingFilter}
                className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
              >
                {T('dash_save_filter')}
              </button>
              {filterMsg && (
                <span className="font-mono text-xs text-success">
                  {filterMsg}
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-md border border-primary/40 bg-ctp-crust p-4">
          <div className="mb-3 text-xs font-semibold text-ctp-lavender">
            {T('dash_overlay_settings_summary')}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/overlay/control"
              className="rounded-sm border border-ctp-surface2 bg-neutral px-3 py-1.5 font-mono text-xs text-text hover:border-primary hover:text-primary"
            >
              {T('dash_tab_overview')}
            </Link>
            <Link
              to="/overlay/control/alert"
              className="rounded-sm border border-primary/60 bg-neutral px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary hover:text-ctp-crust"
            >
              {T('dash_tab_alert')}
            </Link>
            <Link
              to="/overlay/control/leaderboard"
              className="rounded-sm border border-primary/60 bg-neutral px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary hover:text-ctp-crust"
            >
              {T('dash_tab_leaderboard')}
            </Link>
            <Link
              to="/overlay/control/countdown"
              className="rounded-sm border border-primary/60 bg-neutral px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary hover:text-ctp-crust"
            >
              {T('dash_tab_countdown')}
            </Link>
            <Link
              to="/overlay/control/subathon"
              className="rounded-sm border border-primary/60 bg-neutral px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary hover:text-ctp-crust"
            >
              {T('dash_tab_subathon')}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
