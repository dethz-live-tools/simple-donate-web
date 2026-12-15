import { t  } from '../i18n'
import type {Locale} from '../i18n';
import { useAppContext } from './AppProvider'

export function LangSwitch({ lang: langProp }: { lang?: Locale }) {
  const { lang: ctxLang, setLang } = useAppContext()
  const lang = langProp ?? ctxLang
  const target: Locale = lang === 'th' ? 'en' : 'th'
  const label = t(lang, target === 'th' ? 'lang_th' : 'lang_en')

  return (
    <button
      id="langSwitch"
      type="button"
      data-target-lang={target}
      onClick={() => setLang(target)}
      className="inline-flex items-center rounded-sm border border-primary/60 bg-ctp-crust px-2.5 py-1 font-mono text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-ctp-crust cursor-pointer"
    >
      {label}
    </button>
  )
}
