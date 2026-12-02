// "Price for each size" (Admin → Products). product.sizePrices = { "50 ml": 59.99, "100 ml": 89.99 }.
// A size without its own price costs the normal product price. The checkout re-prices
// the same way on the server (sql/size_prices.sql), so this is only for display.

export const hasSizePrices = (p) => !!p && !!p.sizePrices && Object.keys(p.sizePrices).length > 0

// The owner left the price empty: shown as "Price on request" and can't be bought online.
export const isPriceOnRequest = (p) => !!p && !(Number(p.price) > 0) && !hasSizePrices(p)
export const PRICE_ON_REQUEST = 'Price on request'

export const priceFor = (p, size) => {
  const v = size && p.sizePrices ? Number(p.sizePrices[size]) : NaN
  return v > 0 ? v : Number(p.price)
}

// Lowest and highest price a shopper can pay, for "From $X" labels.
export function priceRange(p) {
  const prices = hasSizePrices(p)
    ? [...new Set([...(p.sizes || []), ...(p.colors || []).flatMap(c => c.sizes || [])])].map(s => priceFor(p, s))
    : []
  if (prices.length === 0) return { min: Number(p.price), max: Number(p.price) }
  return { min: Math.min(...prices), max: Math.max(...prices) }
}

const money = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

// "$59.99" or "From $59.99" when sizes cost different amounts.
export function priceLabel(p) {
  if (isPriceOnRequest(p)) return PRICE_ON_REQUEST
  const { min, max } = priceRange(p)
  return max > min ? `From $${money(min)}` : `$${money(min)}`
}
