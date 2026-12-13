import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { AdminNav } from '../../components/AdminNav'
import { useAppContext } from '../../components/AppProvider'
import { t  } from '../../i18n'
import type {I18nKey} from '../../i18n';
import { formatDateTimeInTz } from '../../lib/format'
import {
  DEFAULT_DISCORD_PERMISSIONS,
  DISCORD_PERMISSIONS
  
} from '../../lib/permissions'
import type {DiscordPermission} from '../../lib/permissions';
import type { DiscordWhitelistEntry } from '../../server/db/queries'
import { getAccessPageData } from '../../server/loaders/pages'

export const Route = createFileRoute('/dashboard/access')({
  loader: () => getAccessPageData(),
  component: AccessPage,
})

const PERM_KEY_MAP: Record<DiscordPermission, I18nKey> = {
  dashboard: 'access_perm_dashboard',
  controls: 'access_perm_controls',
  config: 'access_perm_config',
  access: 'access_perm_access',
}

function AccessPage() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()
  const T = (k: I18nKey, vars?: Record<string, string | number>) =>
    t(lang, k, vars)

  const [envIds, setEnvIds] = useState<string[]>(data.envIds)
  const [items, setItems] = useState<DiscordWhitelistEntry[]>(data.items)
  const [discordId, setDiscordId] = useState('')
  const [username, setUsername] = useState('')
  const [note, setNote] = useState('')
  const [newPerms, setNewPerms] = useState<DiscordPermission[]>([
    'dashboard',
    'controls',
    'config',
  ])
  const [adding, setAdding] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  )
  const [busyId, setBusyId] = useState<string | null>(null)

  const toggleNewPerm = (perm: DiscordPermission) => {
    setNewPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    )
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanId = discordId.trim()
    if (!/^\d{15,22}$/.test(cleanId)) {
      setStatus({ ok: false, text: T('access_invalid_id') })
      return
    }
    setAdding(true)
    try {
      const res = await fetch('/api/manage/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discordId: cleanId,
          username: username.trim() || undefined,
          note: note.trim(),
          permissions: newPerms,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setItems(d.items)
      setEnvIds(d.envIds)
      setDiscordId('')
      setUsername('')
      setNote('')
      setStatus({ ok: true, text: T('access_added_ok', { id: cleanId }) })
    } catch (err: any) {
      setStatus({ ok: false, text: `Error: ${err.message}` })
    } finally {
      setAdding(false)
    }
  }

  const handleRowPermChange = async (
    id: string,
    nextPerms: DiscordPermission[],
  ) => {
    setBusyId(id)
    try {
      const res = await fetch(`/api/manage/access/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: nextPerms }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setItems(d.items)
      setEnvIds(d.envIds)
      setStatus({ ok: true, text: T('access_updated_ok', { id }) })
    } catch (err: any) {
      setStatus({ ok: false, text: `Error: ${err.message}` })
    } finally {
      setBusyId(null)
    }
  }

  const handleRemove = async (id: string) => {
    setBusyId(id)
    try {
      const res = await fetch(`/api/manage/access/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.ok) throw new Error(d.error || `HTTP ${res.status}`)
      setItems(d.items)
      setEnvIds(d.envIds)
      setStatus({ ok: true, text: T('access_removed_ok', { id }) })
    } catch (err: any) {
      setStatus({ ok: false, text: `Error: ${err.message}` })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
      <AdminNav
        active="access"
        lang={lang}
        overlayStatus={data.overlayStatus}
        openOverlayHref="/overlay"
        permissions={data.permissions}
        sessionTimeoutMs={data.sessionTimeoutMs}
      />

      <h1 className="text-[2rem] font-bold leading-tight text-primary">
        {T('access_title')}
      </h1>
      <p className="mt-1 mb-6 border-b border-ctp-surface1 pb-4 text-sm text-ctp-subtext0">
        {T('access_subtitle')}
      </p>

      {status && (
        <div
          className={`mb-4 rounded-md border bg-ctp-crust px-4 py-3 font-mono text-sm ${
            status.ok
              ? 'border-success text-success'
              : 'border-danger text-danger'
          }`}
        >
          {status.text}
        </div>
      )}

      <div className="mb-6 rounded-md border border-primary/40 bg-ctp-crust p-4">
        <div className="mb-2 text-xs font-semibold text-ctp-lavender">
          {T('access_env_label')}
        </div>
        {envIds.length === 0 ? (
          <div className="text-xs text-ctp-subtext0">
            {T('access_env_empty')}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {envIds.map((id) => (
              <span
                key={id}
                className="rounded-sm border border-warning/60 bg-neutral px-3 py-1 font-mono text-xs font-semibold text-warning"
              >
                {id} [{T('access_full_env')}]
              </span>
            ))}
          </div>
        )}
      </div>

      <section className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-6">
        <h2 className="mb-4 text-base font-semibold text-primary">
          {T('access_add_title')}
        </h2>
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('access_id_label')}
              </label>
              <input
                type="text"
                value={discordId}
                onChange={(e) => setDiscordId(e.target.value)}
                placeholder={T('access_id_placeholder')}
                pattern="[0-9]{15,22}"
                required
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('access_username_label')}
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={T('access_username_placeholder')}
                maxLength={80}
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('access_note_label')}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={T('access_note_placeholder')}
                maxLength={100}
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-ctp-lavender">
              {T('access_perms_label')}
            </div>
            <div className="flex flex-wrap gap-4">
              {DISCORD_PERMISSIONS.map((perm) => (
                <label
                  key={perm}
                  className="inline-flex cursor-pointer items-center gap-2 font-mono text-xs text-text"
                >
                  <input
                    type="checkbox"
                    checked={newPerms.includes(perm)}
                    onChange={() => toggleNewPerm(perm)}
                  />
                  <span>{T(PERM_KEY_MAP[perm])}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={adding}
            className="rounded-md border border-primary bg-primary px-5 py-2.5 text-sm font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
          >
            {adding ? T('access_adding_btn') : T('access_add_btn')}
          </button>
        </form>
      </section>

      <div className="overflow-x-auto rounded-md border border-ctp-surface2 bg-neutral">
        <div className="border-b border-ctp-surface2 bg-ctp-crust px-4 py-3 text-xs font-semibold text-ctp-lavender">
          {T('access_db_title')}
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-ctp-crust text-left font-mono text-xs text-primary">
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_id')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_username')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_note')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_perms')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_source')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_created')}
              </th>
              <th className="border-b border-ctp-surface2 p-3">
                {T('access_th_action')}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center font-mono text-xs text-ctp-subtext0"
                >
                  {T('access_empty_db')}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isEnv = envIds.includes(item.discordId)
                const perms: DiscordPermission[] = Array.isArray(
                  item.permissions,
                )
                  ? item.permissions
                  : DEFAULT_DISCORD_PERMISSIONS
                const isBusy = busyId === item.discordId
                return (
                  <tr
                    key={item.discordId}
                    className="border-b border-ctp-surface1 hover:bg-ctp-surface0/60"
                  >
                    <td className="p-3 font-mono font-semibold tabular-nums text-text">
                      {item.discordId}
                    </td>
                    <td className="p-3 font-mono">
                      {item.username ? (
                        <strong className="text-primary">
                          {item.username}
                        </strong>
                      ) : (
                        <span className="text-xs text-ctp-subtext0">
                          {T('access_pending_login')}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-text">{item.note || '-'}</td>
                    <td className="p-3">
                      {isEnv ? (
                        <span className="rounded-sm border border-warning/60 bg-ctp-crust px-2 py-0.5 font-mono text-xs text-warning">
                          {T('access_full_env')}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          {DISCORD_PERMISSIONS.map((perm) => (
                            <label
                              key={perm}
                              className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs whitespace-nowrap text-text"
                            >
                              <input
                                type="checkbox"
                                disabled={isBusy}
                                checked={perms.includes(perm)}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? Array.from(new Set([...perms, perm]))
                                    : perms.filter((p) => p !== perm)
                                  handleRowPermChange(item.discordId, next)
                                }}
                              />
                              <span>{T(PERM_KEY_MAP[perm])}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-sm border bg-ctp-crust px-2 py-0.5 font-mono text-xs ${
                          isEnv
                            ? 'border-warning/60 text-warning'
                            : 'border-primary/50 text-primary'
                        }`}
                      >
                        {isEnv ? 'OWNER [ENV]' : 'DB'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-xs whitespace-nowrap text-ctp-subtext0">
                      {item.createdAt
                        ? formatDateTimeInTz(item.createdAt, data.timezone)
                        : '-'}
                    </td>
                    <td className="p-3">
                      {isEnv ? (
                        <span className="font-mono text-xs text-ctp-subtext0">
                          -
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRemove(item.discordId)}
                          className="rounded-sm border border-danger bg-danger px-3 py-1 font-mono text-xs font-semibold text-ctp-crust hover:bg-ctp-crust hover:text-danger cursor-pointer"
                        >
                          {T('access_remove_btn')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
