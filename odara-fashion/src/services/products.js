import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { allProducts as staticAllProducts } from '../data/products'

// Convert a DB row (snake_case) to the shape the rest of the app already uses (camelCase).
function fromRow(row) {
  const images = row.images && row.images.length > 0 ? row.images : (row.image_url ? [row.image_url] : [])
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    category: row.category,
    brand: row.brand || '',
    image: images[0] || row.image_url,
    images,
    colors: row.colors || [],
    sizes: row.sizes || [],
    sizePrices: row.size_prices && typeof row.size_prices === 'object' ? row.size_prices : {},
    isNew: row.is_new,
    isSale: row.is_sale,
    isBest: !!row.is_best,
    // Position in Admin → New & Best (undefined if the column isn't in the database yet)
    newOrder: row.new_order,
    bestOrder: row.best_order,
    stock: row.stock,
  }
}

function toRow(product) {
  const images = product.images && product.images.length > 0 ? product.images : (product.image ? [product.image] : [])
  // Only written when the database has these columns (i.e. after re-running schema.sql),
  // so saving a product can never fail just because the upgrade hasn't been run yet.
  const orders = {}
  if (product.newOrder !== undefined) orders.new_order = product.newOrder
  if (product.bestOrder !== undefined) orders.best_order = product.bestOrder
  // "Price for each size" needs sql/size_prices.sql; only sent when used, so other saves never depend on it.
  if (product.sizePrices && (Object.keys(product.sizePrices).length > 0 || product.hadSizePrices)) orders.size_prices = product.sizePrices
  return {
    ...orders,
    name: product.name,
    description: product.description || '',
    price: product.price,
    original_price: product.originalPrice || null,
    category: product.category,
    brand: product.brand ? product.brand.trim() : null,
    image_url: images[0] || '',
    images,
    colors: product.colors || [],
    sizes: product.sizes || [],
    is_new: !!product.isNew,
    is_sale: !!product.isSale,
    is_best: !!product.isBest,
    stock: product.stock ?? 20,
  }
}

// Used by the public storefront (Home/Shop/Perfumes/ProductPage): returns the
// bundled catalog instantly (so the site always renders, even offline or
// before Supabase is configured), then — if Supabase is configured — fetches
// live data in the background and hands it to `onLive` when it arrives.
export async function getProducts(onLive) {
  if (isSupabaseConfigured && onLive) {
    const { data, error } = await supabase.from('products').select('*').order('id')
    if (!error && data && data.length > 0) {
      onLive(data.map(fromRow))
    }
  }
  return staticAllProducts
}

// ---- Admin CRUD (all require an authenticated admin session; RLS enforces this server-side too) ----

export async function adminListProducts() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { data, error } = await supabase.from('products').select('*').order('id')
  if (error) throw error
  return data.map(fromRow)
}

export async function adminCreateProduct(product) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { data, error } = await supabase.from('products').insert(toRow(product)).select().single()
  if (error) throw error
  return fromRow(data)
}

export async function adminUpdateProduct(id, product) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { data, error } = await supabase.from('products').update(toRow(product)).eq('id', id).select().single()
  if (error) throw error
  return fromRow(data)
}

// Offers → "% off" sale: change only the price fields of one product.
export async function adminSetProductSale(id, { price, originalPrice, isSale }) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { error } = await supabase
    .from('products')
    .update({ price, original_price: originalPrice ?? null, is_sale: !!isSale })
    .eq('id', id)
  if (error) throw error
}

export async function adminDeleteProduct(id) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) throw error
}

// Uploads a File to the "product-images" storage bucket and returns its public URL.
export async function adminUploadProductImage(file) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const ext = file.name.split('.').pop()
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const { error } = await supabase.storage.from('product-images').upload(path, file)
  if (error) throw error
  const { data } = supabase.storage.from('product-images').getPublicUrl(path)
  return data.publicUrl
}

// ---- Team / admin access management ----
// Lets a signed-in admin see every account and grant/revoke admin access to
// others, without ever touching SQL. Only works for accounts that have
// already signed in at least once (so a profiles row exists for them).

export async function adminListProfiles() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { data, error } = await supabase.from('profiles').select('*').order('created_at')
  if (error) throw error
  return data
}

export async function adminSetIsAdmin(id, isAdmin) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { error } = await supabase.from('profiles').update({ is_admin: isAdmin }).eq('id', id)
  if (error) throw error
}


// ---- New Arrivals / Best Sellers curation (Admin → New & Best) ----
// section: 'new' | 'best'. Turning a product ON puts it at the end of the list;
// moving up/down renumbers the whole list so the order always sticks.
const FLAG = { new: ['is_new', 'new_order'], best: ['is_best', 'best_order'] }

export async function adminSetFeatured(productId, section, on, position = 0) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const [flag, order] = FLAG[section]
  const { error } = await supabase.from('products').update({ [flag]: on, [order]: on ? position : 0 }).eq('id', productId)
  if (error) throw error
}

export async function adminReorderFeatured(section, orderedIds) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const [, order] = FLAG[section]
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from('products').update({ [order]: i + 1 }).eq('id', id))
  )
  const failed = results.find(r => r.error)
  if (failed) throw failed.error
}
