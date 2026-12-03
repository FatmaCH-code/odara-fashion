// Affiliate links look like  https://www.odarafashionshop.com/?ref=FATMA24  (any page works).
// We remember the code for 30 days, so the affiliate gets the sale even if the customer buys later.
const KEY = 'odara_ref'
const DAYS = 30

export function captureAffiliateRef(search) {
  try {
    const code = new URLSearchParams(search).get('ref')
    if (!code || !/^[A-Za-z0-9_-]{2,40}$/.test(code)) return
    localStorage.setItem(KEY, JSON.stringify({ code: code.toUpperCase(), at: Date.now() }))
  } catch { /* private mode etc. — just skip */ }
}

export function getAffiliateRef() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!v || !v.code) return null
    if (Date.now() - v.at > DAYS * 24 * 3600 * 1000) { localStorage.removeItem(KEY); return null }
    return v.code
  } catch { return null }
}
