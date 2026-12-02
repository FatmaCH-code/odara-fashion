import { useEffect, useMemo, useState } from 'react'
import { loadSiteSettings, adminSaveSiteSettings } from '../../services/settings'
import { ZONES, DEFAULT_ZONE_FEES, DEFAULT_INTERNATIONAL_FEE } from '../../utils/shippingZones'
import { adminListProducts, adminSetProductSale } from '../../services/products'
import { isFashion } from '../../utils/categories'

const Toggle = ({ on, onChange, label }) => (
  <button type="button" className={`admin-toggle ${on ? 'is-on' : ''}`} onClick={() => onChange(!on)} aria-label={label} aria-pressed={on}>
    <span className="admin-toggle-knob" />
  </button>
)

export default function OffersPanel() {
  const [form, setForm] = useState(null)
  const [savedJson, setSavedJson] = useState('')   // what's in the database, to spot unsaved changes
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [products, setProducts] = useState([])
  const [giftSearch, setGiftSearch] = useState('')
  const [saleSearch, setSaleSearch] = useState('')

  useEffect(() => { loadSiteSettings(true).then(f => { setForm(f); setSavedJson(JSON.stringify(f)) }) }, [])
  useEffect(() => { adminListProducts().then(setProducts).catch(() => {}) }, [])

  const dirty = useMemo(() => !!form && JSON.stringify(form) !== savedJson, [form, savedJson])
  // Warn before closing / reloading the tab with unsaved offers.
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (!form) return <p className="text-2C2C2C/50">Loading…</p>

  const setOffer = (patch) => setForm(f => ({ ...f, welcomeOffer: { ...f.welcomeOffer, ...patch } }))
  const setBar = (patch) => setForm(f => ({ ...f, announcement: { ...f.announcement, ...patch } }))
  const setShip = (patch) => setForm(f => ({ ...f, shipping: { ...f.shipping, ...patch } }))
  const setBogo = (patch) => setForm(f => ({ ...f, bogo: { ...f.bogo, ...patch } }))
  const setSale = (patch) => setForm(f => ({ ...f, sale: { ...f.sale, ...patch } }))

  // ---- "% off" sale ----
  const salePct = Math.min(90, Math.max(1, parseInt(form.sale.percent) || 0))
  const saleIds = (form.sale.ids || []).map(Number)
  const appliedIds = (form.sale.applied || []).map(Number)
  const toggleSale = (id) => setSale({ ids: saleIds.includes(id) ? saleIds.filter(x => x !== id) : [...saleIds, id] })
  const saleItems = saleIds.map(id => products.find(p => Number(p.id) === id)).filter(Boolean)
  // The full price of a product, even if it's currently discounted.
  const fullPrice = (p) => (p.originalPrice && (appliedIds.includes(Number(p.id)) || p.originalPrice > p.price)) ? p.originalPrice : p.price
  const salePrice = (base) => Math.round(base * (100 - salePct)) / 100
  const sq = saleSearch.trim().toLowerCase()
  const salePickable = products
    .filter(p => Number(p.price) > 0)
    .filter(p => !sq || p.name.toLowerCase().includes(sq) || (p.category || '').toLowerCase().includes(sq))
    .sort((a, b) => a.name.localeCompare(b.name))

  const giftIds = (form.bogo.freeIds || []).map(Number)
  const toggleGift = (id) => setBogo({ freeIds: giftIds.includes(id) ? giftIds.filter(x => x !== id) : [...giftIds, id] })
  const gifts = giftIds.map(id => products.find(p => Number(p.id) === id)).filter(Boolean)
  const q = giftSearch.trim().toLowerCase()
  // Clothing first (that's what the offer is about), then everything else.
  const pickable = products
    .filter(p => Number(p.price) > 0)
    .filter(p => !q || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q))
    .sort((a, b) => Number(isFashion(b)) - Number(isFashion(a)) || a.name.localeCompare(b.name))

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const percent = Math.min(90, Math.max(1, parseInt(form.welcomeOffer.percent) || 10))
      const code = (form.welcomeOffer.code || '').trim().toUpperCase().replace(/\s+/g, '') || 'WELCOME10'
      const delaySeconds = Math.min(120, Math.max(1, parseInt(form.welcomeOffer.delaySeconds) || 6))
      const flatFee = Math.min(500, Math.max(0, parseFloat(form.shipping.flatFee) || 0))
      const freeOver = Math.max(0, parseFloat(form.shipping.freeOver) || 0)
      const zones = ZONES.map((_, i) => Math.min(500, Math.max(0, parseFloat((form.shipping.zones || [])[i]) || 0)))
      const international = Math.min(500, Math.max(0, parseFloat(form.shipping.international) || 0))
      // Only keep gift ids that still exist (a deleted product can't be a gift).
      const freeIds = [...new Set(giftIds)].filter(id => !products.length || products.some(p => Number(p.id) === id))
      if (form.bogo.enabled && freeIds.length === 0) throw new Error('Pick at least one free gift piece for “Buy one, get one free”, or switch it off.')

      // "% off" sale: put the chosen products on sale, take the others back to full price.
      const exists = (id) => products.some(p => Number(p.id) === id)
      const chosen = [...new Set(saleIds)].filter(exists)
      if (form.sale.enabled && chosen.length === 0) throw new Error('Pick at least one product for the % off sale, or switch it off.')
      if (form.sale.enabled && !parseInt(form.sale.percent)) throw new Error('Enter the sale % (for example 30).')
      const wanted = form.sale.enabled ? chosen : []
      if ((wanted.length || appliedIds.length) && !products.length) throw new Error('Products are still loading — try again in a second.')
      let applied = appliedIds.filter(exists)
      let saleError = null
      try {
        for (const id of applied.filter(id => !wanted.includes(id))) {
          const p = products.find(x => Number(x.id) === id)
          if (p.originalPrice) await adminSetProductSale(id, { price: p.originalPrice, originalPrice: null, isSale: false })
          applied = applied.filter(x => x !== id)
        }
        for (const id of wanted) {
          const p = products.find(x => Number(x.id) === id)
          const base = fullPrice(p)
          const price = salePrice(base)
          if (p.price !== price || p.originalPrice !== base || !p.isSale) {
            await adminSetProductSale(id, { price, originalPrice: base, isSale: true })
          }
          if (!applied.includes(id)) applied.push(id)
        }
      } catch (err) {
        saleError = err   // still save what was done, so the next save can finish the job
      }

      const next = {
        ...form,
        welcomeOffer: { ...form.welcomeOffer, percent, code, delaySeconds },
        shipping: { flatFee, freeOver, byZone: form.shipping.byZone !== false, zones, international },
        bogo: { enabled: !!form.bogo.enabled, freeIds },
        sale: { enabled: !!form.sale.enabled, percent: salePct, ids: chosen, applied },
      }
      await adminSaveSiteSettings(next)
      setForm(next)
      setSavedJson(JSON.stringify(next))
      adminListProducts().then(setProducts).catch(() => {})
      if (saleError) throw new Error(`Saved, but some sale prices couldn't be updated: ${saleError.message}. Press Save again.`)
      setMessage('Saved — the site updates on the next page load.')
    } catch (err) {
      setError(err.message)
    }
    setSaving(false)
  }

  return (
    <form onSubmit={save} className="max-w-2xl">
      <h1 className="text-2xl font-playfair mb-2">Offers &amp; shipping</h1>
      <p className="text-2C2C2C/60 text-sm mb-8">
        The pop-up that appears a few seconds after someone lands on the site, and the bar at the very top. Emails
        collected by the pop-up appear under <strong>Subscribers</strong>.
      </p>

      <div className="admin-panel-card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-playfair text-lg">Welcome pop-up</h2>
            <p className="text-xs text-2C2C2C/50">Asks for an email, then reveals the discount code.</p>
          </div>
          <Toggle on={form.welcomeOffer.enabled} onChange={(v) => setOffer({ enabled: v })} label="Welcome pop-up on/off" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="admin-label">Discount %</label>
            <input type="number" min="1" max="90" className="admin-input" value={form.welcomeOffer.percent} onChange={(e) => setOffer({ percent: e.target.value })} />
          </div>
          <div>
            <label className="admin-label">Code</label>
            <input className="admin-input" value={form.welcomeOffer.code} onChange={(e) => setOffer({ code: e.target.value })} />
          </div>
          <div>
            <label className="admin-label">Shows after (sec)</label>
            <input type="number" min="1" max="120" className="admin-input" value={form.welcomeOffer.delaySeconds} onChange={(e) => setOffer({ delaySeconds: e.target.value })} />
          </div>
        </div>
        <p className="text-xs text-2C2C2C/50 mt-3">
          Each email address can use the code once. It's applied automatically at checkout for people who got it from the pop-up.
        </p>
      </div>

      <div className="admin-panel-card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-playfair text-lg">Announcement bar</h2>
            <p className="text-xs text-2C2C2C/50">A thin rotating line above the menu on every page. Free shipping and the welcome discount appear here by themselves when they are switched on.</p>
          </div>
          <Toggle on={form.announcement.enabled} onChange={(v) => setBar({ enabled: v })} label="Announcement bar on/off" />
        </div>
        <label className="admin-label">Extra message (optional)</label>
        <input className="admin-input" value={form.announcement.text} onChange={(e) => setBar({ text: e.target.value })} />
        <p className="text-xs text-2C2C2C/50 mt-2">Leave empty to show only your real offers.</p>
      </div>

      <div className="admin-panel-card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-playfair text-lg">% off sale</h2>
            <p className="text-xs text-2C2C2C/50">
              Pick products and a %. On save, their price drops and the old price shows crossed out with a “−{salePct}%” tag.
              Switch it off (or untick a product) and save to put prices back.
            </p>
          </div>
          <Toggle on={!!form.sale.enabled} onChange={(v) => setSale({ enabled: v })} label="% off sale on/off" />
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="admin-label">Discount %</label>
            <input className="admin-input" type="number" min="1" max="90" value={form.sale.percent} onChange={(e) => setSale({ percent: e.target.value })} />
          </div>
          <div className="flex items-end">
            <button type="button" className="admin-btn-secondary" onClick={() => setSale({ ids: [] })} disabled={saleIds.length === 0}>Clear all</button>
          </div>
        </div>

        <p className="admin-label">Products on sale ({saleItems.length})</p>
        {saleItems.length === 0 ? (
          <p className="text-xs text-2C2C2C/50 mb-4">None yet — tick products below.</p>
        ) : (
          <div className="flex flex-wrap gap-2 mb-4">
            {saleItems.map(p => (
              <span key={p.id} className="admin-gift-chip">
                {p.image && <img src={p.image} alt="" />}
                {p.name} · ${salePrice(fullPrice(p)).toFixed(2)}
                <button type="button" onClick={() => toggleSale(Number(p.id))} aria-label={`Remove ${p.name}`}>×</button>
              </span>
            ))}
          </div>
        )}

        <input className="admin-input mb-3" placeholder="Search products to put on sale…" value={saleSearch} onChange={(e) => setSaleSearch(e.target.value)} />
        <div className="admin-gift-list">
          {salePickable.map(p => {
            const on = saleIds.includes(Number(p.id))
            const base = fullPrice(p)
            return (
              <label key={p.id} className={`admin-gift-row ${on ? 'is-on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => toggleSale(Number(p.id))} />
                {p.image ? <img src={p.image} alt="" /> : <span className="admin-gift-ph" />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{p.name}</span>
                  <span className="block text-xs text-2C2C2C/50">{p.category}</span>
                </span>
                <span className="text-sm text-right">
                  {on
                    ? <><s className="text-2C2C2C/40 mr-1">${Number(base).toFixed(2)}</s>${salePrice(base).toFixed(2)}</>
                    : <>${Number(base).toFixed(2)}</>}
                </span>
              </label>
            )
          })}
          {salePickable.length === 0 && <p className="text-xs text-2C2C2C/50 p-3">No products match.</p>}
        </div>
      </div>

      <div className="admin-panel-card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-playfair text-lg">Buy one, get one free — clothing</h2>
            <p className="text-xs text-2C2C2C/50">
              For every clothing item a customer pays for, one of the gift pieces you tick below is free.
              If they add two gift pieces and nothing else, the cheaper one is free.
            </p>
          </div>
          <Toggle on={!!form.bogo.enabled} onChange={(v) => setBogo({ enabled: v })} label="Buy one get one free on/off" />
        </div>

        <p className="admin-label">Free gift pieces ({gifts.length})</p>
        {gifts.length === 0 ? (
          <p className="text-xs text-2C2C2C/50 mb-4">None yet — tick the products below that can be given free.</p>
        ) : (
          <div className="flex flex-wrap gap-2 mb-4">
            {gifts.map(p => (
              <span key={p.id} className="admin-gift-chip">
                {p.image && <img src={p.image} alt="" />}
                {p.name}
                <button type="button" onClick={() => toggleGift(Number(p.id))} aria-label={`Remove ${p.name}`}>×</button>
              </span>
            ))}
          </div>
        )}

        <input className="admin-input mb-3" placeholder="Search products to add as a free gift…" value={giftSearch} onChange={(e) => setGiftSearch(e.target.value)} />
        <div className="admin-gift-list">
          {pickable.map(p => {
            const on = giftIds.includes(Number(p.id))
            return (
              <label key={p.id} className={`admin-gift-row ${on ? 'is-on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => toggleGift(Number(p.id))} />
                {p.image ? <img src={p.image} alt="" /> : <span className="admin-gift-ph" />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{p.name}</span>
                  <span className="block text-xs text-2C2C2C/50">{p.category}{!isFashion(p) && ' · not clothing'}</span>
                </span>
                <span className="text-sm">${p.price}</span>
              </label>
            )
          })}
          {pickable.length === 0 && <p className="text-xs text-2C2C2C/50 p-3">No products match.</p>}
        </div>
        <p className="text-xs text-2C2C2C/50 mt-3">
          Shoppers see “Buy one, get one free” in the top bar, a <strong>Free gift</strong> tag on these pieces, and a
          “pick your free gift” suggestion in their bag. Works together with the welcome code (the code applies to what's left to pay).
          Needs <strong>sql/bogo_offer.sql</strong> run once in Supabase.
        </p>
      </div>

      <div className="admin-panel-card mb-6">
        <h2 className="font-playfair text-lg mb-1">Shipping</h2>
        <p className="text-xs text-2C2C2C/50 mb-4">Added to every order at checkout (cart, Stripe and your orders all use the same amount).</p>

        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm font-medium">Charge by distance from Ohio</p>
            <p className="text-xs text-2C2C2C/50">The farther the customer's state, the higher the fee. Turn off to charge one flat fee.</p>
          </div>
          <Toggle on={form.shipping.byZone !== false} onChange={(v) => setShip({ byZone: v })} label="Shipping by distance" />
        </div>

        {form.shipping.byZone !== false ? (
          <div className="space-y-3 mb-4">
            {ZONES.map((z, i) => (
              <div key={z.name} className="flex items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-medium">{z.name}</p>
                  <p className="text-xs text-2C2C2C/50">{z.states}</p>
                </div>
                <span className="text-sm text-2C2C2C/50">$</span>
                <input type="number" min="0" max="500" step="0.01" className="admin-input" style={{ width: 96 }}
                  value={(form.shipping.zones || DEFAULT_ZONE_FEES)[i] ?? DEFAULT_ZONE_FEES[i]}
                  onChange={(e) => setShip({ zones: ZONES.map((_, k) => (k === i ? e.target.value : (form.shipping.zones || DEFAULT_ZONE_FEES)[k])) })} />
              </div>
            ))}
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-medium">Outside the United States</p>
                <p className="text-xs text-2C2C2C/50">Canada, UK, Australia, UAE, Saudi Arabia and others</p>
              </div>
              <span className="text-sm text-2C2C2C/50">$</span>
              <input type="number" min="0" max="500" step="0.01" className="admin-input" style={{ width: 96 }}
                value={form.shipping.international ?? DEFAULT_INTERNATIONAL_FEE} onChange={(e) => setShip({ international: e.target.value })} />
            </div>
          </div>
        ) : (
          <div className="mb-4">
            <label className="admin-label">Flat shipping fee per order ($)</label>
            <input type="number" min="0" max="500" step="0.01" className="admin-input" value={form.shipping.flatFee} onChange={(e) => setShip({ flatFee: e.target.value })} />
          </div>
        )}

        <div>
          <label className="admin-label">Free shipping on orders over ($)</label>
          <input type="number" min="0" step="0.01" className="admin-input" value={form.shipping.freeOver} onChange={(e) => setShip({ freeOver: e.target.value })} />
        </div>
        <p className="text-xs text-2C2C2C/50 mt-3">
          Leave “free over” at <strong>0</strong> to always charge shipping. The free-shipping amount is checked after any discount code.
          Put a fee of <strong>0</strong> on a zone to ship free there.
        </p>
      </div>

      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {message && <p className="text-sm text-green-700 mb-3">{message}</p>}
      <div className={`admin-savebar ${dirty ? 'is-dirty' : ''}`}>
        <span className="text-sm">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        <button type="submit" className="admin-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  )
}
