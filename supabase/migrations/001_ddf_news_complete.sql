-- DDF NEWS – Idempotent Migration 001: Complete Advertising, Analytics & Storage Support
-- Safe to run on an existing DDF NEWS Supabase project (preserves all existing data).

CREATE TABLE IF NOT EXISTS public.advertisers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS advertiser_id INTEGER REFERENCES public.advertisers(id) ON DELETE SET NULL;
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS advertiser_name TEXT DEFAULT '';
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS html_code TEXT;
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS adsense_slot_id TEXT;
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS campaign_price NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.advertisements ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.advertisements DROP CONSTRAINT IF EXISTS advertisements_position_check;
ALTER TABLE public.advertisements ADD CONSTRAINT advertisements_position_check CHECK (
  position IN (
    'header_banner', 'homepage_top', 'homepage_sidebar', 'between_sections',
    'article_top', 'article_middle', 'article_bottom', 'mobile_banner', 'footer_banner'
  )
);

ALTER TABLE public.advertisements DROP CONSTRAINT IF EXISTS advertisements_ad_type_check;
ALTER TABLE public.advertisements ADD CONSTRAINT advertisements_ad_type_check CHECK (
  ad_type IN ('image', 'html', 'adsense')
);

ALTER TABLE public.advertisements DROP CONSTRAINT IF EXISTS advertisements_status_check;
ALTER TABLE public.advertisements ADD CONSTRAINT advertisements_status_check CHECK (
  status IN ('active', 'paused', 'expired', 'disabled')
);

CREATE TABLE IF NOT EXISTS public.ad_impressions (
  id BIGSERIAL PRIMARY KEY,
  advertisement_id INTEGER NOT NULL REFERENCES public.advertisements(id) ON DELETE CASCADE,
  position TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_impressions_ad_date ON public.ad_impressions(advertisement_id, event_date);

CREATE TABLE IF NOT EXISTS public.ad_clicks (
  id BIGSERIAL PRIMARY KEY,
  advertisement_id INTEGER NOT NULL REFERENCES public.advertisements(id) ON DELETE CASCADE,
  position TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_clicks_ad_date ON public.ad_clicks(advertisement_id, event_date);

-- Auto-expire ended ad campaigns helper function
CREATE OR REPLACE FUNCTION public.expire_ended_advertisements()
RETURNS VOID AS $$
BEGIN
  UPDATE public.advertisements
  SET status = 'expired', is_active = FALSE, updated_at = NOW()
  WHERE end_date IS NOT NULL
    AND end_date < CURRENT_DATE
    AND status <> 'expired';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Realtime publication for live breaking ticker and news updates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.news;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.breaking_news;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
