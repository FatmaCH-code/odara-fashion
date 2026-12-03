-- ============================================================================
-- ODARA — FIX for checkout error "function public.ship_zone(text) does not exist".
-- Safe to re-run. Changes NO data. It only adds the small helper that tells the
-- checkout which shipping zone a US state is in (Ohio = zone 1 … West coast = zone 5).
-- Run once in Supabase -> SQL Editor.
-- ============================================================================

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

GRANT EXECUTE ON FUNCTION public.ship_zone(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
