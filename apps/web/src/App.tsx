import { useEffect, useState, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { t } from '@/lib/i18n'
import { applyTheme, usePrefs } from '@/store/prefs'
import { useSession } from '@/store/session'
import { BottomNav } from '@/components/BottomNav'
import { Toaster } from '@/components/Toaster'
import { HomeScreen } from '@/screens/Home'
import { ProcessingScreen } from '@/screens/Processing'
import { NotesScreen } from '@/screens/Notes'
import { PracticeScreen } from '@/screens/Practice'
import { ResultScreen } from '@/screens/Result'
import { LibraryScreen } from '@/screens/Library'
import { AuthCallbackScreen, AuthScreen } from '@/screens/Auth'
import { ProfileScreen } from '@/screens/Profile'
import { PrintScreen } from '@/screens/Print'

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

function OfflineBanner() {
  const online = useOnlineStatus()
  const ui = usePrefs((s) => s.uiLang)
  const location = useLocation()
  if (online) return null
  const withNav = ['/', '/library', '/profile'].includes(location.pathname)
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
      style={{ bottom: withNav ? 'calc(5.25rem + env(safe-area-inset-bottom))' : 'calc(1rem + env(safe-area-inset-bottom))' }}
      role="status"
    >
      <span className="pointer-events-auto flex items-center gap-2 rounded-full border border-line bg-surface/95 px-3.5 py-2 text-[11.5px] font-semibold text-muted shadow-lg backdrop-blur-xl">
        <WifiOff className="h-3.5 w-3.5 text-bad" />
        {t(ui, 'common.offline')}
      </span>
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      {children}
      <BottomNav />
    </div>
  )
}

function NotFound() {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <div className="grid min-h-[80dvh] place-items-center px-6">
      <div className="text-center">
        <p className="text-[64px] font-black leading-none tracking-tighter text-accent">404</p>
        <p className="mt-3 text-[14px] font-semibold">{t(ui, 'common.error')}</p>
        <Link to="/" className="btn btn-primary mt-5">
          {t(ui, 'processing.backHome')}
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  const theme = usePrefs((s) => s.theme)
  const uiLang = usePrefs((s) => s.uiLang)
  const init = useSession((s) => s.init)

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = uiLang === 'hi' ? 'hi' : 'en'
  }, [uiLang])

  return (
    <>
      <ScrollToTop />
      <Toaster />
      <OfflineBanner />
      <Routes>
        <Route
          path="/"
          element={
            <Layout>
              <HomeScreen />
            </Layout>
          }
        />
        <Route
          path="/library"
          element={
            <Layout>
              <LibraryScreen />
            </Layout>
          }
        />
        <Route
          path="/profile"
          element={
            <Layout>
              <ProfileScreen />
            </Layout>
          }
        />
        <Route path="/processing/:jobId" element={<ProcessingScreen />} />
        <Route path="/notes/:id" element={<NotesScreen />} />
        <Route path="/practice/:id" element={<PracticeScreen />} />
        <Route path="/result/:attemptId" element={<ResultScreen />} />
        <Route path="/auth" element={<AuthScreen />} />
        <Route path="/auth/callback" element={<AuthCallbackScreen />} />
        <Route path="/print/:id" element={<PrintScreen />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}
