import { defineStore } from 'pinia'
import { authApi } from '@/api'
import { tokens, setAuthLostHandler } from '@/api/http'
import { clearIdleState, idleExpired, markActivity, setIdleLimit, startIdleWatch } from '@/utils/idle'

export const useAuth = defineStore('auth', {
  state: () => ({ user: null, ready: false, idledOut: false }),
  getters: {
    isAuthed: (s) => !!s.user,
    customerId: (s) => s.user?.customer?.id ?? null,
    // Billed only for leased lines: no internet plan, router or usage pages
    isLeasedLineClient: (s) => !!s.user?.customer?.isLeasedLineClient,
    name: (s) => (s.user?.customer ? `${s.user.customer.firstName} ${s.user.customer.lastName}`.trim() : s.user?.email ?? ''),
    firstName: (s) => s.user?.customer?.firstName ?? 'there',
    initials() {
      const c = this.user?.customer
      return c ? `${c.firstName?.[0] ?? ''}${c.lastName?.[0] ?? ''}`.toUpperCase() : '?'
    },
  },
  actions: {
    /** Restore a session on page load. */
    async init() {
      // Left unused longer than sign-out after inactivity allows (tab reopened, phone woken up): end it first
      if (tokens.get() && idleExpired()) {
        await this.logout()
        this.idledOut = true
      }
      if (tokens.get()) {
        try { await this.loadMe() } catch { tokens.clear(); this.user = null }
      }
      this.ready = true
    },
    async loadMe() {
      const me = await authApi.me()
      if (me.role !== 'CUSTOMER' || !me.customer) {
        throw Object.assign(new Error('This portal is for KonnectOS customers. Staff should use the admin console.'), { notCustomer: true })
      }
      setIdleLimit(me.idleTimeoutMinutes)
      this.user = me
    },
    async login(email, password, totpCode) {
      return this.startSession(await authApi.login(email, password, totpCode))
    },
    async loginWithOtp(phone, code, totpCode) {
      return this.startSession(await authApi.verifyOtp(phone, code, totpCode))
    },
    async startSession({ accessToken, refreshToken, idleTimeoutMinutes }) {
      tokens.set({ accessToken, refreshToken })
      setIdleLimit(idleTimeoutMinutes)
      markActivity(true)
      this.idledOut = false
      try {
        await this.loadMe()
      } catch (e) {
        tokens.clear()
        this.user = null
        throw e
      }
    },
    async logout() {
      const t = tokens.get()
      try { if (t?.refreshToken) await authApi.logout(t.refreshToken) } catch { /* best effort */ }
      this.clear()
    },
    clear() {
      tokens.clear()
      clearIdleState()
      this.user = null
    },
  },
})

export function wireAuthLoss(router) {
  setAuthLostHandler((reason = 'expired') => {
    const auth = useAuth()
    if (!auth.user) return
    auth.clear()
    router.replace({ name: 'login', query: reason === 'idle' ? { idle: '1' } : { expired: '1' } })
  })
}

/** Sign-out after inactivity while the portal is open: sign out (revoking the session) and say why */
export function wireIdleSignOut(router) {
  startIdleWatch(async () => {
    const auth = useAuth()
    if (!auth.user) return
    const here = router.currentRoute.value.fullPath
    await auth.logout()
    router.replace({ name: 'login', query: { idle: '1', ...(here !== '/' ? { next: here } : {}) } })
  })
}
