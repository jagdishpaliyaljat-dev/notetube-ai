import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  FlaskConical,
  Info,
  LogOut,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Target,
  Trash2,
  User
} from 'lucide-react'
import { api, isMockMode, resetMockData } from '@/lib/api'
import { t } from '@/lib/i18n'
import { applyTheme, usePrefs } from '@/store/prefs'
import { useSession } from '@/store/session'
import type { NotesLang, ThemePref, UiLang } from '@/lib/types'
import { supabaseConfigured } from '@/lib/supabase'
import { Header } from '@/components/Header'
import { Screen } from '@/components/Screen'
import { Segmented } from '@/components/Segmented'
import { Sheet } from '@/components/Sheet'
import { ThemeButton } from '@/components/ThemeButton'
import { toast } from '@/store/toasts'

export function ProfileScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const notesLang = usePrefs((s) => s.notesLang)
  const theme = usePrefs((s) => s.theme)
  const timer = usePrefs((s) => s.timer)
  const setUiLang = usePrefs((s) => s.setUiLang)
  const setNotesLang = usePrefs((s) => s.setNotesLang)
  const setTheme = usePrefs((s) => s.setTheme)
  const setTimer = usePrefs((s) => s.setTimer)
  const profile = useSession((s) => s.profile)
  const signOut = useSession((s) => s.signOut)
  const [sheet, setSheet] = useState<'about' | 'privacy' | 'how' | 'reset' | null>(null)
  const navigate = useNavigate()

  const statsQuery = useQuery({ queryKey: ['stats'], queryFn: () => api.getStats(), staleTime: 30_000 })
  const quotaQuery = useQuery({ queryKey: ['quota'], queryFn: () => api.getQuota(), staleTime: 30_000 })

  const stats = statsQuery.data
  const quota = quotaQuery.data
  const usedPct = quota ? Math.min(100, Math.round((quota.used / Math.max(1, quota.limit)) * 100)) : 0
  const signedIn = Boolean(profile && !profile.isAnonymous)
  const initial = (profile?.displayName || profile?.email || 'N').slice(0, 1).toUpperCase()

  const changeTheme = (next: ThemePref) => {
    setTheme(next)
    applyTheme(next)
  }

  const doReset = () => {
    resetMockData()
    window.location.reload()
  }

  return (
    <>
      <Header right={<ThemeButton />} />
      <Screen className="pb-nav">
        <h1 className="text-[26px] font-black tracking-tight">{t(ui, 'profile.title')}</h1>

        <section className="card mt-3 flex items-center gap-3 p-4">
          {signedIn && profile?.avatarUrl ? (
            <img src={profile.avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-[color-mix(in_srgb,var(--c-accent)_60%,#1e1b4b)] text-xl font-black text-accent-ink">
              {initial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold">{signedIn ? profile?.displayName || t(ui, 'profile.title') : t(ui, 'profile.guest')}</p>
            <p className="truncate text-[11.5px] text-muted">{signedIn ? profile?.email : t(ui, 'profile.guestSub')}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-surface2 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-muted">
              {signedIn ? <Check className="h-2.5 w-2.5 text-good" /> : <User className="h-2.5 w-2.5" />}
              {signedIn ? t(ui, 'auth.signIn') : t(ui, 'common.guest')}
            </span>
          </div>
          {!signedIn ? (
            <Link to="/auth" className="btn btn-primary h-9 shrink-0 px-3 text-[11.5px]">
              {t(ui, 'home.signIn')}
            </Link>
          ) : null}
        </section>

        <section className="card mt-2.5 grid grid-cols-3 divide-x divide-line">
          {[
            { icon: BookOpen, value: stats?.notes ?? 0, label: t(ui, 'profile.statsNotes') },
            { icon: Target, value: stats?.attempts ?? 0, label: t(ui, 'profile.statsAttempts') },
            { icon: BarChart3, value: stats?.avgAccuracy === null || stats?.avgAccuracy === undefined ? '—' : `${stats.avgAccuracy}%`, label: t(ui, 'profile.statsAccuracy') }
          ].map(({ icon: Icon, value, label }, i) => (
            <div key={i} className="px-2 py-3 text-center">
              <Icon className="mx-auto h-4 w-4 text-accent" />
              <p className="mt-1 text-[18px] font-extrabold tabular-nums leading-tight">{value}</p>
              <p className="text-[9.5px] font-bold uppercase tracking-wide text-muted">{label}</p>
            </div>
          ))}
        </section>

        <section className="mt-3 rounded-2xl border border-accent/20 bg-gradient-to-br from-accent-soft/80 to-surface p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-accent-ink">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[12.5px] font-extrabold">{t(ui, 'profile.quotaTitle')}</p>
                <p className="text-[10.5px] text-muted">{quota ? t(ui, 'profile.quotaSub', { used: quota.used, limit: quota.limit }) : '—'}</p>
              </div>
            </div>
            <span className="shrink-0 text-[11px] font-bold tabular-nums text-accent">
              {quota ? `${quota.remaining} / ${quota.limit}` : '—'}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${usedPct}%` }} />
          </div>
          <p className="mt-1.5 text-[9.5px] font-medium text-muted">{t(ui, 'profile.quotaReset')}</p>
        </section>

        <h2 className="mb-2 mt-5 px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{t(ui, 'profile.settings')}</h2>

        <div className="card divide-y divide-line/70">
          <div className="p-3.5">
            <p className="mb-2 text-[12.5px] font-bold">{t(ui, 'profile.uiLang')}</p>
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
              ).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  onClick={() => changeTheme(value)}
                  aria-pressed={theme === value}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold transition-all ${
                    theme === value ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-muted'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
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
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${timer ? 'bg-accent' : 'bg-line'}`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] duration-200 ${timer ? 'left-[22px]' : 'left-0.5'}`}
              />
            </button>
          </div>
        </div>

        <h2 className="mb-2 mt-5 px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{t(ui, 'profile.about')}</h2>
        <div className="card divide-y divide-line/70">
          <Row icon={Info} label={t(ui, 'profile.howNotes')} onClick={() => setSheet('how')} />
          <Row icon={Shield} label={t(ui, 'profile.privacy')} onClick={() => setSheet('privacy')} />
          <Row icon={FlaskConical} label={t(ui, 'profile.mode')} value={isMockMode ? t(ui, 'profile.modeMock') : t(ui, 'profile.modeLive')} />
          <Row icon={Info} label={t(ui, 'profile.version')} value="1.0.0" />
        </div>

        {isMockMode ? (
          <button className="btn btn-ghost mt-3 w-full gap-2 text-[12px] text-muted" onClick={() => setSheet('reset')}>
            <Trash2 className="h-3.5 w-3.5" />
            {ui === 'hi' ? 'डेमो डेटा रीसेट करें' : 'Reset demo data'}
          </button>
        ) : null}

        {signedIn ? (
          <button
            className="btn btn-soft mt-3 w-full gap-2 text-[13px] text-bad"
            onClick={async () => {
              await signOut()
              toast(t(ui, 'auth.guest'), 'info')
              navigate('/')
            }}
          >
            <LogOut className="h-4 w-4" /> {t(ui, 'auth.signOut')}
          </button>
        ) : supabaseConfigured ? (
          <Link to="/auth" className="btn btn-outline mt-3 w-full text-[13px]">
            {t(ui, 'profile.signInCta')}
          </Link>
        ) : null}

        <p className="mt-6 text-center text-[10px] leading-relaxed text-muted">
          NoteTube AI · {ui === 'hi' ? 'पढ़ाई के लिए बना' : 'built for studying'} · {new Date().getFullYear()}
        </p>
      </Screen>

      <Sheet
        open={Boolean(sheet)}
        onClose={() => setSheet(null)}
        title={sheet === 'privacy' ? t(ui, 'profile.privacy') : sheet === 'how' ? t(ui, 'profile.howNotes') : sheet === 'reset' ? (ui === 'hi' ? 'डेमो डेटा रीसेट करें' : 'Reset demo data') : t(ui, 'profile.about')}
        closeLabel={t(ui, 'a11y.close')}
        footer={
          sheet === 'reset' ? (
            <>
              <button className="btn btn-soft flex-1" onClick={() => setSheet(null)}>
                {t(ui, 'common.cancel')}
              </button>
              <button className="btn btn-primary flex-1 bg-bad shadow-none" onClick={doReset}>
                {t(ui, 'common.delete')}
              </button>
            </>
          ) : (
            <button className="btn btn-soft w-full" onClick={() => setSheet(null)}>
              {t(ui, 'common.close')}
            </button>
          )
        }
      >
        {sheet === 'reset' ? (
          <p>{ui === 'hi' ? 'सारे डेमो नोट्स, प्रयास और लिमिट रीसेट हो जाएँगे।' : 'All demo notes, attempts and daily usage will be cleared.'}</p>
        ) : sheet === 'privacy' ? (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <p>{ui === 'hi' ? 'हम सिर्फ़ आपका ईमेल (साइन इन पर) और आपके बनाए नोट्स सेव करते हैं। AI नोट्स बनाने के लिए वीडियो का ट्रांसक्रिप्ट प्रोसेसर को भेजा जाता है।' : 'We store only your email (if you sign in) and the notes you create. To generate notes, the video transcript is sent to the configured AI provider.'}</p>
            <p>{ui === 'hi' ? 'आपकी API keys सिर्फ़ सर्वर पर रहती हैं, ब्राउज़र में कभी नहीं।' : 'API keys live only on the server and are never shipped to the browser.'}</p>
            <p>{ui === 'hi' ? 'कोई भी नोट आपकी लाइब्रेरी से डिलीट किया जा सकता है।' : 'Any note can be deleted from your library at any time.'}</p>
          </div>
        ) : sheet === 'how' ? (
          <div className="space-y-2.5 text-[13px] leading-relaxed">
            <p>{ui === 'hi' ? '1. YouTube कैप्शन या AI ऑडियो लेयर से ट्रांसक्रिप्ट निकाला जाता है।' : '1. We pull the transcript from YouTube captions or an AI audio layer.'}</p>
            <p>{ui === 'hi' ? '2. लंबे वीडियो टाइमस्टैम्प वाले हिस्सों में बाँटे जाते हैं।' : '2. Long videos are split into timestamped chunks.'}</p>
            <p>{ui === 'hi' ? '3. हर हिस्से से नोट्स, परिभाषाएँ, फ़ॉर्मूले और “याद रखो” बनते हैं।' : '3. Each chunk produces notes, definitions, formulas and “Yaad Rakho” points.'}</p>
            <p>{ui === 'hi' ? '4. आखिर में MCQ और PDF जुड़ते हैं।' : '4. Finally the MCQs and PDF are assembled.'}</p>
          </div>
        ) : (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <p>{t(ui, 'home.mockSub')}</p>
            <p className="text-[11px] text-muted">NoteTube AI v1.0 · React + Supabase + Gemini-compatible AI</p>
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
    <button className="flex w-full items-center gap-3 p-3.5 text-left" onClick={onClick} disabled={!onClick}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface2 text-muted">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-[12.5px] font-semibold">{label}</span>
      {value ? <span className="max-w-[45%] truncate text-[11px] text-muted">{value}</span> : null}
      {onClick ? <ChevronRight className="h-4 w-4 shrink-0 text-muted" /> : null}
    </button>
  )
}
