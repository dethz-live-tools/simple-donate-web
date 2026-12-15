import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { readJson } from '../lib/json'
import { useAppContext } from './AppProvider'

type AlertEvent = {
  id: string
  donor: string
  amount: number
  message?: string
  audioBase64?: string
  sampleRate?: number
  ttsEnabled?: boolean
  createdAt?: number
}

export function AlertOverlayView({
  initialTtsEnabled = true,
  initialTransparent = false,
}: {
  initialTtsEnabled?: boolean
  initialTransparent?: boolean
}) {
  const { lang, applyTheme } = useAppContext()
  const [transparent, setTransparent] = useState(initialTransparent)
  const [audioUnlocked, setAudioUnlocked] = useState(false)
  const [currentAlert, setCurrentAlert] = useState<{
    donor: string
    amount: string
    message: string
  } | null>(null)

  const ttsEnabledRef = useRef(initialTtsEnabled)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const queueRef = useRef<AlertEvent[]>([])
  const seenIdsRef = useRef<Set<string>>(new Set())
  const lastSeenRef = useRef<number>(Date.now())
  const playingRef = useRef(false)
  const runIdRef = useRef(0)

  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx =
        (
          window as unknown as {
            AudioContext?: typeof AudioContext
            webkitAudioContext?: typeof AudioContext
          }
        ).AudioContext ??
        (
          window as unknown as {
            webkitAudioContext: typeof AudioContext
          }
        ).webkitAudioContext
      audioCtxRef.current = new Ctx()
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }, [])

  const stopAudio = useCallback(() => {
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop()
      } catch {}
      activeSourceRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {}
    }
  }, [])

  const playAudio = useCallback(
    async (base64: string, sampleRate = 24000) => {
      const ctx = getAudioCtx()
      const bin = atob(base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      try {
        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0))
        return await new Promise<void>((resolve) => {
          const src = ctx.createBufferSource()
          activeSourceRef.current = src
          src.buffer = audioBuffer
          src.connect(ctx.destination)
          src.onended = () => {
            if (activeSourceRef.current === src) activeSourceRef.current = null
            resolve()
          }
          src.start()
        })
      } catch {
        const samples = bin.length >> 1
        const buf = ctx.createBuffer(
          1,
          Math.max(1, samples),
          sampleRate || 24000,
        )
        const ch = buf.getChannelData(0)
        const view = new DataView(bytes.buffer)
        for (let i = 0; i < samples; i++) {
          ch[i] = view.getInt16(i * 2, true) / 32768
        }
        return await new Promise<void>((resolve) => {
          const src = ctx.createBufferSource()
          activeSourceRef.current = src
          src.buffer = buf
          src.connect(ctx.destination)
          src.onended = () => {
            if (activeSourceRef.current === src) activeSourceRef.current = null
            resolve()
          }
          src.start()
        })
      }
    },
    [getAudioCtx],
  )

  const playFallbackTTS = useCallback((text: string) => {
    return new Promise<void>((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTimeout(resolve, 3000)
        return
      }
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'th-TH'
      u.onend = () => resolve()
      u.onerror = () => resolve()
      window.speechSynthesis.speak(u)
    })
  }, [])

  const processQueue = useCallback(async () => {
    if (playingRef.current || queueRef.current.length === 0) return
    playingRef.current = true
    const myRun = ++runIdRef.current
    const ev = queueRef.current.shift()!
    lastSeenRef.current = Math.max(
      lastSeenRef.current,
      Number(ev.createdAt) || Date.now(),
    )

    setCurrentAlert({
      donor: ev.donor,
      amount: `${Number(ev.amount).toLocaleString()} THB`,
      message: ev.message || '',
    })

    const isTtsActive =
      typeof ev.ttsEnabled === 'boolean'
        ? ev.ttsEnabled && ttsEnabledRef.current
        : ttsEnabledRef.current
    const cleanDonor =
      String(ev.donor || '')
        .replace(/[*＊]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || t(lang, 'speech_supporter')
    const cleanMsg = String(ev.message || '')
      .replace(/[*＊]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const fullText = t(lang, 'speech_donation', {
      donor: cleanDonor,
      amount: ev.amount,
      message: cleanMsg ? ' ' + cleanMsg : '',
    })

    if (isTtsActive) {
      try {
        if (ev.audioBase64) {
          await playAudio(ev.audioBase64, ev.sampleRate)
        } else {
          await playFallbackTTS(fullText)
        }
      } catch {
        try {
          await playFallbackTTS(fullText)
        } catch {}
      }
    } else {
      await new Promise((r) => setTimeout(r, 4500))
    }

    if (myRun !== runIdRef.current) return
    setCurrentAlert(null)
    await new Promise((r) => setTimeout(r, 800))
    playingRef.current = false
    processQueue()
  }, [lang, playAudio, playFallbackTTS])

  const enqueue = useCallback(
    (ev: AlertEvent) => {
      if (!ev.id || seenIdsRef.current.has(ev.id)) return
      seenIdsRef.current.add(ev.id)
      queueRef.current.push(ev)
      processQueue()
    },
    [processQueue],
  )

  useEffect(() => {
    document.body.classList.toggle('overlay-transparent', transparent)
  }, [transparent])

  useEffect(() => {
    const es = new EventSource('/api/events/overlay')
    es.addEventListener('overlay_status', (e) => {
      try {
        const st = JSON.parse(e.data)
        if (typeof st.ttsEnabled === 'boolean')
          ttsEnabledRef.current = st.ttsEnabled
      } catch {}
    })
    es.addEventListener('control', (e) => {
      try {
        const cmd = JSON.parse(e.data)
        if (cmd.action === 'reload') {
          window.location.reload()
        } else if (cmd.action === 'tts') {
          ttsEnabledRef.current = Boolean(cmd.enabled)
          if (!ttsEnabledRef.current) stopAudio()
        } else if (cmd.action === 'clear') {
          runIdRef.current++
          queueRef.current.length = 0
          stopAudio()
          setCurrentAlert(null)
          playingRef.current = false
        } else if (cmd.action === 'disconnect') {
          es.close()
          setTimeout(() => window.location.reload(), 1500)
        } else if (
          (cmd.action === 'alert' || cmd.action === 'bg') &&
          typeof cmd.transparent === 'boolean'
        ) {
          setTransparent(cmd.transparent)
        } else if (cmd.action === 'theme') {
          applyTheme(cmd.flavor, cmd.accent)
        }
      } catch {}
    })
    es.addEventListener('donate', (e) => {
      try {
        enqueue(JSON.parse(e.data))
      } catch {}
    })

    const pollTimer = setInterval(async () => {
      try {
        const r = await fetch(
          `/api/events/poll?client=overlay&since=${lastSeenRef.current}`,
        )
        const d = await readJson(r)
        if (typeof d.overlayStatus?.ttsEnabled === 'boolean') {
          ttsEnabledRef.current = d.overlayStatus.ttsEnabled
        }
        if (Array.isArray(d.items)) d.items.forEach(enqueue)
      } catch {}
    }, 2000)

    return () => {
      es.close()
      clearInterval(pollTimer)
    }
  }, [applyTheme, enqueue, stopAudio])

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      {!audioUnlocked && (
        <button
          type="button"
          id="unlockBtn"
          onClick={() => {
            getAudioCtx()
            setAudioUnlocked(true)
          }}
          className="fixed top-4 right-4 rounded-sm border border-ctp-lavender bg-neutral px-3 py-1.5 font-mono text-xs font-semibold text-text hover:border-primary hover:text-primary cursor-pointer"
        >
          ENABLE AUDIO
        </button>
      )}

      {currentAlert && (
        <div
          id="alertBox"
          className={`max-w-[600px] rounded-md px-8 py-6 text-left ${
            transparent
              ? 'border-transparent bg-transparent'
              : 'border-2 border-primary bg-neutral'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-ctp-surface1 pb-2 text-2xl font-bold text-warning">
            <span>{currentAlert.donor}</span>
            <span className="text-ctp-subtext0">/</span>
            <span className="rounded-sm bg-primary px-2 py-0.5 tabular-nums text-ctp-crust">
              {currentAlert.amount}
            </span>
          </div>
          {currentAlert.message && (
            <div className="font-mono text-base break-words text-text">
              {currentAlert.message}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
