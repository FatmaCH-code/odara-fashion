import { useEffect, useState } from 'react'
import { Trash2, Download } from 'lucide-react'
import { adminListAffiliates, adminSetAffiliateStatus, adminDeleteAffiliate } from '../../services/affiliates'
import { downloadCsv } from '../../utils/productsCsv'

const STATUSES = [['new', 'New'], ['approved', 'Approved'], ['declined', 'Declined']]
const href = (link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`)

export default function AffiliatesPanel() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    try {
      setRows(await adminListAffiliates())
      setError('')
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const setStatus = async (id, status) => {
    setRows(r => r.map(x => (x.id === id ? { ...x, status } : x)))
    try { await adminSetAffiliateStatus(id, status) } catch (err) { setError(err.message); load() }
  }

  const remove = async (row) => {
    if (!window.confirm(`Delete the application from ${row.name}?`)) return
    try { await adminDeleteAffiliate(row.id); load() } catch (err) { setError(err.message) }
  }

  const exportCsv = () => downloadCsv(
    [['Name', 'Email', 'Social media', 'Products to feature', 'Status', 'Applied on'],
      ...rows.map(r => [r.name, r.email, r.social_link, r.products || '', r.status, new Date(r.created_at).toLocaleDateString()])],
    'odara-affiliates.csv',
  )

  if (loading) return <p className="text-2C2C2C/50">Loading…</p>
  const newCount = rows.filter(r => r.status === 'new').length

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

      <div className="admin-table-wrap">
        {rows.length === 0 ? (
          <p className="text-2C2C2C/45 text-center py-16">No applications yet — they appear here when someone applies on the Affiliate page.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr><th>Name</th><th>Social media</th><th>Products to feature</th><th>Date</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td>
                    <span className="font-medium block">{r.name}</span>
                    <a className="text-xs text-2C2C2C/60 underline" href={`mailto:${r.email}`}>{r.email}</a>
                  </td>
                  <td className="text-sm"><a className="underline break-all" href={href(r.social_link)} target="_blank" rel="noopener noreferrer">{r.social_link}</a></td>
                  <td className="text-sm text-2C2C2C/70 max-w-xs whitespace-pre-wrap">{r.products || '—'}</td>
                  <td className="text-2C2C2C/60 text-xs">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td>
                    <select className={`admin-input affiliate-status is-${r.status}`} value={r.status} onChange={(e) => setStatus(r.id, e.target.value)}>
                      {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                  <td>
                    <button onClick={() => remove(r)} className="admin-icon-btn admin-icon-btn-danger" aria-label="Delete"><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
