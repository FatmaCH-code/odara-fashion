import { Link } from 'react-router-dom'
import { Gift, Percent } from 'lucide-react'
import ProductCard from '../components/ProductCard'
import { useProducts } from '../hooks/useProducts'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { bogoActive, giftIdSet } from '../utils/bogo'

// Everything on offer right now — managed by the owner in Admin → Offers.
export function useActiveOffers() {
  const { settings } = useSiteSettings()
  const { products } = useProducts()
  const onSale = products.filter(p => p.isSale && p.originalPrice > p.price)
  const giftIds = giftIdSet(settings.bogo)
  const gifts = bogoActive(settings.bogo) ? products.filter(p => giftIds.has(Number(p.id))) : []
  const salePercent = settings.sale && settings.sale.enabled ? settings.sale.percent : null
  return { onSale, gifts, salePercent, hasOffers: onSale.length > 0 || gifts.length > 0 }
}

const Grid = ({ items }) => (
  <div className="products-grid-fade grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
    {items.map(p => <ProductCard key={p.id} product={p} />)}
  </div>
)

export default function Offers() {
  const { onSale, gifts, salePercent, hasOffers } = useActiveOffers()

  return (
    <div>
      <div className="bg-F5EFE0 py-12">
        <div className="container-premium">
          <h1 className="text-5xl font-playfair text-2C2C2C mb-4">Offers</h1>
          <p className="text-lg text-2C2C2C/70">Our current promotions, while they last.</p>
        </div>
      </div>

      {!hasOffers && (
        <div className="section-premium">
          <div className="container-premium text-center py-10">
            <p className="text-2C2C2C/60 mb-6">No offers right now — new ones are coming soon.</p>
            <Link to="/shop" className="btn-gold">Shop the collection</Link>
          </div>
        </div>
      )}

      {onSale.length > 0 && (
        <section className="section-premium">
          <div className="container-premium">
            <div className="offers-head">
              <Percent className="w-5 h-5" />
              <div>
                <h2 className="text-3xl font-playfair text-2C2C2C">{salePercent ? `${salePercent}% off` : 'On sale'}</h2>
                <p className="text-2C2C2C/60">Reduced prices on selected pieces — the discount is already in the price.</p>
              </div>
            </div>
            <Grid items={onSale} />
          </div>
        </section>
      )}

      {gifts.length > 0 && (
        <section className={`section-premium ${onSale.length > 0 ? 'bg-F5EFE0' : ''}`}>
          <div className="container-premium">
            <div className="offers-head">
              <Gift className="w-5 h-5" />
              <div>
                <h2 className="text-3xl font-playfair text-2C2C2C">Buy one, get one free</h2>
                <p className="text-2C2C2C/60">
                  Buy any clothing piece and choose one of these as your free gift — it becomes free in your bag automatically.
                </p>
              </div>
            </div>
            <Grid items={gifts} />
            <div className="text-center mt-10">
              <Link to="/shop" className="btn-gold">Shop clothing</Link>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
