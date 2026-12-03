import { Link } from 'react-router-dom'
import { ArrowRight, Link2, Wallet, Send } from 'lucide-react'
import { useProducts } from '../hooks/useProducts'
import { isFashion, isPerfume } from '../utils/categories'
import Reveal from './Reveal'

// Homepage band: "Become an Odara Affiliate" → /affiliate
export default function AffiliateBand() {
  const { products } = useProducts()
  const withImg = products.filter(p => p.image)
  const pics = [
    ...withImg.filter(p => isFashion(p)).slice(2, 4),
    ...withImg.filter(p => isPerfume(p)).slice(0, 1),
  ].slice(0, 3)

  return (
    <section className="aff-band">
      <div className="container-premium aff-band-inner">
        <Reveal className="aff-band-text">
          <p className="offers-eyebrow">New · Odara Affiliates</p>
          <h2 className="font-playfair aff-band-title">Become an <em>Odara</em> Affiliate</h2>
          <p className="aff-band-sub">
            Love styling Palestinian thoubs, sharing your favorite abayas, or helping someone find their signature scent?
            Share your Odara favorites and earn a commission on eligible sales through your personal link.
          </p>
          <ul className="aff-band-steps">
            <li><Send className="w-4 h-4" /> Apply</li>
            <li><Link2 className="w-4 h-4" /> Share your link</li>
            <li><Wallet className="w-4 h-4" /> Earn</li>
          </ul>
          <Link to="/affiliate" className="offers-hero-cta">Apply to Join <ArrowRight className="w-4 h-4" /></Link>
        </Reveal>

        {pics.length > 0 && (
          <Link to="/affiliate" className={`aff-band-pics n${pics.length}`} aria-label="Become an Odara Affiliate">
            {pics.map((p, i) => <img key={p.id} src={p.image} alt="" className={`i${i}`} loading="lazy" />)}
            <span className="aff-band-badge">Earn<br />with<br />Odara</span>
          </Link>
        )}
      </div>
    </section>
  )
}
