import { useEffect, useMemo, useState } from 'react'
import { Trash2, Download, Copy, Check, Mail } from 'lucide-react'
import { adminListAffiliates, adminSetAffiliateStatus, adminDeleteAffiliate, adminAffiliateOrders } from '../../services/affiliates'
import { loadSiteSettings, adminSaveSiteSettings } from '../../services/settings'
import { downloadCsv } from '../../utils/productsCsv'

const STATUSES = [['new', 'New'], ['approved', 'Approved'], ['declined', 'Declined']]
const SITE = 'https://www.odarafashionshop.com'
const href = (link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`)
const money = (n) => `$${Number(n || 0).toFixed(2)}`
const linkFor = (code) => `${SITE}/?ref=${code}`

// A short, readable code from the person's first name: "Fatma Chellali" → FATMA24
function makeCode(name) {
  const base = (name || '').normalize('NFD').replace(/[^A-Za-z]/g, ' ').trim().split(/\s+/)[0] || 'ODARA'
  return `${base.toUpperCase().slice(0, 10)}${Math.floor(10 + Math.random() * 90)}`
}

// A sale counts once it's paid and not cancelled.
const counts = (o) => o.payment_status === 'paid' && o.status !== 'cancelled'

export default function AffiliatesPanel() {
  const [rows, setRows] = useState([])
  const [orders, setOrders] = useState([])        // null = tracking SQL not installed yet
  const [settings, setSettings] = useState(null)
  const [commission, setCommission] = useState('10')
  const [savingRate, setSavingRate] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(null)

  const load = async () => {
    try {
      const [apps, ords, s] = await Promise.all([adminListAffiliates(), adminAffiliateOrders(), loadSiteSettings(true)])
      setRows(apps)
      setOrders(ords)
      setSettings(s)
      setCommission(String(s.affiliate?.commission ?? 10))
      setError('')
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  // People approved before links existed get their link automatically (once tracking is installed).
  useEffect(() => {
    if (orders === null) return
    rows.filter(r => r.status === 'approved' && !r.code).forEach(r => setStatus(r, 'approved'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, rows.length])

  const rate = Number(settings?.affiliate?.commission ?? 10)
  const stats = useMemo(() => {
    const by = {}
    for (const o of orders || []) {
      if (!counts(o)) continue
      const k = String(o.affiliate_code).toUpperCase()
      const sold = Number(o.total_amount || 0) - Number(o.shipping_amount || 0)
      by[k] = by[k] || { sales: 0, sold: 0 }
      by[k].sales += 1
      by[k].sold += sold
    }
    return by
  }, [orders])
  const statFor = (code) => (code && stats[String(code).toUpperCase()]) || { sales: 0, sold: 0 }

  const setStatus = async (row, status) => {
    setError('')
    // Approving gives the affiliate their personal link (code) — once.
    let code = row.code
    for (let attempt = 0; attempt < 3; attempt++) {
      const newCode = status === 'approved' && !code ? makeCode(row.name) : null
      try {
        await adminSetAffiliateStatus(row.id, status, newCode)
        if (newCode) code = newCode
        setRows(r => r.map(x => (x.id === row.id ? { ...x, status, code } : x)))
        return
      } catch (err) {
        if (err.message === 'DUPLICATE_CODE') continue   // that code is taken — try another
        setError(err.message)
        return
      }
    }
    setError('Could not create a unique code — please try again.')
  }

  const remove = async (row) => {
    if (!window.confirm(`Delete the application from ${row.name}?`)) return
    try { await adminDeleteAffiliate(row.id); load() } catch (err) { setError(err.message) }
  }

  const copy = async (code) => {
    try { await navigator.clipboard.writeText(linkFor(code)) } catch { window.prompt('Copy this link:', linkFor(code)); return }
    setCopied(code)
    setTimeout(() => setCopied(null), 1800)
  }

  const mailto = (row) => {
    const subject = 'Welcome to the Odara Affiliate Program'
    const body = `Hi ${row.name.split(' ')[0]},\n\nGreat news — your application to become an Odara Affiliate has been approved!\n\nHere is your personal affiliate link:\n${linkFor(row.code)}\n\nShare it with your community. When someone shops through your link (within 30 days), the sale is credited to you and you earn ${rate}% commission on eligible sales.\n\nWelcome to Odara!\n`
    return `mailto:${row.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  const saveRate = async () => {
    const v = Math.min(90, Math.max(0, parseFloat(commission) || 0))
    setSavingRate(true)
    try {
      const fresh = await loadSiteSettings(true)
      const next = { ...fresh, affiliate: { ...fresh.affiliate, commission: v } }
      await adminSaveSiteSettings(next)
      setSettings(next)
      setCommission(String(v))
    } catch (err) {
      setError(err.message)
    }
    setSavingRate(false)
  }

  const exportCsv = () => downloadCsv(
    [['Name', 'Email', 'Social media', 'Products to feature', 'Status', 'Affiliate link', 'Paid sales', 'Amount sold ($)', `Commission ${rate}% ($)`, 'Applied on'],
      ...rows.map(r => {
        const s = statFor(r.code)
        return [r.name, r.email, r.social_link, r.products || '', r.status, r.code ? linkFor(r.code) : '', s.sales, s.sold.toFixed(2), (s.sold * rate / 100).toFixed(2), new Date(r.created_at).toLocaleDateString()]
      })],
    'odara-affiliates.csv',
  )

  if (loading) return <p className="text-2C2C2C/50">Loading…</p>
  const newCount = rows.filter(r => r.status === 'new').length
  const totals = Object.values(stats).reduce((t, s) => ({ sales: t.sales + s.sales, sold: t.sold + s.sold }), { sales: 0, sold: 0 })

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-playfair">Affiliates ({rows.length})</h1>
          <p className="text-sm text-2C2C2C/50">Applications from the “Become an Odara Affiliate” page{newCount ? ` — ${newCount} new` : ''}.</p>
        </div>
        {rows.length > 0 && (
          <button className="admin-btn-secondary flex items-center gap-2" onClick={exportCsv}>
            <Download className="w-4 h-4" /> Export CSV
          </button>
        )}
      </div>
      {error && <div className="admin-notice mb-6">{error}</div>}
      {orders === null && (
        <div className="admin-notice mb-6">
          To give approved affiliates their personal link and track their sales, run <strong>sql/affiliate_tracking.sql</strong> once in Supabase → SQL Editor.
        </div>
      )}

      <div className="aff-admin-top">
        <div className="aff-admin-how">
          <strong>How it works</strong>
          <ol>
            <li>Set a status to <b>Approved</b> → the affiliate gets a personal link.</li>
            <li>Send it with <b>Email link</b> (or copy it).</li>
            <li>Anyone who shops within 30 days of clicking it is credited to them — sales and commission show here.</li>
          </ol>
        </div>
        <div className="aff-admin-stats">
          <div><span>Paid sales via affiliates</span><strong>{totals.sales}</strong></div>
          <div><span>Amount sold</span><strong>{money(totals.sold)}</strong></div>
          <div>
            <span>Commission %</span>
            <div className="flex items-center gap-2 mt-1">
              <input className="admin-input aff-admin-rate" type="number" min="0" max="90" value={commission} onChange={(e) => setCommission(e.target.value)} />
              <button className="admin-btn-secondary" onClick={saveRate} disabled={savingRate || String(rate) === commission}>{savingRate ? '…' : 'Save'}</button>
            </div>
          </div>
        </div>
      </div>

      <div className="admin-table-wrap">
        {rows.length === 0 ? (
          <p className="text-2C2C2C/45 text-center py-16">No applications yet — they appear here when someone applies on the Affiliate page.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr><th>Name</th><th>Social media</th><th>Products to feature</th><th>Status</th><th>Affiliate link</th><th>Sales</th><th>Commission</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const s = statFor(r.code)
                return (
                  <tr key={r.id}>
                    <td>
                      <span className="font-medium block">{r.name}</span>
                      <a className="text-xs text-2C2C2C/60 underline" href={`mailto:${r.email}`}>{r.email}</a>
                      <span className="block text-xs text-2C2C2C/40">{new Date(r.created_at).toLocaleDateString()}</span>
                    </td>
                    <td className="text-sm"><a className="underline break-all" href={href(r.social_link)} target="_blank" rel="noopener noreferrer">{r.social_link}</a></td>
                    <td className="text-sm text-2C2C2C/70 max-w-xs whitespace-pre-wrap">{r.products || '—'}</td>
                    <td>
                      <select className={`admin-input affiliate-status is-${r.status}`} value={r.status} onChange={(e) => setStatus(r, e.target.value)}>
                        {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    <td>
                      {r.status === 'approved' && r.code ? (
                        <div className="aff-admin-link">
                          <code>?ref={r.code}</code>
                          <div className="flex gap-2 mt-1">
                            <button type="button" className="admin-btn-secondary aff-admin-btn" onClick={() => copy(r.code)}>
                              {copied === r.code ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy link</>}
                            </button>
                            <a className="admin-btn-secondary aff-admin-btn" href={mailto(r)}><Mail className="w-3.5 h-3.5" /> Email link</a>
                          </div>
                        </div>
                      ) : r.status === 'approved' ? (
                        <span className="text-xs text-2C2C2C/50">Run sql/affiliate_tracking.sql, then set Approved again</span>
                      ) : (
                        <span className="text-xs text-2C2C2C/40">Approve to create a link</span>
                      )}
                    </td>
                    <td className="text-sm whitespace-nowrap">
                      {r.code ? <><strong>{s.sales}</strong> · {money(s.sold)}</> : '—'}
                    </td>
                    <td className="text-sm whitespace-nowrap font-medium">{r.code ? money(s.sold * rate / 100) : '—'}</td>
                    <td>
                      <button onClick={() => remove(r)} className="admin-icon-btn admin-icon-btn-danger" aria-label="Delete"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-2C2C2C/45 mt-3">Sales = paid orders (not cancelled) placed through the affiliate's link; amount sold excludes shipping. Commission is calculated here — pay it to the affiliate yourself.</p>
    </div>
  )
}
