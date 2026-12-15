import { useMemo, useState } from 'react'
import { t  } from '../i18n'
import type {Locale} from '../i18n';
import type { DailyDonationSummary } from '../server/db/queries'

type MonthlyPoint = {
  month: string
  totalAmount: number
  count: number
}

export function MonthlyIncomeChart({
  dailyCounts,
  lang,
}: {
  dailyCounts: DailyDonationSummary[]
  lang: Locale
}) {
  const monthly = useMemo<MonthlyPoint[]>(() => {
    const map = new Map<string, MonthlyPoint>()
    for (const d of dailyCounts) {
      const month = String(d.date || '').slice(0, 7)
      if (!month) continue
      const cur = map.get(month)
      const amt = Number(d.totalAmount || 0)
      const cnt = Number(d.count || 0)
      if (cur) {
        cur.totalAmount += amt
        cur.count += cnt
      } else {
        map.set(month, { month, totalAmount: amt, count: cnt })
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    )
  }, [dailyCounts])

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const activePoint =
    monthly.length === 0
      ? null
      : monthly[
          selectedIdx !== null &&
          selectedIdx >= 0 &&
          selectedIdx < monthly.length
            ? selectedIdx
            : monthly.length - 1
        ]

  if (monthly.length === 0) {
    return (
      <div className="rounded-md border border-ctp-surface2 bg-ctp-crust p-6 text-center font-mono text-xs text-ctp-subtext0">
        {t(lang, 'dash_chart_empty')}
      </div>
    )
  }

  const width = 760
  const height = 220
  const padL = 64
  const padR = 24
  const padT = 18
  const padB = 34
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const maxVal = Math.max(100, ...monthly.map((m) => m.totalAmount))

  const coords = monthly.map((m, idx) => {
    const x =
      monthly.length === 1
        ? padL + innerW / 2
        : padL + (idx / (monthly.length - 1)) * innerW
    const y = padT + innerH - (m.totalAmount / maxVal) * innerH
    return { x, y, ...m }
  })

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div>
      <div className="rounded-md border border-ctp-surface2 bg-ctp-crust p-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t(lang, 'dash_chart_title')}
          className="block h-auto w-full overflow-visible"
        >
          {ticks.map((ratio) => {
            const y = padT + innerH - ratio * innerH
            const val = Math.round(maxVal * ratio)
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--color-ctp-surface1)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--color-ctp-subtext0)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {val.toLocaleString()}
                </text>
              </g>
            )
          })}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth="2.5"
              points={polylinePoints}
            />
          )}

          {coords.map((pt, idx) => {
            const isSelected = activePoint?.month === pt.month
            return (
              <g key={pt.month}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 6 : 4.5}
                  fill="var(--color-primary)"
                  stroke="var(--color-ctp-crust)"
                  strokeWidth="2"
                  tabIndex={0}
                  role="button"
                  aria-label={`${pt.month}: ${pt.totalAmount.toLocaleString()} THB`}
                  className="cursor-pointer outline-none focus-visible:stroke-text"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onFocus={() => setSelectedIdx(idx)}
                  onClick={() => setSelectedIdx(idx)}
                />
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fill="var(--color-ctp-subtext0)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {pt.month}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {activePoint && (
        <div
          aria-live="polite"
          className="mt-2 font-mono text-xs tabular-nums text-ctp-subtext0"
        >
          {activePoint.month} —{' '}
          {Number(activePoint.totalAmount || 0).toLocaleString()} THB (
          {t(lang, 'dash_chart_tx_unit', { count: activePoint.count })})
        </div>
      )}
    </div>
  )
}
