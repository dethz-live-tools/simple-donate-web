export function formatDateKey(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ts))
}

export function formatTimeInTz(
  ts: number,
  timeZone: string,
  locale = 'th-TH',
): string {
  return new Date(ts).toLocaleTimeString(locale, { timeZone })
}

export function formatDateTimeInTz(
  ts: number,
  timeZone: string,
  locale = 'th-TH',
): string {
  return new Date(ts).toLocaleString(locale, { timeZone })
}

export function formatTimerHms(totalSecs: number): string {
  if (totalSecs <= 0) return '00:00:00'
  const h = Math.floor(totalSecs / 3600)
  const m = Math.floor((totalSecs % 3600) / 60)
  const s = totalSecs % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

export function formatHumanDuration(totalSecs: number): string {
  const h = Math.floor(totalSecs / 3600)
  const m = Math.floor((totalSecs % 3600) / 60)
  const s = totalSecs % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return m > 0 && s > 0 ? `${m}m ${s}s` : `${m}m`
  return `${s}s`
}
