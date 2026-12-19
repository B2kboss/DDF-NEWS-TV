-- DDF NEWS – Migration 004: Complete Site Settings, Social Links, Storage & Reporter Backfill Fix
-- Safe to run multiple times in Supabase SQL Editor.

-- 1. Ensure public.site_settings table exists with UNIQUE key & updated_at
CREATE TABLE IF NOT EXISTS public.site_settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Ensure public read & service_role full access on site_settings
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON TABLE public.site_settings TO anon, authenticated;
GRANT ALL ON TABLE public.site_settings TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read site settings" ON public.site_settings;
CREATE POLICY "Public read site settings"
  ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Service role manage site settings" ON public.site_settings;
CREATE POLICY "Service role manage site settings"
  ON public.site_settings
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 2. Ensure public.social_links read & service_role access
CREATE TABLE IF NOT EXISTS public.social_links (
  id SERIAL PRIMARY KEY,
  platform TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0
);

GRANT SELECT ON TABLE public.social_links TO anon, authenticated;
GRANT ALL ON TABLE public.social_links TO service_role;

ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read social links" ON public.social_links;
CREATE POLICY "Public read social links"
  ON public.social_links
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Service role manage social links" ON public.social_links;
CREATE POLICY "Service role manage social links"
  ON public.social_links
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 2B. Ensure public.reporters permissions (PII-safe public read + service_role full access)
GRANT ALL ON TABLE public.reporters TO service_role;
GRANT SELECT (id, user_id, name, designation, beat_location, avatar_url, bio, is_active, created_at)
  ON TABLE public.reporters TO anon, authenticated;

ALTER TABLE public.reporters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active reporters" ON public.reporters;
DROP POLICY IF EXISTS "Public read reporters" ON public.reporters;
CREATE POLICY "Public read active reporters"
  ON public.reporters
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Service role manage reporters" ON public.reporters;
CREATE POLICY "Service role manage reporters"
  ON public.reporters
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 3. Ensure public Storage bucket 'news-media' exists for logo & news image uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('news-media', 'news-media', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "Public read news-media" ON storage.objects;
CREATE POLICY "Public read news-media"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'news-media');

-- 4. One-time safe backfill: add existing auth.users who are missing from public.reporters
INSERT INTO public.reporters (
  name,
  designation,
  beat_location,
  email,
  phone,
  avatar_url,
  status,
  is_active,
  status_updated_at
)
SELECT
  COALESCE(
    NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
    NULLIF(split_part(LOWER(COALESCE(u.email, '')), '@', 1), ''),
    'প্রতিবেদক'
  ),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'designation'), ''), 'নিজস্ব প্রতিবেদক'),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'beat_location'), ''), 'বাংলাদেশ'),
  NULLIF(LOWER(COALESCE(u.email, '')), ''),
  NULLIF(TRIM(u.raw_user_meta_data->>'phone'), ''),
  NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
  CASE
    WHEN LOWER(COALESCE(u.raw_app_meta_data->>'role', '')) IN ('super_admin', 'admin', 'editor')
      THEN 'active'
    ELSE 'pending'
  END,
  CASE
    WHEN LOWER(COALESCE(u.raw_app_meta_data->>'role', '')) IN ('super_admin', 'admin', 'editor')
      THEN TRUE
    ELSE FALSE
  END,
  NOW()
FROM auth.users u
WHERE COALESCE(u.email, '') <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.reporters r
    WHERE LOWER(COALESCE(r.email, '')) = LOWER(u.email)
  );
