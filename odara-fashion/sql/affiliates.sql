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
