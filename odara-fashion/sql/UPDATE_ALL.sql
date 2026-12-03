-- ============================================================================
-- ODARA — UPDATE_ALL.sql   (run this ONE file in Supabase -> SQL Editor -> Run)
--
-- Brings the database up to date with the site: price per size, shipping zones,
-- buy one get one free, "price on request" protection, affiliates + affiliate links.
--
-- SAFE: it never deletes or changes existing products, orders, customers, reviews,
-- subscribers, settings or affiliate applications. It only:
--   * adds columns that don't exist yet (they start empty),
--   * creates the affiliate table if it doesn't exist,
--   * replaces the checkout functions with the latest versions.
-- Safe to run more than once.
-- ============================================================================


-- ############################################################################
-- 1/4  Price for each size   (from sql/size_prices.sql)
-- ############################################################################

-- ============================================================================
-- PRICE FOR EACH SIZE  (e.g. perfume 50 ml = $59.99, 100 ml = $89.99)
-- Run this ONCE in Supabase -> SQL Editor -> New query -> paste -> Run. Safe to run again.
-- It adds the "size_prices" column and teaches the checkout to charge the price of the chosen size.
-- Then set the prices in Admin -> Products -> edit a product -> "Price for each size".
-- ============================================================================

ALTER TABLE products ADD COLUMN IF NOT EXISTS size_prices JSONB DEFAULT '{}'::jsonb;   -- { "50 ml": 59.99, "100 ml": 89.99 } — price per size (empty = every size costs the normal price)

