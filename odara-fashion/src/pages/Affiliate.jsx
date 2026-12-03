import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send, Link2, Wallet, Check, ArrowDown, Gem, Sparkles, Camera } from 'lucide-react'
import { applyAsAffiliate } from '../services/affiliates'
import { useProducts } from '../hooks/useProducts'
import { isFashion, isPerfume } from '../utils/categories'

const EMPTY = { name: '', email: '', socialLink: '', products: '', website: '' }
const PICKS = ['Palestinian thoubs', 'Abayas', 'Kaftans', 'Signature scents', 'Perfumery oils']

const scrollToForm = () => document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

export default function Affiliate() {
  const [form, setForm] = useState(EMPTY)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))
  const { products } = useProducts()

  // Hero collage: two fashion pieces + one scent from the real catalogue.
  const withImg = products.filter(p => p.image)
  const collage = [
    ...withImg.filter(p => isFashion(p)).slice(0, 2),
    ...withImg.filter(p => isPerfume(p)).slice(0, 1),
  ].slice(0, 3)

  // Tap a chip to add it to "Which products would you like to feature?"
  const togglePick = (pick) => setForm(f => {
    const list = f.products.split(',').map(s => s.trim()).filter(Boolean)
    const has = list.some(x => x.toLowerCase() === pick.toLowerCase())
    return { ...f, products: (has ? list.filter(x => x.toLowerCase() !== pick.toLowerCase()) : [...list, pick]).join(', ') }
  })
  const picked = (pick) => form.products.toLowerCase().split(',').map(s => s.trim()).includes(pick.toLowerCase())

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.website) { setDone(true); return }   // hidden field only bots fill in
    if (!form.name.trim() || !form.email.trim() || !form.socialLink.trim()) {
      setError('Please fill in your name, email and social media link.')
      return
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    setSending(true)
    try {
      await applyAsAffiliate(form)
      setDone(true)
      setForm(EMPTY)
    } catch (err) {
      setError(err.message)
    }
    setSending(false)
  }

  return (
    <div className="affiliate-page">
      {/* ---------- Hero ---------- */}
      <section className="offers-hero affiliate-hero">
        <div className="container-premium offers-hero-inner">
          <div className="offers-hero-text">
            <p className="offers-eyebrow">Odara Affiliates</p>
            <h1 className="affiliate-title font-playfair">
              Become an <em>Odara</em> Affiliate
            </h1>
            <p className="offers-hero-sub">
              Love styling Palestinian thoubs, sharing your favorite abayas, or helping someone find their signature scent?
              Share your Odara favorites with your community and earn a commission on eligible sales through your
              personal affiliate link.
            </p>
            <button type="button" className="offers-hero-cta" onClick={scrollToForm}>
              Apply to Join <ArrowDown className="w-4 h-4" />
            </button>
          </div>

          {collage.length > 0 && (
            <div className={`offers-hero-collage n${collage.length}`}>
              {collage.map((p, i) => (
                <Link key={p.id} to={`/product/${p.id}`} className={`offers-hero-img i${i}`}>
                  <img src={p.image} alt={p.name} loading={i ? 'lazy' : 'eager'} />
                </Link>
              ))}
              <span className="offers-hero-stamp affiliate-stamp"><Link2 className="w-7 h-7" /></span>
            </div>
          )}
        </div>
      </section>

      <div className="offers-marquee" aria-hidden="true">
        <div className="offers-marquee-track">
          {[0, 1].map(k => (
            <span key={k}>{Array.from({ length: 6 }, () => 'Style it  ✦  Share it  ✦  Earn with Odara').join('  ✦  ')}  ✦  </span>
          ))}
        </div>
      </div>

      {/* ---------- How it works ---------- */}
      <section className="section-premium">
        <div className="container-premium">
          <p className="offers-eyebrow text-center">How it works</p>
          <h2 className="font-playfair affiliate-h2 text-center">Three steps to your first commission</h2>
          <div className="affiliate-steps">
            <div>
              <b>01</b>
              <Send className="w-6 h-6" />
              <strong>Apply</strong>
              <span>Tell us about you and the Odara pieces you'd love to feature.</span>
            </div>
            <div>
              <b>02</b>
              <Link2 className="w-6 h-6" />
              <strong>Share your link</strong>
              <span>Once approved, you get your personal affiliate link to share with your community.</span>
            </div>
            <div>
              <b>03</b>
              <Wallet className="w-6 h-6" />
              <strong>Earn</strong>
              <span>Earn a commission on eligible sales made through your link.</span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Form ---------- */}
      <section id="apply" className="affiliate-apply">
        <div className="container-premium affiliate-apply-grid">
          <div className="affiliate-why">
            <p className="offers-eyebrow">Made for</p>
            <h2 className="font-playfair">Stylists, storytellers &amp; scent lovers</h2>
            <ul>
              <li><Gem className="w-5 h-5" /> You love Palestinian thoubs, abayas and modest fashion</li>
              <li><Sparkles className="w-5 h-5" /> You help people find their signature scent</li>
              <li><Camera className="w-5 h-5" /> You share your favorites on Instagram, TikTok, YouTube or a blog</li>
            </ul>
          </div>

          <div className="affiliate-card">
            {done ? (
              <div className="affiliate-done">
                <span><Check className="w-7 h-7" /></span>
                <h2 className="font-playfair">Thank you for applying!</h2>
                <p>We've received your application and will get back to you by email soon.</p>
                <Link to="/shop" className="btn-gold">Browse Odara favorites</Link>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 className="font-playfair">Apply to Join</h2>
                <p className="affiliate-card-sub">It only takes a minute.</p>

                <div className="affiliate-row">
                  <div>
                    <label className="affiliate-label" htmlFor="af-name">Name</label>
                    <input id="af-name" className="affiliate-input" value={form.name} onChange={set('name')} maxLength={120} autoComplete="name" required />
                  </div>
                  <div>
                    <label className="affiliate-label" htmlFor="af-email">Email</label>
                    <input id="af-email" type="email" className="affiliate-input" value={form.email} onChange={set('email')} maxLength={255} autoComplete="email" required />
                  </div>
                </div>

                <label className="affiliate-label" htmlFor="af-social">Social media link</label>
                <input id="af-social" className="affiliate-input" value={form.socialLink} onChange={set('socialLink')} maxLength={500} placeholder="e.g. instagram.com/yourname" required />

                <label className="affiliate-label" htmlFor="af-products">Which Odara products would you like to feature?</label>
                <div className="affiliate-picks">
                  {PICKS.map(p => (
                    <button type="button" key={p} className={picked(p) ? 'is-on' : ''} onClick={() => togglePick(p)}>
                      {picked(p) && <Check className="w-3.5 h-3.5" />} {p}
                    </button>
                  ))}
                </div>
                <textarea id="af-products" className="affiliate-input" rows={3} value={form.products} onChange={set('products')} maxLength={2000} placeholder="Tap above or write your favorites…" />

                {/* Honeypot: hidden from people, bots fill it in */}
                <input type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} className="affiliate-hp" aria-hidden="true" />

                {error && <p className="qa-error" role="alert">{error}</p>}
                <button type="submit" className="offers-hero-cta affiliate-submit" disabled={sending}>
                  {sending ? 'Sending…' : <>Apply to Join <Send className="w-4 h-4" /></>}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
