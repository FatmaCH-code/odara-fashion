import { Link } from 'react-router-dom'
import { ArrowRight, ArrowDown, Gift, Tag, Truck, Mail } from 'lucide-react'
import ProductCard from '../components/ProductCard'
import { useProducts } from '../hooks/useProducts'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { bogoActive, giftIdSet } from '../utils/bogo'

const fmt = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(2))
const offPct = (p) => Math.round((1 - p.price / p.originalPrice) * 100)

// Everything on offer right now — managed by the owner in Admin → Offers.
export function useActiveOffers() {
  const { settings } = useSiteSettings()
  const { products } = useProducts()

  const sale = settings.sale || {}
  const saleOn = !!sale.enabled
  const appliedIds = new Set((sale.applied || []).map(Number))
  const discounted = products.filter(p => p.isSale && p.originalPrice > p.price)
  // The main "% off" sale (from Admin → Offers) …
  const saleItems = saleOn ? discounted.filter(p => appliedIds.has(Number(p.id))) : []
  // … and every other product the owner reduced by hand in the product form.
  const otherReduced = discounted.filter(p => !saleItems.includes(p)).sort((a, b) => offPct(b) - offPct(a))

  const giftIds = giftIdSet(settings.bogo)
  const gifts = bogoActive(settings.bogo) ? products.filter(p => giftIds.has(Number(p.id))) : []

  return {
    salePercent: saleItems.length ? sale.percent : null,
    saleItems,
    otherReduced,
    gifts,
    welcome: settings.welcomeOffer && settings.welcomeOffer.enabled ? settings.welcomeOffer : null,
    freeShipOver: Number(settings.shipping?.freeOver) > 0 && Number(settings.shipping?.flatFee) > 0 ? settings.shipping.freeOver : null,
    hasOffers: saleItems.length > 0 || otherReduced.length > 0 || gifts.length > 0,
  }
}

const Grid = ({ items }) => (
  <div className="products-grid-fade grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
    {items.map(p => <ProductCard key={p.id} product={p} />)}
  </div>
)

const Marquee = ({ text }) => (
  <div className="offers-marquee" aria-hidden="true">
    <div className="offers-marquee-track">
      {Array.from({ length: 2 }, (_, k) => (
        <span key={k}>{Array.from({ length: 8 }, () => text).join('  ✦  ')}  ✦  </span>
      ))}
    </div>
  </div>
)

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

