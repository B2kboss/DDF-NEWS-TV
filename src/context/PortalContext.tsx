import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabaseClient } from '../lib/supabase.ts';
import type {
  Advertisement,
  BreakingNewsItem,
  Category,
  Reporter,
  SiteSettings,
  SocialLink,
} from '../types/news.ts';

interface PortalContextValue {
  settings: SiteSettings;
  categories: Category[];
  socialLinks: SocialLink[];
  breakingNews: BreakingNewsItem[];
  ads: Advertisement[];
  reporters: Reporter[];
  loading: boolean;
  refreshPortal: () => Promise<void>;
}

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'DDF NEWS',
  tagline: 'সত্যের সন্ধানে নির্ভীক ডিজিটাল সংবাদ মাধ্যম',
  logo_url: '/assets/aistudio/image_95f26446.png',
  contact_email: 'ddfnewstv@gmail.com',
  contact_phone: '+880 1700-000000',
  office_address: 'দেওয়ানগঞ্জ বাজার, জামালপুর ও ঢাকা ব্যুরো অফিস, বাংলাদেশ',
  editor_name: 'প্রধান সম্পাদক, DDF NEWS',
  publisher_name: 'DDF NEWS মিডিয়া নেটওয়ার্ক',
  google_verification_code: '',
  adsense_client_id: '',
  adsense_header_unit: '',
  adsense_homepage_unit: '',
  adsense_sidebar_unit: '',
  adsense_in_article_unit: '',
  adsense_mobile_unit: '',
  adsense_footer_unit: '',
  comments_enabled: 'true',
  comments_require_approval: 'true',
  seo_default_title: 'DDF NEWS – বাংলাদেশের নির্ভরযোগ্য ডিজিটাল সংবাদ মাধ্যম',
  seo_default_description: 'দেওয়ানগঞ্জ, জামালপুর, ইসলামপুর, মেলান্দহ সহ সমগ্র বাংলাদেশ ও আন্তর্জাতিক সর্বশেষ সংবাদ।',
  about_html: '',
  privacy_html: '',
  terms_html: '',
  editorial_policy_html: '',
  advertise_html: '',
};

const PortalContext = createContext<PortalContextValue | null>(null);

function normalizeCategoryItem(c: Record<string, unknown>): Category {
  const parentRaw = c['parent_id'];
  const parentNum =
    parentRaw === null || parentRaw === undefined || String(parentRaw) === ''
      ? null
      : Number(parentRaw);
  const activeRaw = c['is_active'];
  const isActive =
    activeRaw === undefined || activeRaw === null
      ? 1
      : activeRaw === true || activeRaw === 'true' || activeRaw === 1 || activeRaw === '1'
        ? 1
        : 0;
  const slug = String(c['slug'] || c['id'] || '').trim();
  const nameBn = String(c['name_bn'] || c['name'] || c['title'] || c['name_en'] || slug || 'বিভাগ').trim();
  const regionRaw = c['is_region'];
  return {
    ...(c as unknown as Category),
    id: Number(c['id']),
    parent_id: Number.isFinite(parentNum) && parentNum && parentNum > 0 ? parentNum : null,
    name_bn: nameBn,
    name_en: String(c['name_en'] || nameBn),
    slug,
    description: String(c['description'] || ''),
    is_region: regionRaw === true || regionRaw === 'true' || regionRaw === 1 || regionRaw === '1' ? 1 : 0,
    display_order: Number(c['display_order'] ?? c['sort_order'] ?? 0),
    is_active: isActive,
  };
}

async function fetchPublicCategoriesFallback(): Promise<Category[]> {
  if (!isSupabaseConfigured || !supabaseClient) return [];
  try {
    let res = await supabaseClient
      .from('categories')
      .select('*')
      .order('display_order', { ascending: true })
      .order('id', { ascending: true });
    if (res.error) {
      res = await supabaseClient
        .from('categories')
        .select('*')
        .order('id', { ascending: true });
    }
    if (res.error || !Array.isArray(res.data)) {
      if (res.error) {
        console.warn('Supabase categories fallback query failed:', res.error.message);
      }
      return [];
    }
    return (res.data as Array<Record<string, unknown>>)
      .filter((c) => {
        const active = c['is_active'];
        return (
          active === undefined ||
          active === null ||
          (active !== false && active !== 0 && active !== 'false' && active !== '0')
        );
      })
      .map(normalizeCategoryItem);
  } catch (err) {
    console.warn('Supabase categories fallback fetch error:', err);
    return [];
  }
}