CREATE OR REPLACE FUNCTION public.price_cart(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item     jsonb;
  v_out      jsonb := '[]'::jsonb;
  v_subtotal numeric(10,2) := 0;
  v_qty      int;
  v_id       bigint;
  v_prod     record;
  v_price    numeric(10,2);
  v_name     text;
  v_color    text;
  v_size     text;
  v_blend    jsonb;
  v_k        text;
  v_cfg      jsonb;
  v_opt      jsonb;
  v_sub      jsonb;
  v_recipe   jsonb;
BEGIN
  -- The signature-scent menu (oils, notes, sizes, prices) is managed in Admin -> Signature.
  SELECT value INTO v_cfg FROM site_settings WHERE key = 'blend';
  IF v_cfg IS NULL THEN v_cfg := public.default_blend_config(); END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.';
  END IF;
  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Too many different items in one order.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Invalid cart.';
    END IF;

    BEGIN v_qty := (v_item->>'quantity')::int; EXCEPTION WHEN others THEN v_qty := 0; END;
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Invalid quantity in your cart.';
    END IF;

    v_color := left(nullif(trim(coalesce(v_item->>'color', '')), ''), 40);
    v_size  := left(nullif(trim(coalesce(v_item->>'size', '')), ''), 20);
    v_blend := v_item->'blend';

    IF v_blend IS NOT NULL AND jsonb_typeof(v_blend) = 'object' THEN
      -- Custom fragrance blend: price = the bottle size only (scents and notes carry no price)
      v_recipe := '[]'::jsonb;

      v_opt := public.blend_option(v_cfg, 'bases', v_blend->>'base');
      IF v_opt IS NULL THEN RAISE EXCEPTION 'Invalid custom blend.'; END IF;
      v_price := 0;   -- base oils carry no price: the bottle size sets the starting price
      -- Optional types inside a main scent (e.g. Oud -> Cambodian / Royal). Required once the admin has active ones.
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_opt->'subs', '[]'::jsonb)) x WHERE coalesce((x->>'active')::boolean, true)) THEN
        SELECT x INTO v_sub FROM jsonb_array_elements(coalesce(v_opt->'subs', '[]'::jsonb)) x
        WHERE x->>'id' = v_blend->>'sub' AND coalesce((x->>'active')::boolean, true) LIMIT 1;
        IF v_sub IS NULL THEN RAISE EXCEPTION 'Please choose a type for your main scent.'; END IF;
      ELSE
        v_sub := NULL;
      END IF;
      v_recipe := v_recipe || to_jsonb('Base oil: ' || (v_opt->>'name') || coalesce(' - ' || (v_sub->>'name'), ''));

      v_k := v_blend->>'topNote';
      IF v_k IS NOT NULL THEN
        v_opt := public.blend_option(v_cfg, 'topNotes', v_k);
        IF v_opt IS NULL THEN RAISE EXCEPTION 'Invalid custom blend.'; END IF;
        v_recipe := v_recipe || to_jsonb('Top note: ' || (v_opt->>'name'));
      END IF;
      v_k := v_blend->>'middleNote';
      IF v_k IS NOT NULL THEN
        v_opt := public.blend_option(v_cfg, 'middleNotes', v_k);
        IF v_opt IS NULL THEN RAISE EXCEPTION 'Invalid custom blend.'; END IF;
        v_recipe := v_recipe || to_jsonb('Middle note: ' || (v_opt->>'name'));
      END IF;
      v_k := v_blend->>'baseNote';
      IF v_k IS NOT NULL THEN
        v_opt := public.blend_option(v_cfg, 'baseNotes', v_k);
        IF v_opt IS NULL THEN RAISE EXCEPTION 'Invalid custom blend.'; END IF;
        v_recipe := v_recipe || to_jsonb('Base note: ' || (v_opt->>'name'));
      END IF;

      -- Scent character (not priced)
      v_k := v_blend->>'character';
      IF v_k IS NOT NULL THEN
        IF v_k NOT IN ('softer', 'balanced', 'bolder') THEN RAISE EXCEPTION 'Invalid scent character.'; END IF;
        v_recipe := v_recipe || to_jsonb('Character: ' || initcap(v_k));
      END IF;

      -- Bottle size sets the price. Required whenever the admin has at least one active size.
      v_k := v_blend->>'size';
      IF v_k IS NOT NULL THEN
        v_opt := public.blend_option(v_cfg, 'sizes', v_k);
        IF v_opt IS NULL THEN RAISE EXCEPTION 'Invalid bottle size.'; END IF;
        v_price := v_price + (v_opt->>'price')::numeric;
        v_recipe := v_recipe || to_jsonb('Size: ' || (v_opt->>'label'));
      ELSIF EXISTS (SELECT 1 FROM jsonb_array_elements(v_cfg->'sizes') e WHERE coalesce((e->>'active')::boolean, true)) THEN
        RAISE EXCEPTION 'Please choose a bottle size.';
      END IF;

      IF v_price <= 0 THEN RAISE EXCEPTION 'This blend is not available yet.'; END IF;

      -- Always labelled as a blend, so a blend can never be passed off as a real product on the order.
      v_name := CASE WHEN nullif(trim(coalesce(v_item->>'name', '')), '') IS NULL
                     THEN 'Custom Fragrance Blend'
                     ELSE left('Custom Blend: ' || trim(v_item->>'name'), 120) END;
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'name', v_name, 'price', v_price, 'quantity', v_qty,
        'category', 'Custom Blend', 'blend', v_blend, 'recipe', v_recipe));
    ELSE
      BEGIN v_id := (v_item->>'id')::bigint; EXCEPTION WHEN others THEN v_id := NULL; END;
      SELECT id, name, price, stock, sizes, colors, size_prices INTO v_prod FROM products WHERE id = v_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'An item in your cart is no longer available — please remove it and try again.';
      END IF;
      IF v_prod.stock IS NOT NULL AND v_prod.stock < v_qty THEN
        IF v_prod.stock <= 0 THEN
          RAISE EXCEPTION '"%" is sold out.', v_prod.name;
        END IF;
        RAISE EXCEPTION 'Only % of "%" left in stock.', v_prod.stock, v_prod.name;
      END IF;

      v_price := v_prod.price;
      -- Per-size prices (Admin -> Products -> "Price for each size"). Only a size the product really offers
      -- is accepted, so a made-up size can never fall back to a cheaper base price.
      IF v_prod.size_prices IS NOT NULL AND v_prod.size_prices <> '{}'::jsonb THEN
        IF v_size IS NULL OR NOT (
             coalesce(v_prod.sizes, '[]'::jsonb) ? v_size
             OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_prod.colors, '[]'::jsonb)) c,
                               jsonb_array_elements_text(coalesce(c->'sizes', '[]'::jsonb)) s WHERE s = v_size)
           ) THEN
          RAISE EXCEPTION 'Please choose a size for "%".', v_prod.name;
        END IF;
        IF v_prod.size_prices ? v_size THEN
          v_price := (v_prod.size_prices ->> v_size)::numeric;
        END IF;
        IF v_price IS NULL OR v_price <= 0 THEN
          RAISE EXCEPTION 'This size is not available right now.';
        END IF;
      END IF;
      -- Name is rebuilt from the real product name + the chosen color/size (never taken from the browser).
      IF v_color IS NOT NULL OR v_size IS NOT NULL THEN
        v_name := v_prod.name || ' (' ||
                  concat_ws(', ', v_color, CASE WHEN v_size IS NOT NULL THEN 'Size ' || v_size END) || ')';
      ELSIF left(coalesce(v_item->>'name', ''), length(v_prod.name)) = v_prod.name THEN
        v_name := left(v_item->>'name', 150);   -- older carts that already had "(Red, Size M)" in the name
      ELSE
        v_name := v_prod.name;
      END IF;

      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id', v_prod.id, 'name', v_name, 'price', v_price, 'quantity', v_qty,
        'color', v_color, 'size', v_size));
    END IF;

    v_subtotal := v_subtotal + v_price * v_qty;
  END LOOP;

  RETURN jsonb_build_object('items', v_out, 'subtotal', v_subtotal);
