import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useUiStore } from '../store/uiStore'
import { useReviews, summarize } from '../hooks/useReviews'
import StarRating from './StarRating'
import { priceLabel, hasSizePrices, isPriceOnRequest } from '../utils/sizePrice'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { bogoActive, giftIdSet } from '../utils/bogo'

export default function ProductCard({ product, isSale, isNew }) {
  const openQuickAdd = useUiStore(s => s.openQuickAdd)
  const [preview, setPreview] = useState(null) // hovering a color dot previews that color's photo
  const { reviews } = useReviews()
  const { settings } = useSiteSettings()
  const isGift = bogoActive(settings.bogo) && giftIdSet(settings.bogo).has(Number(product.id))

  const sale = isSale ?? product.isSale
  const fresh = isNew ?? product.isNew
  const off = product.originalPrice > product.price ? Math.round((1 - product.price / product.originalPrice) * 100) : 0
  const badge = sale ? ['sale', off > 0 ? `−${off}%` : 'Sale'] : fresh ? ['new', 'New'] : product.isBest ? ['best', 'Best Seller'] : null
  const { count, average } = summarize(reviews.filter(r => r.productId === product.id))

  return (
    <div className="product-card-premium">
      {badge && <div className={`badge ${badge[0]}`}>{badge[1]}</div>}
      {isGift && <div className={`badge gift ${badge ? 'badge-second' : ''}`}>Free gift</div>}

      <div className="product-media">
        <Link to={`/product/${product.id}`} className="product-media-link" tabIndex={-1} aria-hidden="true">
          <div className="product-image-wrapper">
            <img src={preview || product.image} alt="" className="product-image-photo" loading="lazy" />
          </div>
        </Link>

        {/* Desktop: slides up over the photo on hover. Touch screens: a round "+" in the corner. */}
        {!isPriceOnRequest(product) && <button
          type="button"
          className="quick-add-btn"
          aria-label={`Quick add ${product.name}`}
          onClick={() => openQuickAdd(product)}
        >
          <Plus className="quick-add-icon" />
          <span className="quick-add-text">Quick add</span>
        </button>}
      </div>

      <Link to={`/product/${product.id}`} className="product-card-link">
        <div className="product-info-premium">
          <p className="product-category-label">{product.brand || product.category}</p>
          <h3 className="product-name-premium">{product.name}</h3>
          {count > 0 && (
            <p className="product-rating-line">
              <StarRating value={average} size={13} />
              <span>({count})</span>
            </p>
          )}
          <p className="product-price-premium">
            {priceLabel(product)}
            {product.originalPrice && !hasSizePrices(product) && (
              <span className="ml-2 text-sm line-through text-2C2C2C/40">${product.originalPrice}</span>
            )}
          </p>
          {product.colors && product.colors.some(c => c.hex) && (
            <div className="product-colors">
              {product.colors.filter(c => c.hex).map((c) => (
                <span
                  key={c.name}
                  className="product-color-dot"
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                  onMouseEnter={() => c.image && setPreview(c.image)}
                  onMouseLeave={() => setPreview(null)}
                />
              ))}
            </div>
          )}
        </div>
      </Link>
    </div>
  )
}
