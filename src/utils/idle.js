// Sign-out after inactivity (set in the staff app under Administration › Sign-out after inactivity). The limit comes from the server in the login, /auth/me and
// /auth/refresh responses (idleTimeoutMinutes, 0 = off). "Activity" is a click, key press, scroll or touch: background
// polling never counts, which is why this has to live in the browser. The last activity is kept in localStorage so every
// open tab shares it (working in one tab keeps the others signed in) and so a tab reopened later, or a phone waking up,
// sees how long it really was. The server also refuses a refresh after a long enough silence (see the backend's
// security/idleTimeout.service.js).

const LIMIT_KEY = 'cos.idle_minutes'
const LAST_KEY = 'cos.last_activity'
// No 'scroll': it also fires when a page scrolls itself (live logs), which is not a person
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove']
const WRITE_EVERY_MS = 15_000 // don't write localStorage on every mouse move
const CHECK_EVERY_MS = 30_000

let lastWrite = 0
let timer = null
let onExpire = null
// The session lives under cos.tokens (see api/http.js)
const signedIn = () => { try { return !!localStorage.getItem('cos.tokens') } catch { return false } }

/** Minutes allowed without activity; 0 = never signs out for inactivity */
export function idleLimitMinutes() {
  const n = Number(localStorage.getItem(LIMIT_KEY))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Store the limit the server sent (ignored when absent, e.g. an older server) */
export function setIdleLimit(minutes) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) return
  localStorage.setItem(LIMIT_KEY, String(minutes))
}

/** Record activity now. force skips the write throttle (sign-in, tab wake-up). */
export function markActivity(force = false) {
  const now = Date.now()
  if (!force && now - lastWrite < WRITE_EVERY_MS) return
  lastWrite = now
  localStorage.setItem(LAST_KEY, String(now))
}

/** True when the session has been left alone for longer than the limit */
export function idleExpired(now = Date.now()) {
  const minutes = idleLimitMinutes()
  if (!minutes) return false
  const last = Number(localStorage.getItem(LAST_KEY))
  // No record (a session from before this feature): start counting now instead of signing out at once
  if (!last) {
    markActivity(true)
    return false
  }
  return now - last > minutes * 60_000
}

export function clearIdleState() {
  localStorage.removeItem(LIMIT_KEY)
  localStorage.removeItem(LAST_KEY)
}

const onActivity = () => markActivity()

function check() {
  if (!signedIn()) return
  if (idleExpired()) onExpire?.(idleLimitMinutes())
}

function onVisibility() {
  // Timers are slowed or frozen in a hidden tab / sleeping phone: check the real gap as soon as it is back
  if (document.visibilityState === 'visible') check()
}

/** Start watching. expire() is called once the limit has passed while signed in. */
export function startIdleWatch(expire) {
  onExpire = expire
  if (timer) return
  ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }))
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('focus', check)
  timer = setInterval(check, CHECK_EVERY_MS)
  check()
}

/** Plain words for the sign-in page, e.g. "1 hour" or "30 minutes" */
export function describeIdleMinutes(minutes) {
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`
  return `${minutes} minutes`
}
