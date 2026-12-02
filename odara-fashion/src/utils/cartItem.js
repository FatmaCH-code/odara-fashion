import { sortSizes } from './sizes'
import { priceFor } from './sizePrice'

// Sizes a shopper can pick: the chosen color's own list if the admin set one, else the product's.
// A color/name with its OWN sizes uses them; one with none uses the product's general sizes.
// Products with "Price for each size": a name with no sizes of its own (and no general list)
// offers every size the product is sold in, each at its own price.
export const sizesFor = (product, color) => {
  if (color && Array.isArray(color.sizes) && color.sizes.length > 0) return sortSizes(color.sizes)
  if (product.sizes && product.sizes.length > 0) return sortSizes(product.sizes)
  const priced = product.sizePrices && Object.keys(product.sizePrices).length > 0
  if (!priced) return []
  return sortSizes([...new Set((product.colors || []).flatMap(c => c.sizes || []))])
}

// The cart line for a product + color + size. (The server re-prices from the product id,
// so the price/name here are only for display.)
export function buildCartItem(product, color, size, quantity = 1) {
  const variant = [color && color.name, size && `Size ${size}`].filter(Boolean).join(', ')
  return {
    id: product.id,
    name: variant ? `${product.name} (${variant})` : product.name,
    price: priceFor(product, size),
    image: (color && color.image) || product.image,
    color: color ? color.name : undefined,
    size: size || undefined,
    quantity,
  }
}
