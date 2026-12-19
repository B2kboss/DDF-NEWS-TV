export type UserRole = 'super_admin' | 'admin' | 'editor' | 'reporter';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  status: 'active' | 'suspended';
  avatar_url: string;
}

export interface Category {
  id: number;
  parent_id: number | null;
  name_bn: string;
  name_en: string;
  slug: string;
  description: string;
  is_region: number;
  display_order: number;
  is_active: number;
}

export type ReporterStatus = 'pending' | 'active' | 'suspended' | 'reported' | 'rejected';

export interface Reporter {
  id: number;
  user_id: number | null;
  name: string;
  designation: string;
  beat_location: string;
  email?: string;
  phone?: string;
  avatar_url: string;
  bio: string;
  status?: ReporterStatus;
  status_reason?: string;
  status_updated_at?: string;
  is_active: number;
}

export interface NewsItem {
  id: number;
  title: string;
  slug: string;
  subtitle: string;
  summary: string;
  content_html?: string;
  featured_image: string;
  featured_caption: string;
  category_id: number;
  category_parent_id?: number | null;
  category_name: string;
  category_name_en?: string;
  category_slug: string;
  location: string;
  reporter_id: number | null;
  reporter_name: string | null;
  reporter_designation: string | null;
  reporter_avatar?: string;
  reporter_bio?: string;
  author_user_id: number | null;
  status: 'draft' | 'pending' | 'published' | 'scheduled' | 'rejected';
  is_featured: number;
  is_important: number;
  is_breaking: number;
  news_type: 'article' | 'video' | 'photo';
  video_url: string;
  gallery_images_json?: string;
  view_count: number;
  published_at: string | null;
  scheduled_at: string | null;
  seo_title?: string;
  seo_description?: string;
  seo_keywords?: string;
  created_at: string;
  updated_at?: string;
}

export interface BreakingNewsItem {
  id: number;
  headline: string;
  news_slug: string;
  external_url: string;
  is_active: number;
  priority: number;
  expires_at: string | null;
}

export type AdPosition =
  | 'header_banner'
  | 'homepage_top'
  | 'homepage_sidebar'
  | 'between_sections'
  | 'article_top'
  | 'article_middle'
  | 'article_bottom'
  | 'mobile_banner'
  | 'footer_banner';

export interface Advertiser {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  is_active: number;
  campaigns_count?: number;
  total_spend?: number;
  created_at: string;
}

export interface Advertisement {
  id: number;
  advertiser_id?: number | null;
  advertiser_name?: string;
  resolved_advertiser_name?: string;
  title: string;
  position: AdPosition;
  ad_type: 'image' | 'html' | 'adsense';
  image_url: string;
  target_url: string;
  html_code?: string;
  adsense_code: string;
  adsense_slot_id?: string;
  start_date: string;
  end_date: string;
  campaign_price?: number;
  status?: 'active' | 'paused' | 'expired' | 'disabled';
  is_active: number;
  impressions: number;
  clicks: number;
}

export interface AdAnalyticsData {
  summary: {
    totalCampaigns: number;
    activeCampaigns: number;
    totalImpressions: number;
    totalClicks: number;
    ctr: number;
  };
  campaigns: Advertisement[];
  dailyStats: Array<{ date: string; impressions: number; clicks: number }>;
  monthlyStats: Array<{ month: string; impressions: number; clicks: number }>;
}

export interface CommentItem {
  id: number;
  news_id: number;
  news_title?: string;
  news_slug?: string;
  author_name: string;
  author_email?: string;
  body: string;
  status?: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface SocialLink {
  id: number;
  platform: string;
  label: string;
  url: string;
  is_active: number;
  display_order: number;
}

export interface MediaItem {
  id: number;
  title: string;
  caption: string;
  file_url: string;
  media_type: 'photo' | 'video' | 'logo' | 'ad';
  category_tag: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  link_path: string;
  is_read: number;
  created_at: string;
}

export interface SiteSettings {
  site_name: string;
  tagline: string;
  logo_url: string;
  contact_email: string;
  contact_phone: string;
  office_address: string;
  editor_name: string;
  publisher_name: string;
  google_verification_code: string;
  adsense_client_id: string;
  adsense_header_unit: string;
  adsense_homepage_unit: string;
  adsense_sidebar_unit: string;
  adsense_in_article_unit: string;
  adsense_mobile_unit: string;
  adsense_footer_unit: string;
  comments_enabled: string;
  comments_require_approval: string;
  seo_default_title: string;
  seo_default_description: string;
  about_html: string;
  privacy_html: string;
  terms_html: string;
  editorial_policy_html: string;
  advertise_html: string;
  [key: string]: string;
}
