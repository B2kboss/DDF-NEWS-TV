-- DDF NEWS – Complete PostgreSQL / Supabase Database Schema
-- Run this script in your Supabase SQL Editor when deploying with Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (Auth linkage & Role)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'reporter' CHECK (role IN ('super_admin', 'admin', 'editor', 'reporter')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  bio TEXT,
  phone TEXT,
  location TEXT,
  designation TEXT,
  social_facebook TEXT,
  social_twitter TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id SERIAL PRIMARY KEY,
  parent_id INTEGER REFERENCES public.categories(id) ON DELETE SET NULL,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_region BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Reporters
CREATE TABLE IF NOT EXISTS public.reporters (
  id SERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT 'নিজস্ব প্রতিবেদক',
  beat_location TEXT NOT NULL DEFAULT 'বাংলাদেশ',
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  bio TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. News Articles
CREATE TABLE IF NOT EXISTS public.news (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  subtitle TEXT,
  summary TEXT NOT NULL,
  content_html TEXT NOT NULL,
  featured_image TEXT,
  featured_caption TEXT,
  category_id INTEGER NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  location TEXT NOT NULL DEFAULT 'বাংলাদেশ',
  reporter_id INTEGER REFERENCES public.reporters(id) ON DELETE SET NULL,
  author_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'published', 'scheduled', 'rejected')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_important BOOLEAN NOT NULL DEFAULT FALSE,
  is_breaking BOOLEAN NOT NULL DEFAULT FALSE,
  news_type TEXT NOT NULL DEFAULT 'article' CHECK (news_type IN ('article', 'video', 'photo')),
  video_url TEXT,
  gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  view_count BIGINT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_news_status_published ON public.news(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_category ON public.news(category_id);
CREATE INDEX IF NOT EXISTS idx_news_location ON public.news(location);
CREATE INDEX IF NOT EXISTS idx_news_slug ON public.news(slug);
CREATE INDEX IF NOT EXISTS idx_news_view_count ON public.news(view_count DESC);

-- 6. Breaking News Ticker
CREATE TABLE IF NOT EXISTS public.breaking_news (
  id SERIAL PRIMARY KEY,
  headline TEXT NOT NULL,
  news_slug TEXT,
  external_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  priority INTEGER NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Advertisers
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

-- 8. Advertisements
CREATE TABLE IF NOT EXISTS public.advertisements (
  id SERIAL PRIMARY KEY,
  advertiser_id INTEGER REFERENCES public.advertisers(id) ON DELETE SET NULL,
  advertiser_name TEXT DEFAULT '',
  title TEXT NOT NULL,
  position TEXT NOT NULL CHECK (position IN (
    'header_banner', 'homepage_top', 'homepage_sidebar', 'between_sections',
    'article_top', 'article_middle', 'article_bottom', 'mobile_banner', 'footer_banner'
  )),
  ad_type TEXT NOT NULL DEFAULT 'image' CHECK (ad_type IN ('image', 'html', 'adsense')),
  image_url TEXT,
  target_url TEXT,
  html_code TEXT,
  adsense_code TEXT,
  adsense_slot_id TEXT,
  start_date DATE,
  end_date DATE,
  campaign_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'expired', 'disabled')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  impressions BIGINT NOT NULL DEFAULT 0,
  clicks BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advertisements_position_status ON public.advertisements(position, status, is_active);

-- 9. Ad Impressions & Clicks (deduplicated analytics)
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

-- 8. Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id SERIAL PRIMARY KEY,
  news_id INTEGER NOT NULL REFERENCES public.news(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_news_status ON public.comments(news_id, status);

-- 9. Page Views
CREATE TABLE IF NOT EXISTS public.page_views (
  id BIGSERIAL PRIMARY KEY,
  news_id INTEGER REFERENCES public.news(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  referrer TEXT,
  user_agent TEXT,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_page_views_news ON public.page_views(news_id, viewed_at DESC);

-- 10. Site Settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Social Links
CREATE TABLE IF NOT EXISTS public.social_links (
  id SERIAL PRIMARY KEY,
  platform TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0
);

-- 12. Media Gallery
CREATE TABLE IF NOT EXISTS public.media_gallery (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  caption TEXT,
  file_url TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'photo' CHECK (media_type IN ('photo', 'video', 'logo', 'ad')),
  category_tag TEXT,
  uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id SERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_path TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Newsletter & Contact Inquiries
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'replied')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_news_updated BEFORE UPDATE ON public.news
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- After running this schema, run supabase/migrations/002_seed_default_categories.sql
-- (the app server also auto-seeds default categories on first request if public.categories is empty).
