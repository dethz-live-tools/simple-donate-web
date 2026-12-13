import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useAppContext } from '../../components/AppProvider'
import { formatTimerHms } from '../../lib/format'

const isTransparent = (s: Record<string, unknown>) =>
  s.transparent === '1' ||
  s.transparent === 'true' ||
  s.transparent === true ||
  s.bg === 'transparent'

export const Route = createFileRoute('/overlay/countdown')({
  validateSearch: (search: Record<string, unknown>) => ({
    title:
      typeof search.title === 'string' && search.title
        ? search.title
        : 'COUNTDOWN',
    minutes: search.minutes !== undefined ? Number(search.minutes) : 10,
    seconds: Number(search.seconds) || 0,
    target: typeof search.target === 'string' ? search.target : '',
    end: typeof search.end === 'string' && search.end ? search.end : 'TIME UP',
    transparent: isTransparent(search),
  }),
  component: CountdownOverlayPage,
})

function CountdownOverlayPage() {
  const search = Route.useSearch()
  const { applyTheme } = useAppContext()

  const initialDuration = Math.max(
    0,
    (Number(search.minutes) || 0) * 60 + (Number(search.seconds) || 0),
  )
  const [title, setTitle] = useState(search.title)
  const [endText, setEndText] = useState(search.end)
  const [transparent, setTransparent] = useState(search.transparent)
  const [remaining, setRemaining] = useState(
    initialDuration === 0 && !search.target ? 600 : initialDuration,
  )
  const [isRunning, setIsRunning] = useState(true)

  const initialSecsRef = useRef(
    initialDuration === 0 && !search.target ? 600 : initialDuration,
  )
  const targetEpochRef = useRef<number | null>(null)
  const runningRef = useRef(true)

  useEffect(() => {
    if (search.target) {
      const parsed = Number(search.target) || Date.parse(search.target)
      if (!Number.isNaN(parsed) && parsed > Date.now()) {
        targetEpochRef.current = parsed
        setRemaining(Math.max(0, Math.round((parsed - Date.now()) / 1000)))
      }
    }
  }, [search.target])

  useEffect(() => {
    document.body.classList.toggle('overlay-transparent', transparent)
  }, [transparent])

  useEffect(() => {
    const timer = setInterval(() => {
      if (!runningRef.current) return
      if (targetEpochRef.current) {
        const diff = Math.max(
          0,
          Math.round((targetEpochRef.current - Date.now()) / 1000),
        )
        setRemaining(diff)
        if (diff <= 0) {
          runningRef.current = false
          setIsRunning(false)
        }
      } else {
        setRemaining((prev) => {
          const next = Math.max(0, prev - 1)
          if (next <= 0) {
            runningRef.current = false
            setIsRunning(false)
          }
          return next
        })
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const es = new EventSource('/api/events/overlay')
    es.addEventListener('control', (e) => {
      try {
        const cmd = JSON.parse((e).data)
        if (cmd.action === 'reload') {
          window.location.reload()
        } else if (cmd.action === 'theme') {
          applyTheme(cmd.flavor, cmd.accent)
        } else if (cmd.action === 'countdown') {
          if (cmd.mode && cmd.mode !== 'countdown') return
          if (typeof cmd.transparent === 'boolean')
            setTransparent(cmd.transparent)
          const sub = cmd.cmd || 'set'
          if (sub === 'bg') return
          if (sub === 'set') {
            if (typeof cmd.minutes === 'number') {
              const secs = Math.max(0, cmd.minutes * 60 + (cmd.seconds || 0))
              initialSecsRef.current = secs
              targetEpochRef.current = null
              setRemaining(secs)
            }
            if (cmd.title) setTitle(cmd.title)
            if (cmd.endMsg) setEndText(cmd.endMsg)
            runningRef.current = true
            setIsRunning(true)
          } else if (sub === 'pause') {
            runningRef.current = false
            setIsRunning(false)
          } else if (sub === 'start' || sub === 'resume') {
            setRemaining((cur) => {
              if (cur > 0) {
                runningRef.current = true
                setIsRunning(true)
              }
              return cur
            })
          } else if (sub === 'reset') {
            targetEpochRef.current = null
            setRemaining(initialSecsRef.current)
            runningRef.current = true
            setIsRunning(true)
          } else if (sub === 'adjust') {
            const delta = Number(cmd.delta) || 0
            setRemaining((cur) => Math.max(0, cur + delta))
          }
        }
      } catch {}
    })
    return () => es.close()
  }, [applyTheme])

  const ended = remaining <= 0

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div
        id="countdownBox"
        className={`min-w-[360px] rounded-md px-9 py-6 text-center ${
          transparent
            ? 'border-transparent bg-transparent'
            : ended
              ? 'border-2 border-danger bg-neutral'
              : 'border-2 border-primary bg-neutral'
        }`}
      >
        <div className="mb-3 flex items-center justify-center gap-2.5">
          <span className="rounded-sm bg-ctp-sapphire px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ctp-crust">
            {ended ? 'ENDED' : isRunning ? 'LIVE' : 'HOLD'}
          </span>
          <span className="text-lg font-bold uppercase tracking-wider text-warning">
            {title}
          </span>
        </div>
        <div
          className={`my-2 font-mono text-6xl font-bold tracking-wider tabular-nums ${
            ended ? 'text-danger' : 'text-text'
          }`}
        >
          {formatTimerHms(remaining)}
        </div>
        <div
          className={`font-mono text-xs uppercase tracking-widest ${ended ? 'font-bold text-warning' : 'text-ctp-subtext0'}`}
        >
          {ended ? endText : isRunning ? 'COUNTING DOWN' : 'PAUSED'}
        </div>
      </div>
    </div>
  )
}
