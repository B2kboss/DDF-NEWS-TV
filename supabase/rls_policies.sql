-- DDF NEWS – Supabase Row Level Security (RLS) Policies
-- Apply after running supabase/schema.sql

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reporters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.breaking_news ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_impressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- Helper function to resolve the current user's role safely
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.users WHERE auth_uid = auth.uid() AND status = 'active' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_editorial_admin()
RETURNS BOOLEAN AS $$
  SELECT public.current_user_role() IN ('super_admin', 'admin', 'editor');
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Users & Profiles (PII protected)
CREATE POLICY "Users read own profile or admin" ON public.users
  FOR SELECT USING (auth_uid = auth.uid() OR public.is_editorial_admin());

CREATE POLICY "Super admins manage users" ON public.users
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

CREATE POLICY "Profiles owner or admin" ON public.profiles
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.auth_uid = auth.uid())
    OR public.is_editorial_admin()
  );

-- Public Read Catalog Tables
CREATE POLICY "Public read active categories" ON public.categories
  FOR SELECT USING (is_active = TRUE OR public.is_editorial_admin());
CREATE POLICY "Admins manage categories" ON public.categories
  FOR ALL USING (public.is_editorial_admin());

CREATE POLICY "Public read reporters" ON public.reporters
  FOR SELECT USING (is_active = TRUE OR public.is_editorial_admin());
CREATE POLICY "Admins manage reporters" ON public.reporters
  FOR ALL USING (public.is_editorial_admin());

CREATE POLICY "Public read site settings" ON public.site_settings
  FOR SELECT USING (TRUE);
CREATE POLICY "Admins manage site settings" ON public.site_settings
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

CREATE POLICY "Public read social links" ON public.social_links
  FOR SELECT USING (is_active = TRUE OR public.is_editorial_admin());
CREATE POLICY "Admins manage social links" ON public.social_links
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

-- News Articles
CREATE POLICY "Public read published news" ON public.news
  FOR SELECT USING (
    status = 'published'
    OR public.is_editorial_admin()
    OR EXISTS (SELECT 1 FROM public.users u WHERE u.id = author_user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Reporters insert draft or pending news" ON public.news
  FOR INSERT WITH CHECK (
    public.current_user_role() = 'reporter'
    AND status IN ('draft', 'pending')
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = author_user_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Reporters update own unpublished news" ON public.news
  FOR UPDATE USING (
    public.current_user_role() = 'reporter'
    AND status IN ('draft', 'pending', 'rejected')
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = author_user_id AND u.auth_uid = auth.uid())
  ) WITH CHECK (status IN ('draft', 'pending'));

CREATE POLICY "Editorial admins manage all news" ON public.news
  FOR ALL USING (public.is_editorial_admin());

-- Breaking News
CREATE POLICY "Public read active breaking news" ON public.breaking_news
  FOR SELECT USING (is_active = TRUE OR public.is_editorial_admin());
CREATE POLICY "Admins manage breaking news" ON public.breaking_news
  FOR ALL USING (public.is_editorial_admin());

-- Advertisers & Advertisements
CREATE POLICY "Admins manage advertisers" ON public.advertisers
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

CREATE POLICY "Public read active ads" ON public.advertisements
  FOR SELECT USING (
    (is_active = TRUE AND status = 'active')
    OR public.current_user_role() IN ('super_admin', 'admin')
  );
CREATE POLICY "Admins manage ads" ON public.advertisements
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

-- Ad Impressions & Clicks
CREATE POLICY "Public insert ad impression" ON public.ad_impressions
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins read ad impressions" ON public.ad_impressions
  FOR SELECT USING (public.current_user_role() IN ('super_admin', 'admin'));

CREATE POLICY "Public insert ad click" ON public.ad_clicks
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins read ad clicks" ON public.ad_clicks
  FOR SELECT USING (public.current_user_role() IN ('super_admin', 'admin'));

-- Comments
CREATE POLICY "Public read approved comments" ON public.comments
  FOR SELECT USING (status = 'approved' OR public.is_editorial_admin());
CREATE POLICY "Public submit pending comment" ON public.comments
  FOR INSERT WITH CHECK (status = 'pending');
CREATE POLICY "Admins moderate comments" ON public.comments
  FOR ALL USING (public.is_editorial_admin());

-- Page Views
CREATE POLICY "Public insert page view" ON public.page_views
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins read page views" ON public.page_views
  FOR SELECT USING (public.is_editorial_admin());

-- Media Gallery
CREATE POLICY "Public read media gallery" ON public.media_gallery
  FOR SELECT USING (TRUE);
CREATE POLICY "Staff upload media" ON public.media_gallery
  FOR INSERT WITH CHECK (public.current_user_role() IS NOT NULL);
CREATE POLICY "Admins manage media" ON public.media_gallery
  FOR DELETE USING (public.is_editorial_admin());

-- Notifications
CREATE POLICY "Users read own notifications" ON public.notifications
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.auth_uid = auth.uid())
    OR public.is_editorial_admin()
  );

-- Newsletter & Contact
CREATE POLICY "Public subscribe newsletter" ON public.newsletter_subscribers
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins manage subscribers" ON public.newsletter_subscribers
  FOR SELECT USING (public.current_user_role() IN ('super_admin', 'admin'));

CREATE POLICY "Public send contact message" ON public.contact_messages
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins manage contact messages" ON public.contact_messages
  FOR ALL USING (public.current_user_role() IN ('super_admin', 'admin'));

-- Storage bucket policies for 'news-media'
INSERT INTO storage.buckets (id, name, public)
VALUES ('news-media', 'news-media', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read news-media" ON storage.objects
  FOR SELECT USING (bucket_id = 'news-media');

CREATE POLICY "Authenticated staff upload news-media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'news-media'
    AND public.current_user_role() IN ('super_admin', 'admin', 'editor', 'reporter')
  );

CREATE POLICY "Admins delete news-media" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'news-media'
    AND public.current_user_role() IN ('super_admin', 'admin', 'editor')
  );
