-- ============================================================================
-- ODARA — Affiliate links & sales tracking.  Safe to re-run.  Deletes NOTHING.
-- Run once in Supabase -> SQL Editor, AFTER sql/affiliates.sql.
--
-- What it adds (nothing else is touched):
--   1. affiliate_applications.code  — the personal code in an affiliate's link (?ref=CODE)
--   2. orders.affiliate_code        — which affiliate sent the customer (empty for normal orders)
--   3. tag_order_affiliate()        — links a brand-new order to an APPROVED affiliate's code
-- Existing orders keep affiliate_code empty; products, customers etc. are not touched.
-- ============================================================================

ALTER TABLE affiliate_applications ADD COLUMN IF NOT EXISTS code VARCHAR(40);
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_applications_code_key
  ON affiliate_applications (upper(code)) WHERE code IS NOT NULL;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS affiliate_code VARCHAR(40);
CREATE INDEX IF NOT EXISTS orders_affiliate_code_idx ON orders (affiliate_code) WHERE affiliate_code IS NOT NULL;

-- Called right after an order is created (by the site, or by the Stripe checkout function).
-- Only works for: an approved affiliate's code, an order that has no affiliate yet,
-- and an order created in the last 15 minutes — so nobody can re-tag old orders.
CREATE OR REPLACE FUNCTION public.tag_order_affiliate(p_order_number text, p_code text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_order_number IS NULL OR coalesce(btrim(p_code), '') = '' THEN
    RETURN;
  END IF;
  UPDATE orders o
     SET affiliate_code = a.code
    FROM affiliate_applications a
   WHERE o.order_number = p_order_number
     AND o.affiliate_code IS NULL
     AND o.created_at > now() - interval '15 minutes'
     AND a.status = 'approved'
     AND a.code IS NOT NULL
     AND upper(a.code) = upper(btrim(p_code));
END;
$$;

REVOKE ALL ON FUNCTION public.tag_order_affiliate(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.tag_order_affiliate(text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
