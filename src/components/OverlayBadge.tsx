import { t  } from '../i18n'
import type {Locale} from '../i18n';
import { useAppContext } from './AppProvider'

export function OverlayBadge({
  online,
  count = 0,
  lang: langProp,
}: {
  online: boolean
  count?: number
  lang?: Locale
}) {
  const { lang: ctxLang } = useAppContext()
  const lang = langProp ?? ctxLang

  return (
    <div
      id="overlayNavBadge"
      className={`inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 font-mono text-xs font-medium whitespace-nowrap ${
        online
          ? 'border-success/50 bg-ctp-crust text-success'
          : 'border-danger/50 bg-ctp-crust text-danger'
      }`}
    >
      <span className="inline-block size-2 rounded-xs bg-current" />
      <span id="overlayNavText">
        {online
          ? `${t(lang, 'overlay_online')}${count > 1 ? ` (${count})` : ''}`
          : t(lang, 'overlay_offline')}
      </span>
    </div>
  )
}