async function fetchPublicSettingsFallback(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured || !supabaseClient) return {};
  try {
    const { data, error } = await supabaseClient.from('site_settings').select('key, value');
    if (error || !Array.isArray(data)) {
      if (error) {
        console.warn('Supabase site_settings fallback query failed:', error.message);
      }
      return {};
    }
    const map: Record<string, string> = {};
    for (const row of data as Array<{ key?: unknown; value?: unknown }>) {
      if (typeof row.key === 'string' && row.key.trim()) {
        map[row.key] = typeof row.value === 'string' ? row.value : String(row.value ?? '');
      }
    }
    return map;
  } catch (err) {
    console.warn('Supabase site_settings fallback fetch error:', err);
    return {};
  }
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [breakingNews, setBreakingNews] = useState<BreakingNewsItem[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [reporters, setReporters] = useState<Reporter[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPortal = useCallback(async (attempt = 0): Promise<void> => {
    try {
      const res = await fetch('/api/public/bootstrap', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const rawSettings = (data.settings || {}) as Record<string, string>;
        const mergedSettings =
          Object.keys(rawSettings).length > 0
            ? { ...DEFAULT_SETTINGS, ...rawSettings }
            : { ...DEFAULT_SETTINGS, ...(await fetchPublicSettingsFallback()) };
        setSettings(mergedSettings);
        const rawCats = Array.isArray(data.categories) ? data.categories : [];
        let normalizedCats = rawCats.map((c: Record<string, unknown>) => normalizeCategoryItem(c));
        if (normalizedCats.length === 0) {
          const fallbackCats = await fetchPublicCategoriesFallback();
          if (fallbackCats.length > 0) {
            normalizedCats = fallbackCats;
          }
        }
        setCategories(normalizedCats);
        setSocialLinks(Array.isArray(data.socialLinks) ? data.socialLinks : []);
        setBreakingNews(Array.isArray(data.breakingNews) ? data.breakingNews : []);
        setAds(Array.isArray(data.ads) ? data.ads : []);
        setReporters(Array.isArray(data.reporters) ? data.reporters : []);
      } else {
        console.warn('Failed to load portal bootstrap:', res.status);
        if (attempt < 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
          return refreshPortal(attempt + 1);
        }
        const [fallbackCats, fallbackSettings] = await Promise.all([
          fetchPublicCategoriesFallback(),
          fetchPublicSettingsFallback(),
        ]);
        if (fallbackCats.length > 0) setCategories(fallbackCats);
        if (Object.keys(fallbackSettings).length > 0) {
          setSettings({ ...DEFAULT_SETTINGS, ...fallbackSettings });
        }
      }
    } catch (err) {
      console.warn('Portal bootstrap fetch error:', err);
      if (attempt < 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        return refreshPortal(attempt + 1);
      }
      const [fallbackCats, fallbackSettings] = await Promise.all([
        fetchPublicCategoriesFallback(),
        fetchPublicSettingsFallback(),
      ]);
      if (fallbackCats.length > 0) setCategories(fallbackCats);
      if (Object.keys(fallbackSettings).length > 0) {
        setSettings({ ...DEFAULT_SETTINGS, ...fallbackSettings });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPortal();
  }, [refreshPortal]);

  // Subscribe to Supabase Realtime updates when Supabase is configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabaseClient) return;
    const channel = supabaseClient
      .channel('ddf-news-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => {
        refreshPortal();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'breaking_news' }, () => {
        refreshPortal();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'advertisements' }, () => {
        refreshPortal();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => {
        refreshPortal();
      })
      .subscribe();

    return () => {
      supabaseClient?.removeChannel(channel);
    };
  }, [refreshPortal]);

  return (
    <PortalContext.Provider
      value={{
        settings,
        categories,
        socialLinks,
        breakingNews,
        ads,
        reporters,
        loading,
        refreshPortal,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
