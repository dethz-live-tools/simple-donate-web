import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppContext } from '../../components/AppProvider'
import { formatHumanDuration, formatTimerHms } from '../../lib/format'
import { readJson } from '../../lib/json'
import type { SubathonState } from '../../server/db/queries'
import { getSubathonOverlayData } from '../../server/loaders/pages'

const isTransparent = (s: Record<string, unknown>) =>
  s.transparent === '1' ||
  s.transparent === 'true' ||
  s.transparent === true ||
  s.bg === 'transparent'

const GRACE_SECS = 180

export const Route = createFileRoute('/overlay/subathon')({
  validateSearch: (search: Record<string, unknown>) => ({
    transparent: isTransparent(search),
  }),
  loader: () => getSubathonOverlayData(),
  component: SubathonOverlayPage,
})

function SubathonOverlayPage() {
  const { initialState } = Route.useLoaderData()
  const search = Route.useSearch()
  const { applyTheme } = useAppContext()

  const [state, setState] = useState<SubathonState>(
    initialState ?? {
      title: 'SUBATHON',
      endMsg: 'TIME UP',
      initialSeconds: 600,
      remainingSeconds: 600,
      targetEpoch: 0,
      isRunning: true,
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
  const [transparent, setTransparent] = useState(search.transparent)
  const [pulse, setPulse] = useState(false)
  const [addedBanner, setAddedBanner] = useState('')

  const seenIdsRef = useRef<Set<string>>(new Set())
  const lastSeenRef = useRef<number>(Date.now())
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const triggerPopup = useCallback((text: string) => {
    setPulse(false)
    requestAnimationFrame(() => setPulse(true))
    setTimeout(() => setPulse(false), 850)
    setAddedBanner(text)
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current)
    addedTimerRef.current = setTimeout(() => setAddedBanner(''), 4500)
  }, [])

  const syncFromDb = useCallback(async () => {
    try {
      const r = await fetch('/api/events/subathon')
      const d = await readJson(r)
      if (d.ok && d.state) setState(d.state)
    } catch {}
  }, [])

  useEffect(() => {
    document.body.classList.toggle('overlay-transparent', transparent)
  }, [transparent])

  useEffect(() => {
    const tickTimer = setInterval(() => {
      setState((prev) => {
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

    const syncTimer = setInterval(syncFromDb, 5000)
    return () => {
      clearInterval(tickTimer)
      clearInterval(syncTimer)
    }
  }, [syncFromDb])

  useEffect(() => {
    const handleDonateEvent = (d: any) => {
      if (!d || (d.id && seenIdsRef.current.has(d.id))) return
      if (d.id) seenIdsRef.current.add(d.id)
      if (d.createdAt)
        lastSeenRef.current = Math.max(
          lastSeenRef.current,
          Number(d.createdAt) || Date.now(),
        )
      const amt = Number(d.amount) || 0
      const donor = String(d.donor || 'ANONYMOUS').trim() || 'ANONYMOUS'
      setState((prev) => {
        if (prev.isEnded && !prev.isGracePeriod && prev.remainingSeconds <= 0)
          return prev
        const steps = Math.floor(amt / Math.max(0.01, prev.rateCoins))
        if (steps <= 0) return prev
        const addedSecs = Math.round(steps * prev.rateSeconds)
        if (addedSecs <= 0) return prev
        triggerPopup(
          `+${formatHumanDuration(addedSecs)} // ${donor} (+${amt.toLocaleString()} COINS)`,
        )
        const maxCapSecs = Math.max(1, prev.maxHours) * 3600
        const baseRem = prev.isGracePeriod ? 0 : prev.remainingSeconds
        const nextRem = Math.min(maxCapSecs, baseRem + addedSecs)
        const shouldRun =
          nextRem > 0 && (!prev.tiktokAutoSync || Boolean(prev.tiktokIsLive))
        return {
          ...prev,
          remainingSeconds: nextRem,
          totalAddedSecs: prev.totalAddedSecs + addedSecs,
          totalDonations: prev.totalDonations + amt,
          isRunning: shouldRun,
          isGracePeriod: false,
          isEnded: false,
          graceRemainingSeconds: GRACE_SECS,
          targetEpoch: shouldRun ? Date.now() + nextRem * 1000 : 0,
        }
      })
      syncFromDb()
    }

    const es = new EventSource('/api/events/overlay')
    es.addEventListener('donate', (e) => {
      try {
        handleDonateEvent(JSON.parse(e.data))
      } catch {}
    })
    es.addEventListener('control', (e) => {
      try {
        const cmd = JSON.parse(e.data)
        if (cmd.action === 'reload') {
          window.location.reload()
        } else if (cmd.action === 'countdown' || cmd.action === 'subathon') {
          if (cmd.mode && cmd.mode !== 'subathon') return
          if (typeof cmd.transparent === 'boolean')
            setTransparent(cmd.transparent)
          if (cmd.cmd === 'bg' || cmd.cmd === 'gift_ignored') return
          if (
            cmd.cmd === 'gift' &&
            cmd.gift &&
            Number(cmd.gift.addedSecs) > 0
          ) {
            const g = cmd.gift
            const giftTag = g.giftName ? ` [${g.giftName}]` : ''
            triggerPopup(
              `+${formatHumanDuration(Number(g.addedSecs))} // ${g.donor || 'TIKTOK'}${giftTag} (+${Number(g.coins || 0).toLocaleString()} COINS)`,
            )
          }
          if (cmd.subathonState) {
            setState(cmd.subathonState)
            return
          }
          syncFromDb()
        } else if (
          cmd.action === 'bg' &&
          typeof cmd.transparent === 'boolean'
        ) {
          setTransparent(cmd.transparent)
        } else if (cmd.action === 'theme') {
          applyTheme(cmd.flavor, cmd.accent)
        }
      } catch {}
    })

    const pollTimer = setInterval(async () => {
      try {
        const r = await fetch(
          `/api/events/poll?client=overlay&since=${lastSeenRef.current}`,
        )
        const d = await readJson(r)
        if (Array.isArray(d.items)) d.items.forEach(handleDonateEvent)
      } catch {}
    }, 2000)

    return () => {
      es.close()
      clearInterval(pollTimer)
    }
  }, [applyTheme, syncFromDb, triggerPopup])

  const isGrace =
    state.remainingSeconds <= 0 &&
    Boolean(state.isGracePeriod) &&
    (state.graceRemainingSeconds ?? 0) > 0
  const isEnded = state.remainingSeconds <= 0 && !isGrace
  const displayTime = isGrace
    ? formatTimerHms(state.graceRemainingSeconds ?? 0)
    : formatTimerHms(state.remainingSeconds)
  const statusText = isGrace
    ? 'TIME OUT // +3M GRACE TO DONATE'
    : isEnded
      ? state.endMsg
      : state.isRunning
        ? 'SUBATHON LIVE'
        : state.tiktokAutoSync && !state.tiktokIsLive
          ? 'HOLD // WAITING FOR TIKTOK LIVE'
          : 'HOLD // PAUSED'

  return (
    <div className="flex flex-col items-center pt-2">
      <div
        id="subathonBox"
        className={`min-w-[380px] rounded-md px-9 py-6 text-center ${pulse ? 'subathon-pulse' : ''} ${
          transparent
            ? 'border-transparent bg-transparent'
            : isEnded
              ? 'border-2 border-danger bg-neutral'
              : isGrace
                ? 'border-2 border-warning bg-neutral'
                : 'border-2 border-primary bg-neutral'
        }`}
      >
        <div className="mb-2.5 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-sm bg-warning px-4 py-1.5 text-lg font-bold uppercase tracking-wider text-ctp-crust">
            {state.rateCoins} COINS &rarr; +{state.rateSeconds} SEC
          </div>
        </div>
        <div
          className={`my-2 font-mono text-6xl font-bold tracking-wider tabular-nums ${
            isEnded ? 'text-danger' : isGrace ? 'text-warning' : 'text-text'
          }`}
        >
          {displayTime}
        </div>
        <div
          className={`font-mono text-xs uppercase tracking-widest ${isEnded || isGrace ? 'font-bold text-warning' : 'text-ctp-subtext0'}`}
        >
          {statusText}
        </div>
        <div className="mt-2 font-mono text-xs font-semibold uppercase tracking-wider text-ctp-subtext0 tabular-nums">
          ADDED: +{formatHumanDuration(state.totalAddedSecs)} // TOTAL:{' '}
          {Number(state.totalDonations || 0).toLocaleString()} COINS
        </div>
      </div>

      {addedBanner && (
        <div className="mt-2.5 rounded-sm border border-ctp-crust bg-success px-4 py-2 font-mono text-sm font-bold tracking-wide text-ctp-crust">
          {addedBanner}
        </div>
      )}
    </div>
  )
}
