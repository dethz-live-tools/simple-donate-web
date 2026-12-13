import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppContext } from '../../components/AppProvider'
import { safeAudioUrl } from '../../lib/audio-url'

const DEFAULT_SONG =
  'https://cdn.jsdelivr.net/gh/dethz/donate-tool@main/public/rickroll.mp3'
const isTransparent = (s: Record<string, unknown>) =>
  s.transparent === '1' ||
  s.transparent === 'true' ||
  s.transparent === true ||
  s.bg === 'transparent'

export const Route = createFileRoute('/overlay/music')({
  validateSearch: (search: Record<string, unknown>) => ({
    song:
      typeof search.song === 'string' && search.song
        ? search.song
        : DEFAULT_SONG,
    title:
      typeof search.title === 'string' && search.title
        ? search.title
        : 'Never Gonna Give You Up',
    artist:
      typeof search.artist === 'string' && search.artist
        ? search.artist
        : 'Rick Astley',
    transparent: isTransparent(search),
  }),
  component: MusicOverlayPage,
})

type Track = { src: string; title: string; artist: string }

function formatAudioTime(sec: number): string {
  if (!sec || Number.isNaN(sec)) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0')
  return `${m}:${s}`
}

function MusicOverlayPage() {
  const search = Route.useSearch()
  const { applyTheme } = useAppContext()

  const initialSrc = safeAudioUrl(search.song)
  const initialTrack: Track = {
    src: initialSrc,
    title: String(search.title || 'Unknown'),
    artist: String(search.artist || 'Unknown'),
  }

  const [playlist, setPlaylist] = useState<Track[]>(
    initialSrc ? [initialTrack] : [],
  )
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolume] = useState(0.5)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [transparent, setTransparent] = useState(search.transparent)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const playlistRef = useRef(playlist)
  const indexRef = useRef(currentIndex)
  playlistRef.current = playlist
  indexRef.current = currentIndex

  const currentSong = playlist[currentIndex] ?? initialTrack

  useEffect(() => {
    document.body.classList.toggle('overlay-transparent', transparent)
  }, [transparent])

  const loadTrack = useCallback((track: Track, autoPlay = true) => {
    const audio = audioRef.current
    const safeSrc = safeAudioUrl(track.src)
    if (!audio || !safeSrc) return
    audio.src = safeSrc
    audio.load()
    if (autoPlay) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {})
    }
  }, [])

  const play = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {})
  }, [])

  const pause = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    setIsPlaying(false)
  }, [])

  const nextSong = useCallback(() => {
    const list = playlistRef.current
    if (list.length > 1) {
      const nextIdx = (indexRef.current + 1) % list.length
      setCurrentIndex(nextIdx)
      loadTrack(list[nextIdx], true)
    }
  }, [loadTrack])

  const prevSong = useCallback(() => {
    const list = playlistRef.current
    if (list.length > 1) {
      const prevIdx = (indexRef.current - 1 + list.length) % list.length
      setCurrentIndex(prevIdx)
      loadTrack(list[prevIdx], true)
    }
  }, [loadTrack])

  useEffect(() => {
    const audio = new Audio()
    audio.crossOrigin = 'anonymous'
    audio.volume = 0.5
    audioRef.current = audio

    if (initialTrack.src) {
      audio.src = initialTrack.src
      audio.load()
    }

    const onTime = () => setCurrentTime(audio.currentTime || 0)
    const onMeta = () => setDuration(audio.duration || 0)
    const onEnd = () => nextSong()
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('ended', onEnd)

    return () => {
      audio.pause()
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('ended', onEnd)
    }
  }, [nextSong])

  useEffect(() => {
    const es = new EventSource('/api/events/overlay')
    es.addEventListener('control', (e) => {
      try {
        const cmd = JSON.parse((e).data)
        if (cmd.action === 'reload') {
          window.location.reload()
        } else if (cmd.action === 'music') {
          if (cmd.play === true) play()
          else if (cmd.play === false) pause()
          else if (cmd.play === 'toggle') {
            if (audioRef.current?.paused) play()
            else pause()
          }

          if (typeof cmd.volume === 'number' && audioRef.current) {
            const v = Math.max(0, Math.min(1, cmd.volume))
            audioRef.current.volume = v
            setVolume(v)
          }
          if (audioRef.current) {
            if (cmd.mute === true) {
              audioRef.current.muted = true
              setIsMuted(true)
            } else if (cmd.mute === false) {
              audioRef.current.muted = false
              setIsMuted(false)
            } else if (cmd.mute === 'toggle') {
              audioRef.current.muted = !audioRef.current.muted
              setIsMuted(audioRef.current.muted)
            }
          }

          if (cmd.next === true) nextSong()
          if (cmd.prev === true) prevSong()

          if (cmd.song) {
            const rawSong =
              typeof cmd.song === 'string' ? { src: cmd.song } : cmd.song
            const safeSrc = safeAudioUrl(rawSong?.src)
            if (safeSrc) {
              const nextTrack: Track = {
                src: safeSrc,
                title: String(rawSong?.title || 'Unknown'),
                artist: String(rawSong?.artist || 'Unknown'),
              }
              setPlaylist((prev) => [
                nextTrack,
                ...prev.filter((s) => s.src !== safeSrc),
              ])
              setCurrentIndex(0)
              loadTrack(nextTrack, cmd.autoPlay !== false)
            }
          }
          if (Array.isArray(cmd.playlist)) {
            const nextList = cmd.playlist
              .map((s: any) => (typeof s === 'string' ? { src: s } : s))
              .map((s: any) => ({
                src: safeAudioUrl(s?.src),
                title: String(s?.title || 'Unknown'),
                artist: String(s?.artist || 'Unknown'),
              }))
              .filter((s: Track) => Boolean(s.src))
            if (nextList.length > 0) {
              setPlaylist(nextList)
              setCurrentIndex(0)
              loadTrack(nextList[0], cmd.autoPlay !== false)
            }
          }
          if (typeof cmd.transparent === 'boolean')
            setTransparent(cmd.transparent)
        } else if (cmd.action === 'theme') {
          applyTheme(cmd.flavor, cmd.accent)
        }
      } catch {}
    })
    return () => es.close()
  }, [applyTheme, loadTrack, nextSong, pause, play, prevSong])

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <div className="flex min-h-screen items-start justify-center p-5">
      <div
        className={`w-full max-w-[400px] rounded-md p-5 ${
          transparent
            ? 'border-transparent bg-transparent'
            : 'border border-ctp-surface1 bg-ctp-surface0'
        }`}
      >
        <div className="mb-4 text-center">
          <div className="truncate text-lg font-bold text-text">
            {currentSong.title}
          </div>
          <div className="mt-1 truncate font-mono text-xs text-ctp-subtext0">
            {currentSong.artist}
          </div>
        </div>

        <div className="mb-4 flex items-center gap-2">
          <span className="min-w-9 font-mono text-[11px] tabular-nums text-ctp-subtext0">
            {formatAudioTime(currentTime)}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-sm bg-ctp-surface1">
            <div
              className="h-full bg-primary transition-[width] duration-100"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="min-w-9 text-right font-mono text-[11px] tabular-nums text-ctp-subtext0">
            {formatAudioTime(duration)}
          </span>
        </div>

        <div className="mb-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={prevSong}
            title="Previous"
            className="flex size-10 items-center justify-center rounded-md border border-ctp-surface1 bg-neutral text-sm text-text hover:border-primary cursor-pointer"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => (isPlaying ? pause() : play())}
            title="Play/Pause"
            className="flex h-12 w-14 items-center justify-center rounded-md border border-primary bg-primary text-sm font-bold text-ctp-crust cursor-pointer"
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={nextSong}
            title="Next"
            className="flex size-10 items-center justify-center rounded-md border border-ctp-surface1 bg-neutral text-sm text-text hover:border-primary cursor-pointer"
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => {
              if (!audioRef.current) return
              audioRef.current.muted = !audioRef.current.muted
              setIsMuted(audioRef.current.muted)
            }}
            title="Mute"
            className="flex h-10 items-center justify-center rounded-md border border-ctp-surface1 bg-neutral px-2.5 font-mono text-xs text-text hover:border-primary cursor-pointer"
          >
            {isMuted || volume === 0 ? 'Muted' : 'Audio'}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value)
              setVolume(v)
              if (audioRef.current) audioRef.current.volume = v
            }}
            className="w-20 accent-primary"
          />
        </div>

        <div className="border-t border-ctp-surface1 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold text-text">Playlist</span>
            <span className="rounded-sm bg-ctp-surface1 px-2 py-0.5 font-mono text-[11px] text-ctp-subtext0">
              {playlist.length}
            </span>
          </div>
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {playlist.map((song, idx) => {
              const active = idx === currentIndex
              return (
                <li
                  key={`${song.src}-${idx}`}
                  onClick={() => {
                    setCurrentIndex(idx)
                    loadTrack(song, true)
                  }}
                  className={`flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-xs ${
                    active
                      ? 'bg-primary text-ctp-crust'
                      : 'hover:bg-ctp-surface1 text-text'
                  }`}
                >
                  <span className="flex-1 truncate font-semibold">
                    {song.title}
                  </span>
                  <span
                    className={`max-w-[100px] truncate font-mono text-[11px] ${active ? 'opacity-80' : 'text-ctp-subtext0'}`}
                  >
                    {song.artist}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