END;
$$;

REVOKE ALL ON FUNCTION public.price_cart(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.price_cart(jsonb) TO service_role;


-- ############################################################################
-- 2/4  Shipping zones + buy one get one free + checkout   (from sql/bogo_offer.sql)
-- ############################################################################

-- ============================================================================
-- ODARA — "Buy one, get one free" on clothing (Admin -> Offers).  Safe to re-run.
-- Run once in Supabase -> SQL Editor, AFTER RUN_ME_FIRST.sql.
--
-- Rule (same as src/utils/bogo.js, so the bag and the charge always match):
--   for every clothing item the customer pays for, ONE of the gift pieces the admin
--   ticked (site_settings 'storefront' -> bogo.freeIds) is free — cheapest gifts first.
--   If the order only has gift pieces, they pair up: pay for one, the cheaper is free.
-- "Clothing" = anything that is not a perfume (category Perfumes / *fragrance* / has a brand)
-- and not a perfumery oil (category containing the word "oil"/"oils"), like the Shop page.
-- Free units are written on the order lines as "free_qty"; their value is part of discount_amount.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_bogo(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg      jsonb;
  v_ids      bigint[];
  v_buys     int := 0;
  v_idx      int[];
  v_price    numeric[];
  v_cloth    boolean[];
  v_free     int[];
  v_paid     boolean[];
  v_lo       int;
  v_hi       int;
  v_n        int;
  v_amount   numeric(10,2) := 0;
  v_out      jsonb := '[]'::jsonb;
  v_item     jsonb;
  v_ord      int;
  r          record;
BEGIN
  SELECT value->'bogo' INTO v_cfg FROM site_settings WHERE key = 'storefront';
  IF v_cfg IS NULL OR NOT coalesce((v_cfg->>'enabled')::boolean, false)
     OR jsonb_typeof(v_cfg->'freeIds') <> 'array' THEN
    RETURN jsonb_build_object('items', p_items, 'amount', 0);
  END IF;

  v_ids := ARRAY(SELECT x::bigint FROM jsonb_array_elements_text(v_cfg->'freeIds') x WHERE x ~ '^[0-9]+$');
  IF coalesce(array_length(v_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('items', p_items, 'amount', 0);
  END IF;

  -- One row per cart line, with the product's real category/brand.
  FOR r IN
    SELECT (e.ord - 1)::int AS idx,
           (e.val->>'price')::numeric AS price,
           (e.val->>'quantity')::int AS qty,
           p.id IS NOT NULL AND p.id = ANY(v_ids) AS is_gift,
           p.id IS NOT NULL
             AND NOT (coalesce(p.category, '') ~* '\moils?\M')
             AND NOT (lower(btrim(coalesce(p.category, ''))) = 'perfumes'
                      OR coalesce(p.category, '') ~* 'fragrance'
                      OR btrim(coalesce(p.brand, '')) <> '') AS is_clothing
    FROM jsonb_array_elements(p_items) WITH ORDINALITY e(val, ord)
    LEFT JOIN products p
      ON e.val->'blend' IS NULL
     AND (e.val->>'id') ~ '^[0-9]+$'
     AND p.id = (e.val->>'id')::bigint
  LOOP
    IF r.is_gift THEN
      NULL;  -- gift units are collected below, sorted by price
    ELSIF r.is_clothing THEN
      v_buys := v_buys + r.qty;
    END IF;
  END LOOP;

  -- Every gift unit, cheapest first.
  SELECT array_agg(idx ORDER BY price, idx), array_agg(price ORDER BY price, idx), array_agg(is_clothing ORDER BY price, idx)
    INTO v_idx, v_price, v_cloth
  FROM (
    SELECT (e.ord - 1)::int AS idx,
           (e.val->>'price')::numeric AS price,
           NOT (coalesce(p.category, '') ~* '\moils?\M')
             AND NOT (lower(btrim(coalesce(p.category, ''))) = 'perfumes'
                      OR coalesce(p.category, '') ~* 'fragrance'
                      OR btrim(coalesce(p.brand, '')) <> '') AS is_clothing
    FROM jsonb_array_elements(p_items) WITH ORDINALITY e(val, ord)
    JOIN products p
      ON e.val->'blend' IS NULL
     AND (e.val->>'id') ~ '^[0-9]+$'
     AND p.id = (e.val->>'id')::bigint
    CROSS JOIN LATERAL generate_series(1, (e.val->>'quantity')::int) g
    WHERE p.id = ANY(v_ids)
  ) u;

  v_n := jsonb_array_length(p_items);
  v_free := array_fill(0, ARRAY[v_n]);

  IF v_idx IS NOT NULL THEN
    v_hi := array_length(v_idx, 1);
    v_paid := array_fill(false, ARRAY[v_hi]);
    FOR v_lo IN 1 .. array_length(v_idx, 1) LOOP
      CONTINUE WHEN v_paid[v_lo];
      IF v_buys > 0 THEN
        v_buys := v_buys - 1;                 -- a paid clothing item "pays" for this gift
      ELSE
        -- No clothing left to pay for it: the dearest remaining clothing gift is paid for instead.
        WHILE v_hi > v_lo AND (v_paid[v_hi] OR NOT v_cloth[v_hi]) LOOP
          v_hi := v_hi - 1;
        END LOOP;
        EXIT WHEN v_hi <= v_lo;
        v_paid[v_hi] := true;
        v_hi := v_hi - 1;
      END IF;
      v_free[v_idx[v_lo] + 1] := v_free[v_idx[v_lo] + 1] + 1;   -- this (cheapest remaining) gift is free
      v_amount := v_amount + v_price[v_lo];
    END LOOP;
  END IF;

  FOR v_item, v_ord IN SELECT e.val, e.ord::int FROM jsonb_array_elements(p_items) WITH ORDINALITY e(val, ord) LOOP
    IF v_free[v_ord] > 0 THEN
      v_item := v_item || jsonb_build_object('free_qty', v_free[v_ord]);
    END IF;
    v_out := v_out || jsonb_build_array(v_item);
  END LOOP;

  RETURN jsonb_build_object('items', v_out, 'amount', round(v_amount, 2));
END;
$$;

REVOKE ALL ON FUNCTION public.apply_bogo(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_bogo(jsonb) TO service_role;


-- Shipping-zone helper used by create_order() below (also in shipping_zones.sql).
CREATE OR REPLACE FUNCTION public.ship_zone(p_state text) RETURNS int
LANGUAGE sql IMMUTABLE AS $z$
  SELECT CASE
    WHEN p_state IN ('OH','MI','IN','KY','WV','PA') THEN 1
    WHEN p_state IN ('NY','NJ','MD','DE','DC','VA','IL','WI','TN','NC') THEN 2
    WHEN p_state IN ('MA','CT','RI','NH','VT','ME','SC','GA','AL','MS','MO','IA','MN','AR') THEN 3
    WHEN p_state IN ('FL','LA','TX','OK','KS','NE','SD','ND','CO') THEN 4
    WHEN p_state IN ('WY','MT','ID','UT','NV','AZ','NM','WA','OR','CA','AK','HI') THEN 5
    ELSE NULL
  END
$z$;

-- create_order(): same as RUN_ME_FIRST.sql (shipping by distance) + "buy one get one free".
CREATE OR REPLACE FUNCTION public.create_order(
  p_name text, p_email text, p_phone text, p_address text, p_items jsonb,
  p_promo_code text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_number   text;
  v_priced   jsonb;
  v_items    jsonb;
  v_bogo     jsonb;
  v_bogo_amt numeric(10,2) := 0;
  v_subtotal numeric(10,2);
  v_discount numeric(10,2) := 0;
  v_code     text := NULL;
  v_promo    jsonb;
  v_ship_cfg jsonb;
  v_flat     numeric;
  v_free     numeric;
  v_shipping numeric(10,2) := 0;
  v_country  text;
  v_state    text;
  v_zone     int;
  v_fee      numeric;
BEGIN
  IF coalesce(trim(p_name), '') = '' OR coalesce(trim(p_address), '') = ''
     OR p_email IS NULL OR position('@' in p_email) < 2 THEN
    RAISE EXCEPTION 'Please fill in your name, email and address.';
  END IF;

  v_priced   := public.price_cart(p_items);
  v_subtotal := (v_priced->>'subtotal')::numeric;

  -- A product saved without a price is "Price on request": it can't be ordered online.
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_priced->'items') x WHERE coalesce((x->>'price')::numeric, 0) <= 0) THEN
    RAISE EXCEPTION '"%" is price on request — please message us to order it.',
      (SELECT x->>'name' FROM jsonb_array_elements(v_priced->'items') x WHERE coalesce((x->>'price')::numeric, 0) <= 0 LIMIT 1);
  END IF;

  -- Buy one, get one free (Admin -> Offers)
  v_bogo     := public.apply_bogo(v_priced->'items');
  v_items    := v_bogo->'items';
  v_bogo_amt := coalesce((v_bogo->>'amount')::numeric, 0);

  -- The % code applies to what's left to pay after the free gifts.
  IF p_promo_code IS NOT NULL AND length(trim(p_promo_code)) > 0 THEN
    v_promo := public.validate_promo(p_promo_code, p_email);
    IF NOT COALESCE((v_promo->>'valid')::boolean, false) THEN
      RAISE EXCEPTION '%', COALESCE(v_promo->>'message', 'That discount code is not valid.');
    END IF;
    v_discount := round((v_subtotal - v_bogo_amt) * (v_promo->>'percent')::numeric / 100, 2);
    v_code := v_promo->>'code';
  ELSIF v_bogo_amt > 0 THEN
    v_code := 'BOGO';
  END IF;
  v_discount := v_discount + v_bogo_amt;

  -- Shipping: by distance from Ohio (state zones) or one flat fee — set in Admin -> Offers & shipping.
  SELECT value->'shipping' INTO v_ship_cfg FROM site_settings WHERE key = 'storefront';
  v_flat := least(greatest(coalesce((v_ship_cfg->>'flatFee')::numeric, 10), 0), 500);
  v_free := coalesce((v_ship_cfg->>'freeOver')::numeric, 0);
  IF v_free > 0 AND (v_subtotal - v_discount) >= v_free THEN
    v_shipping := 0;
  ELSIF coalesce((v_ship_cfg->>'byZone')::boolean, true) THEN
    -- The address is built as "street, city, ST 12345, Country" by the checkout page.
    v_country := btrim(substring(p_address from ',[[:space:]]*([^,]+)$'));
    IF lower(coalesce(v_country, '')) <> 'united states' THEN
      v_fee := coalesce((v_ship_cfg->>'international')::numeric, 29.99);
      v_shipping := round(least(greatest(v_fee, 0), 500), 2);
    ELSE
      v_state := substring(p_address from ',[[:space:]]*([A-Z]{2})[[:space:]][^,]*,[[:space:]]*[^,]+$');
      v_zone := public.ship_zone(v_state);
      IF v_zone IS NULL THEN
        v_shipping := round(v_flat, 2);
      ELSE
        v_fee := coalesce((v_ship_cfg->'zones'->>(v_zone - 1))::numeric, (ARRAY[5.99, 7.99, 9.99, 12.99, 15.99])[v_zone]);
        v_shipping := round(least(greatest(v_fee, 0), 500), 2);
      END IF;
    END IF;
  ELSE
    v_shipping := round(v_flat, 2);
  END IF;

  v_number := 'ODR-' || right(((extract(epoch from clock_timestamp()) * 1000)::bigint)::text, 6)
                     || upper(substr(md5(random()::text), 1, 5));

  INSERT INTO orders (order_number, customer_name, customer_email, customer_phone,
                      shipping_address, items, total_amount, status, payment_status,
                      discount_code, discount_amount, shipping_amount)
  VALUES (v_number, trim(p_name), trim(p_email), p_phone, trim(p_address), v_items,
          v_subtotal - v_discount + v_shipping, 'pending', 'unpaid', v_code, v_discount, v_shipping);

  RETURN v_number;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order(text, text, text, text, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, jsonb, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';


-- ############################################################################
-- 3/4  Affiliate applications table   (from sql/affiliates.sql)
-- ############################################################################

-- ============================================================================
-- ODARA — Affiliate applications ("Become an Odara Affiliate" → Apply to Join).
-- Safe to re-run. Only CREATES a new table — it does not touch products, orders,
-- customers or anything else. Run once in Supabase -> SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS affiliate_applications (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  social_link VARCHAR(500) NOT NULL,
  products TEXT,                                    -- which Odara products they'd like to feature
  status VARCHAR(20) NOT NULL DEFAULT 'new',        -- new / approved / declined (set by the admin)
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE affiliate_applications ENABLE ROW LEVEL SECURITY;

-- Anyone can apply (with sane sizes, and always as "new").
DROP POLICY IF EXISTS "Anyone can apply to be an affiliate" ON affiliate_applications;
CREATE POLICY "Anyone can apply to be an affiliate" ON affiliate_applications
  FOR INSERT WITH CHECK (
    status = 'new'
    AND length(btrim(name)) BETWEEN 1 AND 120
    AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    AND length(btrim(social_link)) BETWEEN 3 AND 500
    AND coalesce(length(products), 0) <= 2000
  );

-- Only admins can see, update and delete applications.
DROP POLICY IF EXISTS "Admins can read affiliate applications" ON affiliate_applications;
CREATE POLICY "Admins can read affiliate applications" ON affiliate_applications
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update affiliate applications" ON affiliate_applications;
CREATE POLICY "Admins can update affiliate applications" ON affiliate_applications
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete affiliate applications" ON affiliate_applications;
CREATE POLICY "Admins can delete affiliate applications" ON affiliate_applications
  FOR DELETE USING (public.is_admin());

GRANT INSERT ON affiliate_applications TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON affiliate_applications TO authenticated;

NOTIFY pgrst, 'reload schema';


-- ############################################################################
-- 4/4  Affiliate links & sales tracking   (from sql/affiliate_tracking.sql)
-- ############################################################################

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
