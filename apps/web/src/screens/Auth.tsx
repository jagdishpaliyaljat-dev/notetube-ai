import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { supabaseConfigured } from '@/lib/supabase'
import { t } from '@/lib/i18n'
import { usePrefs } from '@/store/prefs'
import { useSession } from '@/store/session'
import { toast } from '@/store/toasts'
import { Logo, Wordmark } from '@/components/Brand'
import { Spinner } from '@/components/StateViews'
import { Screen } from '@/components/Screen'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z" />
    </svg>
  )
}

export function AuthScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const profile = useSession((s) => s.profile)
  const signInWithGoogle = useSession((s) => s.signInWithGoogle)
  const sendMagicLink = useSession((s) => s.sendMagicLink)
  const signOut = useSession((s) => s.signOut)
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState<'google' | 'email' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const signedIn = Boolean(profile && !profile.isAnonymous)
  const demo = !supabaseConfigured

  const google = async () => {
    if (!supabaseConfigured) return
    setBusy('google')
    setError(null)
    try {
      await signInWithGoogle()
    } catch {
      setError(t(ui, 'auth.error'))
      setBusy(null)
    }
  }

  const submitEmail = async () => {
    if (!supabaseConfigured) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(t(ui, 'auth.invalidEmail'))
      return
    }
    setBusy('email')
    setError(null)
    try {
      await sendMagicLink(email.trim())
      setSent(true)
    } catch {
      setError(t(ui, 'auth.error'))
    } finally {
      setBusy(null)
    }
  }

  const guest = () => {
    navigate(-1)
  }

  return (
    <Screen className="pb-10">
      <header className="flex h-14 items-center">
        <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={() => navigate(-1)} aria-label={t(ui, 'common.back')}>
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>

      <div className="mx-auto mt-6 max-w-[420px] text-center">
        <div className="flex justify-center">
          <Logo size={58} />
        </div>
        <h1 className="mt-4 text-[26px] font-black tracking-tight">{signedIn ? profile?.displayName || t(ui, 'profile.title') : t(ui, 'auth.title')}</h1>
        <p className="mx-auto mt-2 max-w-[330px] text-[13px] leading-relaxed text-muted">
          {signedIn
            ? profile?.email
            : !demo && profile?.isAnonymous
              ? t(ui, 'auth.upgradeSubtitle')
              : t(ui, 'auth.subtitle')}
        </p>
      </div>

      {demo ? (
        <div className="mt-5 flex gap-2.5 rounded-2xl border border-line bg-surface2/60 p-3.5 text-left">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div>
            <p className="text-[12px] font-bold text-ink">{t(ui, 'home.mock')}</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{t(ui, 'home.mockSub')}</p>
          </div>
        </div>
      ) : null}

      {signedIn ? (
        <div className="mx-auto mt-6 max-w-[420px]">
          <div className="card p-4">
            <div className="flex items-center gap-3">
              {profile?.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
              ) : (
                <span className="grid h-11 w-11 place-items-center rounded-full bg-accent text-lg font-extrabold text-accent-ink">
                  {(profile?.displayName || 'N').slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{profile?.displayName}</p>
                <p className="truncate text-[11.5px] text-muted">{profile?.email}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-good-soft px-2 py-1 text-[10px] font-extrabold text-good">
                <Check className="h-3 w-3" /> {t(ui, 'common.saved')}
              </span>
            </div>
          </div>
          <button className="btn btn-soft mt-3 w-full" onClick={() => navigate('/')}>
            {t(ui, 'common.done')}
          </button>
          <button
            className="btn btn-ghost mt-1 w-full text-[13px] text-bad"
            onClick={async () => {
              await signOut()
              toast(t(ui, 'auth.guest'), 'info')
            }}
          >
            {t(ui, 'auth.signOut')}
          </button>
        </div>
      ) : sent ? (
        <div className="mx-auto mt-6 max-w-[420px]">
          <div className="card p-6 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-good-soft text-good">
              <Mail className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-[17px] font-extrabold">{t(ui, 'auth.linkSent')}</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t(ui, 'auth.linkSentSub', { email })}</p>
            <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/')}>
              {t(ui, 'common.done')}
            </button>
            <button className="btn btn-ghost mt-1 w-full text-[13px]" onClick={() => setSent(false)}>
              {t(ui, 'auth.emailLabel')}
            </button>
          </div>
        </div>
      ) : (
        <div className="mx-auto mt-6 max-w-[420px]">
          <button
            className="btn btn-outline h-12 w-full gap-2.5 bg-surface text-[14px]"
            onClick={() => void google()}
            disabled={demo || busy !== null}
          >
            {busy === 'google' ? <Spinner className="h-4 w-4" /> : <GoogleIcon />}
            {t(ui, 'auth.google')}
          </button>

          <div className="my-4 flex items-center gap-3 text-[10.5px] font-bold uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" />
            {t(ui, 'auth.or')}
            <span className="h-px flex-1 bg-line" />
          </div>

          <label className="label" htmlFor="auth-email">
            {t(ui, 'auth.emailLabel')}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              className="field pl-10"
              placeholder={t(ui, 'auth.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submitEmail()
              }}
            />
          </div>
          {error ? <p className="mt-1.5 text-[11.5px] font-medium text-bad">{error}</p> : null}
          <button className="btn btn-primary mt-2.5 h-12 w-full" onClick={() => void submitEmail()} disabled={demo || busy !== null}>
            {busy === 'email' ? <Spinner className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
            {t(ui, 'auth.sendLink')}
          </button>

          <button className="btn btn-ghost mt-2 w-full text-[13px]" onClick={guest}>
            {t(ui, 'auth.guest')}
          </button>

          <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-[10.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t(ui, 'auth.anonymousNote')}
          </p>
        </div>
      )}

      <p className="mx-auto mt-6 max-w-[380px] text-center text-[10px] leading-relaxed text-muted">{t(ui, 'auth.terms')}</p>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-muted">
        <Wordmark size={12} /> · v1.0
      </p>
    </Screen>
  )
}

export function AuthCallbackScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const init = useSession((s) => s.init)
  const refresh = useSession((s) => s.refresh)
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      // A failed OAuth/link redirect comes back with error params instead of
      // a session. Show it instead of silently returning to the guest account.
      const params = new URLSearchParams(window.location.hash.replace(/^#/, '') || window.location.search)
      const errorCode = params.get('error_code') || params.get('error')
      if (errorCode) {
        toast(t(ui, errorCode === 'identity_already_exists' ? 'auth.linkAlreadyUsed' : 'auth.error'), 'error')
        if (!cancelled) navigate('/auth', { replace: true })
        return
      }
      await init()
      await refresh()
      if (!cancelled) window.setTimeout(() => navigate('/', { replace: true }), 600)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [init, refresh, navigate, ui])

  return (
    <div className="grid min-h-[70dvh] place-items-center px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Spinner className="h-6 w-6 text-accent" />
        <p className="text-[13px] font-medium text-muted">{ui === 'hi' ? 'साइन इन हो रहा है…' : 'Signing you in…'}</p>
      </div>
    </div>
  )
}