export default function Offers() {
  const { salePercent, saleItems, otherReduced, gifts, welcome, freeShipOver, hasOffers } = useActiveOffers()
  const best = otherReduced.length ? offPct(otherReduced[0]) : 0
  const lead = salePercent ? 'sale' : gifts.length ? 'bogo' : otherReduced.length ? 'reduced' : null
  const heroImages = (lead === 'sale' ? saleItems : lead === 'bogo' ? gifts : otherReduced).filter(p => p.image).slice(0, 3)

  if (!hasOffers) {
    return (
      <div className="offers-empty">
        <p className="offers-eyebrow">Offers</p>
        <h1 className="font-playfair">Something special is on its way</h1>
        <p>There are no offers right now — follow us or join our list to hear first.</p>
        <Link to="/shop" className="btn-gold">Shop the collection</Link>
      </div>
    )
  }

  return (
    <div className="offers-page">
      {/* ---------- Big banner for the main offer ---------- */}
      <section className="offers-hero">
        <div className="container-premium offers-hero-inner">
          <div className="offers-hero-text">
            <p className="offers-eyebrow">
              {lead === 'sale' ? 'The Sale · Limited time' : lead === 'bogo' ? 'Gift offer · Limited time' : 'Price drops'}
            </p>

            {lead === 'sale' && (
              <>
                <h1 className="offers-big">
                  <span className="offers-big-num">{salePercent}</span>
                  <span className="offers-big-side"><span>%</span><span>off</span></span>
                </h1>
                <p className="offers-hero-sub">
                  On {saleItems.length} hand-picked piece{saleItems.length > 1 ? 's' : ''}. The discount is already in the price — no code needed.
                </p>
              </>
            )}
            {lead === 'bogo' && (
              <>
                <h1 className="offers-big offers-big-words font-playfair">Buy one,<br /><em>get one free</em></h1>
                <p className="offers-hero-sub">Buy any clothing piece and choose a free gift from our selection. It becomes free in your bag automatically.</p>
              </>
            )}
            {lead === 'reduced' && (
              <>
                <h1 className="offers-big">
                  <span className="offers-big-side offers-big-upto"><span>up</span><span>to</span></span>
                  <span className="offers-big-num">{best}</span>
                  <span className="offers-big-side"><span>%</span><span>off</span></span>
                </h1>
                <p className="offers-hero-sub">Selected pieces at reduced prices, while stocks last.</p>
              </>
            )}

            <button type="button" className="offers-hero-cta" onClick={() => scrollTo('offer-main')}>
              {lead === 'bogo' ? 'Choose your gift' : 'Shop the offer'} <ArrowDown className="w-4 h-4" />
            </button>
          </div>

          {heroImages.length > 0 && (
            <div className={`offers-hero-collage n${heroImages.length}`}>
              {heroImages.map((p, i) => (
                <Link key={p.id} to={`/product/${p.id}`} className={`offers-hero-img i${i}`}>
                  <img src={p.image} alt={p.name} loading={i ? 'lazy' : 'eager'} />
                </Link>
              ))}
              {lead === 'sale' && <span className="offers-hero-stamp">−{salePercent}%</span>}
              {lead === 'bogo' && <span className="offers-hero-stamp"><Gift className="w-6 h-6" /></span>}
            </div>
          )}
        </div>
      </section>

      <Marquee text={lead === 'sale' ? `${salePercent}% off selected pieces` : lead === 'bogo' ? 'Buy one get one free' : `Up to ${best}% off`} />

      {/* ---------- Main offer products ---------- */}
      {lead === 'sale' && (
        <section id="offer-main" className="section-premium">
          <div className="container-premium">
            <div className="offers-section-head">
              <h2 className="font-playfair">The {salePercent}% edit</h2>
              <span>{saleItems.length} piece{saleItems.length > 1 ? 's' : ''}</span>
            </div>
            <Grid items={saleItems} />
          </div>
        </section>
      )}

      {/* ---------- Other offers ---------- */}
      {(lead !== 'bogo' && gifts.length > 0) || (lead !== 'reduced' && otherReduced.length > 0) || welcome || freeShipOver ? (
        <section className="offers-more">
          <div className="container-premium">
            <p className="offers-eyebrow">Don't miss</p>
            <h2 className="font-playfair offers-more-title">More ways to save</h2>

            <div className="offers-tiles">
              {gifts.length > 0 && lead !== 'bogo' && (
                <button type="button" className="offers-tile offers-tile-dark" onClick={() => scrollTo('offer-bogo')}>
                  <Gift className="w-6 h-6" />
                  <strong>Buy one, get one free</strong>
                  <span>Buy any clothing piece, choose a free gift.</span>
                  <em>See the gifts <ArrowRight className="w-4 h-4" /></em>
                </button>
              )}
              {otherReduced.length > 0 && lead !== 'reduced' && (
                <button type="button" className="offers-tile" onClick={() => scrollTo('offer-reduced')}>
                  <Tag className="w-6 h-6" />
                  <strong>Up to {best}% off</strong>
                  <span>More price drops across the shop.</span>
                  <em>Shop reductions <ArrowRight className="w-4 h-4" /></em>
                </button>
              )}
              {welcome && (
                <div className="offers-tile">
                  <Mail className="w-6 h-6" />
                  <strong>{welcome.percent}% off your first order</strong>
                  <span>Join our list and get your welcome code by email.</span>
                  <em>Sign up at the bottom of the page</em>
                </div>
              )}
              {freeShipOver && (
                <div className="offers-tile">
                  <Truck className="w-6 h-6" />
                  <strong>Free shipping</strong>
                  <span>On every order over ${fmt(freeShipOver)}.</span>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {gifts.length > 0 && (
        <section id={lead === 'bogo' ? 'offer-main' : 'offer-bogo'} className="section-premium offers-bogo">
          <div className="container-premium">
            <div className="offers-section-head">
              <h2 className="font-playfair"><Gift className="w-6 h-6 inline -mt-1 mr-2" />Choose your free gift</h2>
              <span>Free with any clothing piece</span>
            </div>
            <ol className="offers-steps">
              <li><b>1</b> Add any clothing piece to your bag</li>
              <li><b>2</b> Add one of these gifts</li>
              <li><b>3</b> It's free — automatically</li>
            </ol>
            <Grid items={gifts} />
            <div className="text-center mt-10">
              <Link to="/shop" className="btn-gold">Shop clothing</Link>
            </div>
          </div>
        </section>
      )}

      {otherReduced.length > 0 && (
        <section id={lead === 'reduced' ? 'offer-main' : 'offer-reduced'} className="section-premium">
          <div className="container-premium">
            <div className="offers-section-head">
              <h2 className="font-playfair">{lead === 'reduced' ? 'All reductions' : 'More reductions'}</h2>
              <span>Up to {best}% off</span>
            </div>
            <Grid items={otherReduced} />
          </div>
        </section>
      )}
    </div>
  )
}
