import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../../components/AppProvider'
import { ControlLayout, useControlBus } from '../../../components/ControlLayout'
import { t  } from '../../../i18n'
import type {I18nKey} from '../../../i18n';
import { safeAudioUrl } from '../../../lib/audio-url'
import { getControlPageData } from '../../../server/loaders/pages'

export const Route = createFileRoute('/overlay/control/music')({
  loader: () => getControlPageData({ data: {} }),
  component: MusicControlRoute,
})

type SongItem = { src: string; title: string; artist: string }

function MusicControlContent() {
  const { lang } = useAppContext()
  const { sendCommand, showStatus } = useControlBus()
  const T = (k: I18nKey) => t(lang, k)

  const [transparent, setTransparent] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')
  const [songUrl, setSongUrl] = useState('')
  const [songTitle, setSongTitle] = useState('')
  const [songArtist, setSongArtist] = useState('')
  const [autoPlay, setAutoPlay] = useState(true)
  const [volume, setVolume] = useState(0.5)
  const [playlist, setPlaylist] = useState<SongItem[]>([])

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const path = transparent ? '/overlay/music?transparent=1' : '/overlay/music'
  const fullUrl = origin ? `${origin}${path}` : path

  return (
    <div className="space-y-6">
      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_music_overlay_url')}
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              readOnly
              value={fullUrl}
              className="min-w-[200px] flex-1 rounded-md border border-ctp-surface2 bg-ctp-crust px-3 py-2 font-mono text-xs text-text"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(fullUrl)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1800)
                } catch {}
              }}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {copied ? T('home_copied') : T('ctrl_copy')}
            </button>
            <a
              href={path}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs text-primary hover:underline"
            >
              {T('ctrl_test')}
            </a>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
            <input
              type="checkbox"
              checked={transparent}
              onChange={(e) => setTransparent(e.target.checked)}
            />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
        </div>
      </details>

      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_music_quick_controls')}
        </summary>
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <button
              type="button"
              onClick={() => sendCommand('music', { play: true })}
              className="rounded-md border border-success bg-success px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
            >
              {T('ctrl_music_play')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { play: false })}
              className="rounded-md border border-warning bg-warning px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-warning cursor-pointer"
            >
              {T('ctrl_music_pause')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { play: 'toggle' })}
              className="rounded-md border border-primary bg-primary px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_toggle')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { prev: true })}
              className="rounded-md border border-primary bg-primary px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_prev')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { next: true })}
              className="rounded-md border border-primary bg-primary px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_next')}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => sendCommand('music', { mute: true })}
              className="rounded-md border border-danger bg-danger px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-danger cursor-pointer"
            >
              {T('ctrl_music_mute')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { mute: false })}
              className="rounded-md border border-success bg-success px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
            >
              {T('ctrl_music_unmute')}
            </button>
            <button
              type="button"
              onClick={() => sendCommand('music', { mute: 'toggle' })}
              className="rounded-md border border-primary bg-primary px-3 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_toggle_mute')}
            </button>
          </div>
        </div>
      </details>

      <details
        open
        className="rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_music_set_song')}
        </summary>
        <div className="mt-4 max-w-lg space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
              {T('ctrl_music_url_label')}
            </label>
            <input
              type="url"
              value={songUrl}
              onChange={(e) => setSongUrl(e.target.value)}
              placeholder="https://example.com/song.mp3"
              className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_music_title_label')}
              </label>
              <input
                type="text"
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
                placeholder="Song Title"
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ctp-lavender">
                {T('ctrl_music_artist_label')}
              </label>
              <input
                type="text"
                value={songArtist}
                onChange={(e) => setSongArtist(e.target.value)}
                placeholder="Artist"
                className="w-full rounded-md border border-ctp-surface2 bg-ctp-surface0 px-3 py-2 font-mono text-sm text-text"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-text">
              <input
                type="checkbox"
                checked={autoPlay}
                onChange={(e) => setAutoPlay(e.target.checked)}
              />
              <span>{T('ctrl_music_autoplay')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-text">
              <span>{T('ctrl_music_volume')}:</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-28 accent-primary"
              />
              <span className="font-mono tabular-nums">
                {Math.round(volume * 100)}%
              </span>
            </label>
            <button
              type="button"
              onClick={() => sendCommand('music', { volume })}
              className="rounded-sm border border-ctp-surface2 bg-ctp-surface0 px-3 py-1.5 text-xs font-semibold text-text hover:bg-ctp-surface1 cursor-pointer"
            >
              {T('ctrl_music_set_volume')}
            </button>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                const url = safeAudioUrl(songUrl)
                if (!url) {
                  showStatus(T('err_music_url_required'), true)
                  return
                }
                sendCommand('music', {
                  song: {
                    src: url,
                    title: songTitle.trim() || 'Unknown',
                    artist: songArtist.trim() || 'Unknown',
                  },
                  autoPlay,
                  volume,
                })
              }}
              className="rounded-md border border-primary bg-primary px-5 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_apply')}
            </button>
            <button
              type="button"
              onClick={() =>
                sendCommand('music', {
                  song: {
                    src: 'https://cdn.jsdelivr.net/gh/dethz/donate-tool@main/public/rickroll.mp3',
                    title: 'Never Gonna Give You Up',
                    artist: 'Rick Astley',
                  },
                  autoPlay: true,
                  volume: 0.5,
                })
              }
              className="rounded-md border border-ctp-peach bg-ctp-peach px-5 py-2.5 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-ctp-peach cursor-pointer"
            >
              {T('ctrl_music_rickroll')}
            </button>
          </div>
        </div>
      </details>

      <details
        open
        className="mb-6 rounded-md border border-ctp-overlay0/40 bg-neutral p-4"
      >
        <summary className="cursor-pointer font-semibold text-primary select-none">
          {T('ctrl_music_playlist')}
        </summary>
        <div className="mt-4 max-w-lg space-y-3">
          <div className="flex items-center gap-2 text-xs text-ctp-subtext0">
            <span>Songs in playlist:</span>
            <span className="rounded-sm bg-ctp-surface1 px-2 py-0.5 font-mono text-text">
              {playlist.length}
            </span>
          </div>
          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {playlist.map((song, idx) => (
              <div
                key={`${song.src}-${idx}`}
                className="flex items-center gap-2 rounded-sm bg-ctp-surface0 px-3 py-2 text-xs"
              >
                <span className="font-mono text-ctp-subtext0">{idx + 1}.</span>
                <span className="flex-1 truncate font-medium text-text">
                  {song.title}
                </span>
                <span className="max-w-[120px] truncate text-ctp-subtext0">
                  {song.artist}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPlaylist((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="rounded-sm bg-danger px-2 py-1 font-mono text-[11px] font-semibold text-ctp-crust cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const url = safeAudioUrl(songUrl)
                if (!url) {
                  showStatus(T('err_music_url_required'), true)
                  return
                }
                setPlaylist((prev) => [
                  ...prev,
                  {
                    src: url,
                    title: songTitle.trim() || 'Unknown',
                    artist: songArtist.trim() || 'Unknown',
                  },
                ])
                setSongUrl('')
                setSongTitle('')
                setSongArtist('')
              }}
              className="rounded-md border border-success bg-success px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-success cursor-pointer"
            >
              {T('ctrl_music_add_to_playlist')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (playlist.length === 0) {
                  showStatus(T('err_music_playlist_empty'), true)
                  return
                }
                sendCommand('music', { playlist, autoPlay, volume })
              }}
              className="rounded-md border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-primary cursor-pointer"
            >
              {T('ctrl_music_send_playlist')}
            </button>
            <button
              type="button"
              onClick={() => setPlaylist([])}
              className="rounded-md border border-danger bg-danger px-4 py-2 text-xs font-semibold text-ctp-crust hover:bg-neutral hover:text-danger cursor-pointer"
            >
              {T('ctrl_music_clear_playlist')}
            </button>
          </div>
        </div>
      </details>
    </div>
  )
}

function MusicControlRoute() {
  const data = Route.useLoaderData()
  const { lang } = useAppContext()

  return (
    <ControlLayout
      lang={lang}
      activeTab="music"
      title={t(lang, 'ctrl_music_title')}
      subtitle={t(lang, 'ctrl_music_subtitle')}
      overlayStatus={data.overlayStatus}
      openOverlayHref="/overlay/music"
      permissions={data.permissions}
      sessionTimeoutMs={data.sessionTimeoutMs}
    >
      <MusicControlContent />
    </ControlLayout>
  )
}
