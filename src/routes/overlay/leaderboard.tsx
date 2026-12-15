import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { useAppContext } from '../../components/AppProvider'
import { readJson } from '../../lib/json'
import type { LeaderboardEntry } from '../../server/db/queries'
import { getLeaderboardOverlayData } from '../../server/loaders/pages'

const isTransparent = (s: Record<string, unknown>) =>
  s.transparent === '1' ||
  s.transparent === 'true' ||
  s.transparent === true ||
  s.bg === 'transparent'

export const Route = createFileRoute('/overlay/leaderboard')({
  validateSearch: (search: Record<string, unknown>) => {
    const rawLimit = Number(search.limit)
    return {
      limit:
        Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50, rawLimit) : 5,
      title:
        typeof search.title === 'string' && search.title
          ? search.title
          : 'TOP DONORS',
      transparent: isTransparent(search),
    }
  },
  loaderDeps: ({ search }) => ({ limit: search.limit }),
  loader: ({ deps }) =>
    getLeaderboardOverlayData({ data: { limit: deps.limit } }),
  component: LeaderboardOverlayPage,
})

function LeaderboardOverlayPage() {
  const loaderData = Route.useLoaderData()
  const search = Route.useSearch()
  const { applyTheme } = useAppContext()

  const [items, setItems] = useState<LeaderboardEntry[]>(loaderData.items)
  const [limit, setLimit] = useState(search.limit)
  const [title, setTitle] = useState(search.title)
  const [transparent, setTransparent] = useState(search.transparent)

  const refresh = useCallback(async (targetLimit: number) => {
    try {
      const r = await fetch(`/api/events/leaderboard?limit=${targetLimit}`)
      const d = await readJson(r)
      if (d.ok && Array.isArray(d.items)) setItems(d.items)
    } catch {}
  }, [])

  useEffect(() => {
    document.body.classList.toggle('overlay-transparent', transparent)
  }, [transparent])

  useEffect(() => {
    const es = new EventSource('/api/events/overlay')
    es.addEventListener('donate', () => refresh(limit))
    es.addEventListener('control', (e) => {
      try {
        const cmd = JSON.parse(e.data)
        if (cmd.action === 'reload') {
          window.location.reload()
        } else if (cmd.action === 'leaderboard') {
          if (typeof cmd.transparent === 'boolean')
            setTransparent(cmd.transparent)
          if (cmd.title) setTitle(cmd.title)
          const nextLimit =
            typeof cmd.limit === 'number' && cmd.limit > 0
              ? Math.max(1, Math.min(50, cmd.limit))
              : limit
          if (nextLimit !== limit) setLimit(nextLimit)
          refresh(nextLimit)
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
    const timer = setInterval(() => refresh(limit), 5000)
    return () => {
      es.close()
      clearInterval(timer)
    }
  }, [applyTheme, limit, refresh])

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div
        id="leaderboardBox"
        className={`w-full min-w-[360px] max-w-[460px] rounded-md p-5 ${
          transparent
            ? 'border-transparent bg-transparent'
            : 'border-2 border-ctp-lavender bg-neutral'
        }`}
      >
        <div
          className={`mb-3 flex items-center gap-3 pb-2 ${
            transparent
              ? 'border-b border-transparent'
              : 'border-b border-ctp-surface1'
          }`}
        >
          <span className="rounded-sm bg-primary px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ctp-crust">
            TOP
          </span>
          <span className="text-xl font-bold uppercase tracking-wide text-warning">
            {title}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {items.length === 0 ? (
            <div className="p-4 text-center font-mono text-xs text-ctp-subtext0">
              NO DONATIONS YET
            </div>
          ) : (
            items.map((item, idx) => {
              const rank = idx + 1
              const rankClass =
                rank === 1
                  ? 'bg-warning text-ctp-crust font-bold'
                  : rank === 2
                    ? 'bg-ctp-lavender text-ctp-crust font-bold'
                    : rank === 3
                      ? 'bg-ctp-peach text-ctp-crust font-bold'
                      : 'bg-ctp-surface1 text-ctp-subtext0'
              return (
                <div
                  key={`${item.donor}-${rank}`}
                  className={`flex items-center justify-between gap-3 rounded-sm px-3 py-2 ${
                    transparent
                      ? 'border-transparent bg-transparent'
                      : 'border border-ctp-surface1 bg-ctp-crust'
                  }`}
                >
                  <div
                    className={`min-w-9 rounded-sm px-2 py-0.5 text-center font-mono text-xs ${rankClass}`}
                  >
                    #{rank}
                  </div>
                  <div className="flex-1 truncate font-mono text-sm font-semibold text-text">
                    {item.donor}
                  </div>
                  <div className="font-mono text-sm font-bold whitespace-nowrap tabular-nums text-success">
                    {item.total.toLocaleString()} THB
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
