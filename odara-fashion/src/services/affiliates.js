import { supabase, isSupabaseConfigured } from '../lib/supabase'

// "Become an Odara Affiliate" → Apply to Join (table created by sql/affiliates.sql).
export async function applyAsAffiliate({ name, email, socialLink, products }) {
  if (!isSupabaseConfigured) throw new Error("Applications aren't connected yet.")
  const { error } = await supabase.from('affiliate_applications').insert({
    name: name.trim().slice(0, 120),
    email: email.trim().slice(0, 255),
    social_link: socialLink.trim().slice(0, 500),
    products: products.trim().slice(0, 2000) || null,
  })
  if (error) {
    if (error.code === '42P01' || /relation .* does not exist/i.test(error.message)) {
      throw new Error("Applications aren't open yet — please email us instead.")
    }
    throw new Error('Something went wrong — please check your details and try again.')
  }
}

export async function adminListAffiliates() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured yet — see SETUP.md.')
  const { data, error } = await supabase
    .from('affiliate_applications')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    if (error.code === '42P01' || /does not exist/i.test(error.message)) {
      throw new Error('Run sql/affiliates.sql once in Supabase → SQL Editor to turn on affiliate applications.')
    }
    throw error
  }
  return data
}

export async function adminSetAffiliateStatus(id, status, code) {
  const patch = code ? { status, code } : { status }
  const { error } = await supabase.from('affiliate_applications').update(patch).eq('id', id)
  if (error) {
    if (/column .*code/i.test(error.message)) throw new Error('Run sql/affiliate_tracking.sql once in Supabase to turn on affiliate links.')
    if (error.code === '23505') throw new Error('DUPLICATE_CODE')
    throw error
  }
}

// Orders that came through an affiliate link (needs sql/affiliate_tracking.sql).
export async function adminAffiliateOrders() {
  const { data, error } = await supabase
    .from('orders')
    .select('order_number, total_amount, shipping_amount, payment_status, status, affiliate_code, created_at')
    .not('affiliate_code', 'is', null)
  if (error) {
    if (/affiliate_code/i.test(error.message)) return null   // tracking not installed yet
    throw error
  }
  return data
}

export async function adminDeleteAffiliate(id) {
  const { error } = await supabase.from('affiliate_applications').delete().eq('id', id)
  if (error) throw error
}
