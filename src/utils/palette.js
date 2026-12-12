import { API_ROOT } from '@/api/http'

// Colour scheme chosen by staff under Administration → Appearance (public GET /appearance, portalPalette).
// index.html applies the last one used before the first paint; this checks the server for a newer choice.
export const PALETTE_KEY = 'cos.palette'
export const DEFAULT_PALETTE = 'green'

export function applyPalette(id) {
  const p = id || DEFAULT_PALETTE
  document.documentElement.dataset.palette = p
  try { localStorage.setItem(PALETTE_KEY, p) } catch { /* private mode: this visit only */ }
  const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta && brand) meta.setAttribute('content', brand)
}

export async function loadPalette() {
  try {
    const res = await fetch(`${API_ROOT}/api/v1/appearance`, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`the server answered ${res.status}`)
    const { data } = await res.json()
    if (data?.portalPalette) applyPalette(data.portalPalette)
  } catch (err) {
    // Not fatal: keep the scheme already on the page (last one used, or Safari green).
    console.warn(`Could not load the colour scheme, keeping "${document.documentElement.dataset.palette}": ${err.message}`)
  }
}
