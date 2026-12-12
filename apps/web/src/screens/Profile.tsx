import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  HardDrive,
  Info,
  KeyRound,
  Moon,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Trash2
} from 'lucide-react'
import { api, resetAllData } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { validateApiKey } from '@/lib/gemini'
import { t } from '@/lib/i18n'
import { BUNDLED_DAILY_LIMIT, bundledApiKey, bundledStatsFor, MODEL_OPTIONS, useSettings } from '@/lib/settings'
import { applyTheme, usePrefs } from '@/store/prefs'
import type { NotesLang, ThemePref, UiLang } from '@/lib/types'
import { Header } from '@/components/Header'
import { Screen } from '@/components/Screen'
import { Segmented } from '@/components/Segmented'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StateViews'
import { ThemeButton } from '@/components/ThemeButton'
import { toast } from '@/store/toasts'

type SheetKind = 'about' | 'privacy' | 'how' | 'clearKey' | 'clearAll'

export function ProfileScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const notesLang = usePrefs((s) => s.notesLang)
  const theme = usePrefs((s) => s.theme)
  const timer = usePrefs((s) => s.timer)
  const setUiLang = usePrefs((s) => s.setUiLang)
  const setNotesLang = usePrefs((s) => s.setNotesLang)
  const setTheme = usePrefs((s) => s.setTheme)
  const setTimer = usePrefs((s) => s.setTimer)

  const apiKeys = useSettings((s) => s.apiKeys)
  const activeKeyIndex = useSettings((s) => s.activeKeyIndex)
  const model = useSettings((s) => s.model)
  const addApiKey = useSettings((s) => s.addApiKey)
  const removeApiKey = useSettings((s) => s.removeApiKey)
  const clearApiKeys = useSettings((s) => s.clearApiKeys)
  const setActiveKeyIndex = useSettings((s) => s.setActiveKeyIndex)
  const setModel = useSettings((s) => s.setModel)
  const bundledUsed = useSettings((s) => bundledStatsFor(s.bundledUsageDate, s.bundledUsageCount).used)
  const bundledShipped = bundledApiKey().length > 0

  const [sheet, setSheet] = useState<SheetKind | null>(null)
  const [keyOpen, setKeyOpen] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testingIndex, setTestingIndex] = useState<number | null>(null)
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)
  const [rowTests, setRowTests] = useState<Record<number, { ok: boolean; text: string }>>({})
  const [clearing, setClearing] = useState(false)

  const statsQuery = useQuery({ queryKey: ['stats'], queryFn: () => api.getStats(), staleTime: 30_000 })
  const stats = statsQuery.data
  const hasKey = apiKeys.length > 0
  const maskKey = (k: string) => (k.length > 10 ? `${k.slice(0, 4)}••••••${k.slice(-4)}` : '••••••••')

  const changeTheme = (next: ThemePref) => {
    setTheme(next)
    applyTheme(next)
  }

  const openEditor = () => {
    setKeyDraft('')
    setTest(null)
    setKeyOpen(true)
  }

  const saveKey = () => {
    const value = keyDraft.trim()
    if (value.length < 12) {
      setTest({ ok: false, text: ui === 'hi' ? 'Key बहुत छोटी लग रही है।' : 'That key looks too short.' })
      return
    }
    const added = addApiKey(value)
    setKeyDraft('')
    setKeyOpen(false)
    setTest(null)
    toast(
      added
        ? ui === 'hi'
          ? 'API key इस डिवाइस में सेव हो गई'
          : 'API key saved on this device'
        : ui === 'hi'
          ? 'यह key पहले से सेव है'
          : 'This key is already saved',
      'success'
    )
  }

  const runValidate = async (value: string) => {
    const result = await validateApiKey(value)
    return {
      ok: true,
      text:
        ui === 'hi'
          ? `Key काम कर रही है · ${result.models.length} Gemini models उपलब्ध`
          : `Key works · ${result.models.length} Gemini models available`
    }
  }

  const testKey = async () => {
    const value = keyDraft.trim()
    if (!value) return
    setTesting(true)
    setTest(null)
    try {
      setTest(await runValidate(value))
    } catch (err) {
      setTest({ ok: false, text: errorText(ui, err) })
    } finally {
      setTesting(false)
    }
  }

  const testSavedKey = async (index: number) => {
    const value = apiKeys[index]?.trim()
    if (!value) return
    setTestingIndex(index)
    try {
      const result = await runValidate(value)
      setRowTests((prev) => ({ ...prev, [index]: result }))
    } catch (err) {
      setRowTests((prev) => ({ ...prev, [index]: { ok: false, text: errorText(ui, err) } }))
    } finally {
      setTestingIndex(null)
    }
  }

  const removeKeyAt = (index: number) => {
    removeApiKey(index)
    setRowTests({})
    toast(ui === 'hi' ? 'API key हटा दी गई' : 'API key removed', 'info')
  }

  const removeAllKeys = () => {
    clearApiKeys()
    setKeyDraft('')
    setTest(null)
    setRowTests({})
    setKeyOpen(false)
    setSheet(null)
    toast(ui === 'hi' ? 'सारी API keys हटा दी गईं' : 'All API keys removed', 'info')
  }

  const clearEverything = async () => {
    setClearing(true)
    try {
      await resetAllData()
      clearApiKeys()
      usePrefs.persist.clearStorage()
      window.location.reload()
    } catch (err) {
      toast(errorText(ui, err), 'error')
      setClearing(false)
    }
  }

  return (
    <>
      <Header right={<ThemeButton />} />
      <Screen className="pb-nav">
        {/* Minimal header + local-first status pill */}
        <section className="animate-fade-up pt-1">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[32px] font-black tracking-[-0.035em]">{t(ui, 'profile.title')}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-good/25 bg-good-soft/80 px-2.5 py-1 text-[10.5px] font-bold text-good">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ui === 'hi' ? 'इसी फोन में सेव' : 'Local-first'}
            </span>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            {ui === 'hi'
              ? 'कोई अकाउंट नहीं, कोई क्लाउड नहीं। ऐप हटाने पर डेटा भी मिट जाएगा।'
              : 'No account, no cloud. Everything stays on this device.'}
          </p>
        </section>

        {/* Minimal Bento stats strip */}
        <section className="mt-4 grid grid-cols-3 divide-x divide-accent/15 rounded-[26px] border border-accent/15 bg-surface shadow-[var(--shadow-card)]">
          {[
            { icon: BookOpen, value: stats?.notes ?? 0, label: t(ui, 'profile.statsNotes') },
            { icon: Target, value: stats?.attempts ?? 0, label: t(ui, 'profile.statsAttempts') },
            {
              icon: BarChart3,
              value: stats?.avgAccuracy === null || stats?.avgAccuracy === undefined ? '—' : `${stats.avgAccuracy}%`,
              label: t(ui, 'profile.statsAccuracy')
            }
          ].map(({ icon: Icon, value, label }, i) => (
            <div key={i} className="px-2 py-4 text-center">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-accent-soft text-accent ring-4 ring-accent-soft/45">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-2 text-[22px] font-black tabular-nums leading-none tracking-tight">{value}</p>
              <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">{label}</p>
            </div>
          ))}
        </section>

        {/* AI Studio Key Card */}
        <h2 className="mb-2 mt-6 px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
          {ui === 'hi' ? 'AI सेटिंग्स' : 'AI settings'}
        </h2>

        <section className="rounded-[28px] border border-accent/30 bg-accent-soft/45 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_10px_20px_-10px_var(--c-accent)] ring-4 ring-accent-soft">
              <KeyRound className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-extrabold">{ui === 'hi' ? 'आपकी Gemini API keys' : 'Your Gemini API keys'}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                {ui === 'hi'
                  ? 'एक से ज़्यादा keys जोड़ें। एक की limit पूरी होते ही दूसरी अपने आप लग जाएगी।'
                  : 'Add multiple keys. When one hits its limit, the next is used automatically.'}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${
                hasKey || bundledShipped ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'
              }`}
            >
              {hasKey || bundledShipped ? <Check className="h-2.5 w-2.5" /> : <Sparkles className="h-2.5 w-2.5" />}
              {hasKey
                ? apiKeys.length > 1
                  ? `${apiKeys.length} ${ui === 'hi' ? 'keys' : 'keys'}`
                  : ui === 'hi'
                    ? 'जुड़ी है'
                    : 'Connected'
                : bundledShipped
                  ? ui === 'hi'
                    ? 'बिल्ट-इन'
                    : 'Built-in'
                  : ui === 'hi'
                    ? 'डेमो'
                    : 'Demo'}
            </span>
          </div>

          {bundledShipped ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-good/25 bg-good-soft/60 px-3 py-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-good" />
              <p className="text-[11px] font-semibold leading-snug text-ink/85">
                {ui === 'hi'
                  ? `बिल्ट-इन key चालू है · आज ${bundledUsed}/${BUNDLED_DAILY_LIMIT} इस्तेमाल ${hasKey ? '(fallback)' : ''}`
                  : `Built-in key active · ${bundledUsed}/${BUNDLED_DAILY_LIMIT} used today ${hasKey ? '(fallback)' : ''}`}
              </p>
            </div>
          ) : null}

          {keyOpen ? (
            <div className="mt-3.5 animate-fade-up">
              <div className="relative">
                <input
                  id="gemini-key"
                  type={showKey ? 'text' : 'password'}
                  className="field h-11 rounded-2xl pr-11 font-mono text-[12px]"
                  placeholder="AQ… / AIza…"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={ui === 'hi' ? 'Gemini API key' : 'Gemini API key'}
                />
                <button
                  type="button"
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-xl text-muted hover:text-ink"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2.5 flex gap-2">
                <button className="btn btn-primary h-9 flex-1 rounded-xl text-[12px]" onClick={saveKey}>
                  {ui === 'hi' ? 'Key जोड़ें' : 'Add key'}
                </button>
                <button className="btn btn-soft h-9 flex-1 gap-1.5 rounded-xl text-[12px]" onClick={() => void testKey()} disabled={testing}>
                  {testing ? <Spinner className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  {ui === 'hi' ? 'जाँचें' : 'Test'}
                </button>
                <button
                  className="btn btn-ghost h-9 rounded-xl px-3 text-[12px]"
                  onClick={() => {
                    setKeyOpen(false)
                    setKeyDraft('')
                    setTest(null)
                  }}
                >
                  {t(ui, 'common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3.5">
              {hasKey ? (
                <div className="space-y-2">
                  {apiKeys.map((k, i) => {
                    const active = i === activeKeyIndex
                    const rt = rowTests[i]
                    return (
                      <div key={`${k}-${i}`}>
                        <div
                          className={`flex min-h-12 items-center gap-2 rounded-[18px] border-2 px-3 py-2 ${
                            active ? 'border-accent bg-surface shadow-[var(--shadow-card)]' : 'border-line bg-surface/80'
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink/90">{maskKey(k)}</span>
                          {active ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-accent-ink">
                              <Check className="h-2.5 w-2.5" />
                              {ui === 'hi' ? 'चालू' : 'Active'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-bold text-muted transition-colors hover:border-accent/40 hover:text-accent"
                              onClick={() => setActiveKeyIndex(i)}
                            >
                              {ui === 'hi' ? 'उपयोग करें' : 'Use'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
                            onClick={() => void testSavedKey(i)}
                            disabled={testingIndex === i}
                            aria-label={ui === 'hi' ? 'Key जाँचें' : 'Test key'}
                          >
                            {testingIndex === i ? <Spinner className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-bad-soft hover:text-bad"
                            onClick={() => removeKeyAt(i)}
                            aria-label={ui === 'hi' ? 'Key हटाएँ' : 'Remove key'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {rt ? (
                          <p className={`mt-1 px-1 text-[10.5px] font-semibold leading-snug ${rt.ok ? 'text-good' : 'text-bad'}`} role="status">
                            {rt.text}
                          </p>
                        ) : null}
                      </div>
                    )
                  })}
                  <p className="px-1 pt-0.5 text-[10.5px] leading-relaxed text-muted">
                    {ui === 'hi'
                      ? 'पहली key की limit पूरी होने पर नोट्स बनाते समय दूसरी key अपने आप लग जाएगी, फिर तीसरी।'
                      : 'When the first key hits its limit, the next key is used automatically during generation, then the next.'}
                  </p>
                </div>
              ) : (
                <span className="inline-block rounded-xl border border-line/80 bg-surface px-3 py-1.5 font-mono text-[11.5px] text-muted">
                  {ui === 'hi' ? 'अभी कोई key नहीं' : 'No key added yet'}
                </span>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn btn-primary h-8 rounded-xl px-3.5 text-[11.5px]" onClick={openEditor}>
                  {ui === 'hi' ? 'Key जोड़ें' : 'Add key'}
                </button>
                {hasKey ? (
                  <button className="ml-auto text-[11px] font-bold text-bad hover:underline" onClick={() => setSheet('clearKey')}>
                    {ui === 'hi' ? 'सारी हटाएँ' : 'Remove all'}
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {test ? (
            <p className={`mt-2.5 text-[11px] font-semibold leading-snug ${test.ok ? 'text-good' : 'text-bad'}`} role="status">
              {test.text}
            </p>
          ) : null}

          <div className="mt-3.5 border-t border-line/60 pt-3">
            <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted" htmlFor="gemini-model">
              {ui === 'hi' ? 'AI मॉडल' : 'AI model'}
            </label>
            <select id="gemini-model" className="field h-10 rounded-xl text-[12.5px]" value={model} onChange={(e) => setModel(e.target.value)}>
              {MODEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <p className="mt-2.5 text-[10.5px] leading-relaxed text-muted">
            {ui === 'hi'
              ? 'Key सिर्फ इस डिवाइस में रहती है। फ्री key: '
              : 'Key stays on this device only. Free key: '}
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-accent underline decoration-accent/40 underline-offset-2"
            >
              Google AI Studio <ExternalLink className="inline h-3 w-3" />
            </a>
          </p>
        </section>

        {/* Preferences */}
        <h2 className="mb-2 mt-6 px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{t(ui, 'profile.settings')}</h2>

        <div className="divide-y divide-accent/10 rounded-[26px] border border-line bg-surface shadow-[var(--shadow-card)]">
          <div className="p-4">
            <p className="mb-2 text-[12.5px] font-extrabold">{t(ui, 'profile.uiLang')}</p>
            <Segmented<UiLang>
              ariaLabel={t(ui, 'profile.uiLang')}
              value={ui}
              onChange={setUiLang}
              options={[
                { value: 'hi', label: 'हिंदी' },
                { value: 'en', label: 'English' }
              ]}
            />
          </div>

          <div className="p-3.5">
            <p className="mb-2 text-[12.5px] font-bold">{t(ui, 'profile.notesLang')}</p>
            <Segmented<NotesLang>
              ariaLabel={t(ui, 'profile.notesLang')}
              value={notesLang}
              onChange={setNotesLang}
              options={[
                { value: 'hi', label: 'हिंदी' },
                { value: 'en', label: 'English' },
                { value: 'hinglish', label: 'Hinglish' }
              ]}
            />
          </div>

          <div className="p-3.5">
            <p className="mb-2 text-[12.5px] font-bold">{t(ui, 'profile.theme')}</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'light', label: t(ui, 'profile.themeLight'), icon: Sun },
                  { value: 'dark', label: t(ui, 'profile.themeDark'), icon: Moon },
                  { value: 'system', label: t(ui, 'profile.themeSystem'), icon: Shield }
                ] as { value: ThemePref; label: string; icon: typeof Sun }[]
              ).map(({ value, label, icon: Icon }) => {
                const active = theme === value
                return (
                  <button
                    key={value}
                    onClick={() => changeTheme(value)}
                    aria-pressed={active}
                    className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 py-3 text-[11px] font-extrabold transition-[background-color,border-color,color,transform] active:scale-95 ${
                      active ? 'border-accent bg-accent text-accent-ink shadow-[0_10px_20px_-12px_var(--c-accent)]' : 'border-line bg-surface2/40 text-muted hover:border-accent/40 hover:text-accent'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold">{t(ui, 'profile.timer')}</p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-muted">{t(ui, 'profile.timerSub')}</p>
            </div>
            <button
              role="switch"
              aria-checked={timer}
              aria-label={t(ui, 'profile.timer')}
              onClick={() => setTimer(!timer)}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${timer ? 'bg-accent' : 'bg-line'}`}
            >
              <span
                className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-[left] duration-200 ${timer ? 'left-[27px]' : 'left-[3px]'}`}
              />
            </button>
          </div>
        </div>

        {/* About */}
        <h2 className="mb-2 mt-6 px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{t(ui, 'profile.about')}</h2>
        <div className="divide-y divide-accent/10 rounded-[26px] border border-line bg-surface shadow-[var(--shadow-card)]">
          <Row icon={Info} label={t(ui, 'profile.howNotes')} onClick={() => setSheet('how')} />
          <Row icon={Shield} label={t(ui, 'profile.privacy')} onClick={() => setSheet('privacy')} />
          <Row icon={HardDrive} label={t(ui, 'profile.mode')} value={hasKey || bundledShipped ? t(ui, 'profile.modeLive') : t(ui, 'profile.modeMock')} />
          <Row icon={Info} label={t(ui, 'profile.version')} value="1.7.0" />
        </div>

        <button
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-bad/25 bg-bad-soft/50 text-[12.5px] font-extrabold text-bad transition-[background-color,transform] hover:bg-bad-soft active:scale-[0.98]"
          onClick={() => setSheet('clearAll')}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {ui === 'hi' ? 'सारा डेटा मिटाएँ' : 'Erase all data'}
        </button>

        <p className="mt-6 text-center text-[10px] leading-relaxed text-muted">
          Disha AI · {ui === 'hi' ? 'आपके फोन में, आपकी key से' : 'on your phone, with your key'} · {new Date().getFullYear()}
        </p>
      </Screen>

      <Sheet
        open={Boolean(sheet)}
        onClose={() => setSheet(null)}
        title={
          sheet === 'privacy'
            ? t(ui, 'profile.privacy')
            : sheet === 'how'
              ? t(ui, 'profile.howNotes')
              : sheet === 'clearKey'
                ? ui === 'hi'
                  ? 'API key हटाएँ'
                  : 'Remove API key'
                : sheet === 'clearAll'
                  ? ui === 'hi'
                    ? 'सारा डेटा मिटाएँ'
                    : 'Erase all data'
                  : t(ui, 'profile.about')
        }
        closeLabel={t(ui, 'a11y.close')}
        footer={
          sheet === 'clearKey' ? (
            <>
              <button className="btn btn-soft flex-1" onClick={() => setSheet(null)}>
                {t(ui, 'common.cancel')}
              </button>
              <button className="btn btn-primary flex-1 bg-bad shadow-none" onClick={removeAllKeys}>
                {ui === 'hi' ? 'हटाएँ' : 'Remove'}
              </button>
            </>
          ) : sheet === 'clearAll' ? (
            <>
              <button className="btn btn-soft flex-1" onClick={() => setSheet(null)} disabled={clearing}>
                {t(ui, 'common.cancel')}
              </button>
              <button className="btn btn-primary flex-1 gap-1.5 bg-bad shadow-none" onClick={() => void clearEverything()} disabled={clearing}>
                {clearing ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                {ui === 'hi' ? 'सब मिटाएँ' : 'Erase everything'}
              </button>
            </>
          ) : (
            <button className="btn btn-soft w-full" onClick={() => setSheet(null)}>
              {t(ui, 'common.close')}
            </button>
          )
        }
      >
        {sheet === 'clearKey' ? (
          <p className="text-[13px] leading-relaxed">
            {ui === 'hi'
              ? 'सारी keys इस फोन से हट जाएँगी। नोट्स और MCQs सुरक्षित रहेंगे, लेकिन नए नोट्स बनाने के लिए दोबारा key जोड़नी होगी।'
              : 'All keys will be removed from this phone. Your notes and MCQs stay, but you will need a key to generate new notes.'}
          </p>
        ) : sheet === 'clearAll' ? (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <p>
              {ui === 'hi'
                ? 'इस फोन से सारे नोट्स, MCQs के प्रयास, सेटिंग्स और Gemini API key हमेशा के लिए मिट जाएँगे।'
                : 'All notes, MCQ attempts, settings and your Gemini API key will be permanently removed from this phone.'}
            </p>
            <p className="font-semibold text-bad">
              {ui === 'hi' ? 'यह वापस नहीं आएगा। कोई क्लाउड बैकअप नहीं है।' : 'This cannot be undone. There is no cloud backup.'}
            </p>
          </div>
        ) : sheet === 'privacy' ? (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <p>
              {ui === 'hi'
                ? 'सारे नोट्स, MCQs, प्रयास, सेटिंग्स और API key सिर्फ इस डिवाइस में (IndexedDB / localStorage) सेव होते हैं।'
                : 'All notes, MCQs, attempts, settings and your API key are stored only on this device (IndexedDB / localStorage).'}
            </p>
            <p>
              {ui === 'hi'
                ? 'नोट्स बनाते समय YouTube लिंक और आपकी key सीधे Google Gemini को जाते हैं। बीच में Disha AI का कोई सर्वर नहीं है।'
                : 'When generating, the YouTube link and your key go directly to Google Gemini. There is no Disha AI server in between.'}
            </p>
            <p>
              {ui === 'hi'
                ? 'ऐप अनइंस्टॉल करने या फोन का डेटा साफ करने पर सब कुछ मिट जाएगा — कृपया ज़रूरी PDF सेव कर लें।'
                : 'Uninstalling the app or clearing phone data removes everything — save important PDFs first.'}
            </p>
          </div>
        ) : sheet === 'how' ? (
          <div className="space-y-2.5 text-[13px] leading-relaxed">
            <p>
              {ui === 'hi'
                ? '1. YouTube लिंक सीधे Gemini को भेजा जाता है — AI पूरा वीडियो देखता है, ट्रांसक्रिप्ट अलग से लाने की ज़रूरत नहीं।'
                : '1. The YouTube link goes straight to Gemini — the model watches the video, so no separate transcript step.'}
            </p>
            <p>
              {ui === 'hi'
                ? '2. AI हर टॉपिक का सही टाइमस्टैम्प, परिभाषाएँ, फ़ॉर्मूले और “याद रखो” बिंदु निकालता है।'
                : '2. The AI extracts true topic timestamps, definitions, formulas and “Yaad Rakho” points.'}
            </p>
            <p>
              {ui === 'hi'
                ? '3. वीडियो में पूछे गए सवाल Q&A बनते हैं; AI अपने सवाल नहीं जोड़ता।'
                : '3. Questions actually asked in the video become Q&A blocks; the AI never invents its own.'}
            </p>
            <p>
              {ui === 'hi'
                ? '4. MCQ, क्विक रिवीज़न और A4 PDF उसी डिवाइस पर तैयार होते हैं।'
                : '4. MCQs, quick revision and the A4 PDF are prepared on the same device.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <p className="font-bold">{t(ui, 'brand.name')} · 1.3.0</p>
            <p>{ui === 'hi' ? 'YouTube से स्टडी नोट्स — आपके फोन में, आपकी खुद की Gemini key से।' : 'YouTube study notes — on your phone, with your own Gemini key.'}</p>
            <p className="text-[11px] text-muted">React + Vite + Capacitor · local-first · no cloud database</p>
          </div>
        )}
      </Sheet>
    </>
  )
}

function Row({
  icon: Icon,
  label,
  value,
  onClick
}: {
  icon: typeof Info
  label: string
  value?: string
  onClick?: () => void
}) {
  return (
    <button className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-surface2/40 disabled:hover:bg-transparent" onClick={onClick} disabled={!onClick}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-[12.5px] font-bold">{label}</span>
      {value ? <span className="max-w-[45%] truncate text-[11px] font-medium text-muted">{value}</span> : null}
      {onClick ? <ChevronRight className="h-4 w-4 shrink-0 text-muted" /> : null}
    </button>
  )
}
