import { create } from 'zustand'
import { supabase, supabaseConfigured, appOrigin } from '@/lib/supabase'
import type { Profile } from '@/lib/types'

interface SessionState {
  status: 'loading' | 'ready'
  profile: Profile | null
  anonymousBlocked: boolean
  init: () => Promise<void>
  signInWithGoogle: () => Promise<void>
  sendMagicLink: (email: string) => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const GUEST: Profile = {
  id: 'local_guest',
  email: null,
  displayName: null,
  avatarUrl: null,
  isAnonymous: true
}

function mapUser(user: {
  id: string
  email?: string | null
  is_anonymous?: boolean
  user_metadata?: Record<string, unknown>
} | null): Profile | null {
  if (!user) return null
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const name =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (user.email ? user.email.split('@')[0] : null)
  return {
    id: user.id,
    email: user.email ?? null,
    displayName: name,
    avatarUrl: typeof meta.avatar_url === 'string' ? meta.avatar_url : null,
    isAnonymous: Boolean(user.is_anonymous ?? !user.email)
  }
}

let initPromise: Promise<void> | null = null

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  profile: null,
  anonymousBlocked: false,

  init: () => {
    if (initPromise) return initPromise
    initPromise = (async () => {
      if (!supabaseConfigured || !supabase) {
        set({ profile: GUEST, status: 'ready' })
        return
      }
      try {
        const { data } = await supabase.auth.getSession()
        let session = data.session
        if (!session) {
          const { data: anon, error } = await supabase.auth.signInAnonymously()
          if (error) {
            set({ profile: null, status: 'ready', anonymousBlocked: true })
            return
          }
          session = anon.session
        }
        set({ profile: mapUser(session?.user ?? null), status: 'ready' })
        supabase.auth.onAuthStateChange((_event, next) => {
          set({ profile: mapUser(next?.user ?? null) })
        })
      } catch {
        set({ profile: null, status: 'ready', anonymousBlocked: true })
      }
    })()
    return initPromise
  },

  signInWithGoogle: async () => {
    if (!supabase) return
    const options = {
      redirectTo: `${appOrigin}/auth/callback`,
      queryParams: { prompt: 'select_account' }
    }
    const { data } = await supabase.auth.getSession()
    // A guest already owns notes under the anonymous user id. Link Google to
    // that user instead of signing into a different account and losing them.
    const { error } = data.session?.user?.is_anonymous
      ? await supabase.auth.linkIdentity({ provider: 'google', options })
      : await supabase.auth.signInWithOAuth({ provider: 'google', options })
    if (error) throw error
  },

  sendMagicLink: async (email: string) => {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    if (data.session?.user?.is_anonymous) {
      // Converting an anonymous user: the confirmation link attaches this
      // email to the same user id, so guest notes stay in the library.
      const { error } = await supabase.auth.updateUser(
        { email },
        { emailRedirectTo: `${appOrigin}/auth/callback` }
      )
      if (error) throw error
      return
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${appOrigin}/auth/callback`, shouldCreateUser: true }
    })
    if (error) throw error
  },

  signOut: async () => {
    if (!supabase) {
      set({ profile: GUEST })
      return
    }
    await supabase.auth.signOut()
    try {
      const { data } = await supabase.auth.signInAnonymously()
      set({ profile: mapUser(data.user ?? null) })
    } catch {
      set({ profile: null })
    }
  },

  refresh: async () => {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      await get().init()
      return
    }
    // After linking an identity the cached access token can still carry
    // is_anonymous: true. Rotate it before the app makes new requests.
    const { data: refreshed } = await supabase.auth.refreshSession()
    set({ profile: mapUser(refreshed.session?.user ?? data.session.user) })
  }
}))
