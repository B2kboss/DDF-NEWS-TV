import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Flag,
  FolderTree,
  Globe,
  Image as ImageIcon,
  Inbox,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Newspaper,
  Pause,
  PenSquare,
  Play,
  Plus,
  Radio,
  Search,
  Settings,
  Share2,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';
import { formatBanglaDateTime, getParentCategories, toBengaliDigits } from '../lib/formatters.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { NewsEditorModal } from '../components/NewsEditorModal.tsx';
import type {
  AdAnalyticsData,
  AdPosition,
  Advertisement,
  Advertiser,
  BreakingNewsItem,
  CommentItem,
  MediaItem,
  NewsItem,
  Reporter,
  ReporterStatus,
  UserRole,
} from '../types/news.ts';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

type AdminTab =
  | 'analytics'
  | 'news'
  | 'categories'
  | 'breaking'
  | 'reporters'
  | 'ads'
  | 'advertisers'
  | 'ad_analytics'
  | 'media'
  | 'comments'
  | 'inbox'
  | 'settings_site'
  | 'settings_seo'
  | 'settings_social'
  | 'users';

const AD_POSITIONS: Array<{ value: AdPosition; label: string }> = [
  { value: 'header_banner', label: 'হেডার ব্যানার (Header Banner – 728×90)' },
  { value: 'homepage_top', label: 'হোমপেজ টপ ব্যানার (Homepage Top)' },
  { value: 'homepage_sidebar', label: 'হোমপেজ সাইডবার (Sidebar – 300×250)' },
  { value: 'between_sections', label: 'সেকশনের মাঝে (Between News Sections)' },
  { value: 'article_top', label: 'সংবাদের শীর্ষে (News Article Top)' },
  { value: 'article_middle', label: 'সংবাদের মাঝে (News Article Middle)' },
  { value: 'article_bottom', label: 'সংবাদের নিচে (News Article Bottom)' },
  { value: 'mobile_banner', label: 'মোবাইল ব্যানার (Mobile Responsive Banner)' },
  { value: 'footer_banner', label: 'ফুটার বিজ্ঞাপন (Footer Advertisement)' },
];

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const { user, authFetch, logout } = useAuth();
  const { settings, categories, socialLinks, refreshPortal } = usePortal();
  const isSystemAdmin = user ? ['super_admin', 'admin'].includes(user.role) : false;

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingNews, setEditingNews] = useState<NewsItem | null | undefined>(undefined);
  const [bannerMsg, setBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Dashboard Overview
  const [stats, setStats] = useState({
    publishedCount: 0,
    draftCount: 0,
    pendingCount: 0,
    scheduledCount: 0,
    totalViews: 0,
    categoriesCount: 0,
    reportersCount: 0,
    pendingCommentsCount: 0,
    unreadMessagesCount: 0,
    subscribersCount: 0,
    activeAdsCount: 0,
    totalAdImpressions: 0,
    totalAdClicks: 0,
  });
  const [recentNews, setRecentNews] = useState<NewsItem[]>([]);
  const [topViewed, setTopViewed] = useState<NewsItem[]>([]);

  // News Management
  const [allNews, setAllNews] = useState<NewsItem[]>([]);
  const [newsFilterStatus, setNewsFilterStatus] = useState('');
  const [newsFilterQuery, setNewsFilterQuery] = useState('');

  // Breaking
  const [breakingList, setBreakingList] = useState<BreakingNewsItem[]>([]);
  const [newBreakingText, setNewBreakingText] = useState('');
  const [newBreakingSlug, setNewBreakingSlug] = useState('');

  // Categories
  const [newCatBn, setNewCatBn] = useState('');
  const [newCatEn, setNewCatEn] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatParentId, setNewCatParentId] = useState<number | ''>('');
  const [newCatRegion, setNewCatRegion] = useState(false);

  // Reporters Management
  const [reportersList, setReportersList] = useState<
    Array<Reporter & { user_email?: string; user_status?: string; articles_count?: number }>
  >([]);
  const [editingReporter, setEditingReporter] = useState<Reporter | null>(null);
  const [reporterStatusFilter, setReporterStatusFilter] = useState<'all' | ReporterStatus>('all');
  const [reporterActionId, setReporterActionId] = useState<number | null>(null);
  const [confirmDeleteReporter, setConfirmDeleteReporter] = useState<
    (Reporter & { user_email?: string }) | null
  >(null);

  // Users Management
  const [usersList, setUsersList] = useState<
    Array<{ id: number | string; email: string; full_name: string; role: UserRole; status: string; created_at: string }>
  >([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('reporter');
  const [newUserDesignation, setNewUserDesignation] = useState('নিজস্ব প্রতিবেদক');
  const [newUserLocation, setNewUserLocation] = useState('দেওয়ানগঞ্জ');
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userActionId, setUserActionId] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<{
    id: number | string;
    full_name: string;
    email: string;
    role: UserRole;
  } | null>(null);

  // Advertisers Management
  const [advertisersList, setAdvertisersList] = useState<Advertiser[]>([]);
  const [editingAdvertiserId, setEditingAdvertiserId] = useState<number | null>(null);
  const [advName, setAdvName] = useState('');
  const [advCompany, setAdvCompany] = useState('');
  const [advEmail, setAdvEmail] = useState('');
  const [advPhone, setAdvPhone] = useState('');
  const [advAddress, setAdvAddress] = useState('');
  const [advNotes, setAdvNotes] = useState('');

  // Advertisements Management
  const [adsList, setAdsList] = useState<Advertisement[]>([]);
  const [editingAdId, setEditingAdId] = useState<number | null>(null);
  const [adTitle, setAdTitle] = useState('');
  const [adAdvertiserId, setAdAdvertiserId] = useState<number | ''>('');
  const [adAdvertiserName, setAdAdvertiserName] = useState('');
  const [adPos, setAdPos] = useState<AdPosition>('homepage_top');
  const [adType, setAdType] = useState<'image' | 'html' | 'adsense'>('image');
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adTargetUrl, setAdTargetUrl] = useState('');
  const [adHtmlCode, setAdHtmlCode] = useState('');
  const [adSlotId, setAdSlotId] = useState('');
  const [adStart, setAdStart] = useState('');
  const [adEnd, setAdEnd] = useState('');
  const [adPrice, setAdPrice] = useState('');
  const adFileRef = useRef<HTMLInputElement>(null);

  // Ad Analytics
  const [adAnalytics, setAdAnalytics] = useState<AdAnalyticsData | null>(null);

  // Comments
  const [commentsList, setCommentsList] = useState<CommentItem[]>([]);

  // Media
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const mediaFileRef = useRef<HTMLInputElement>(null);

  // Inbox
  const [messagesList, setMessagesList] = useState<
    Array<{ id: number; name: string; email: string; phone: string; subject: string; message: string; status: string; created_at: string }>
  >([]);
  const [subscribersList, setSubscribersList] = useState<
    Array<{ id: number; email: string; subscribed_at: string }>
  >([]);

  // Settings
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [socialForm, setSocialForm] = useState(socialLinks);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const lastSyncedSettingsRef = useRef<Record<string, string> | null>(null);

  useDocumentSEO({
    title: 'অ্যাডমিন ড্যাশবোর্ড | DDF NEWS',
    description: 'DDF NEWS নিউজরুম ও কনটেন্ট ম্যানেজমেন্ট সিস্টেম।',
    noindex: true,
  });

  useEffect(() => {
    const incoming = { ...settings } as Record<string, string>;
    const prevSynced = lastSyncedSettingsRef.current;
    if (!prevSynced) {
      lastSyncedSettingsRef.current = incoming;
      setSettingsForm(incoming);
    } else {
      setSettingsForm((prev) => {
        const next = { ...prev };
        for (const [k, v] of Object.entries(incoming)) {
          const isDirty = prev[k] !== undefined && prev[k] !== prevSynced[k];
          if (!isDirty) {
            next[k] = v;
          }
        }
        return next;
      });
      lastSyncedSettingsRef.current = incoming;
    }
    setSocialForm((prev) => (prev.length === 0 ? socialLinks : prev));
  }, [settings, socialLinks]);

  const notify = (ok: boolean, text: string) => {
    setBannerMsg({ ok, text });
    window.setTimeout(() => setBannerMsg(null), 4000);
  };

  const loadAnalytics = useCallback(async () => {
    const res = await authFetch('/api/admin/analytics');
    if (res.ok) {
      const d = await res.json();
      setStats(d.stats);
      setRecentNews(d.recentNews || []);
      setTopViewed(d.topViewed || []);
    }
  }, [authFetch]);

  const loadNews = useCallback(async () => {
    const params = new URLSearchParams();
    if (newsFilterStatus) params.set('status', newsFilterStatus);
    if (newsFilterQuery) params.set('q', newsFilterQuery);
    const res = await authFetch(`/api/admin/news?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setAllNews(d.items || []);
    }
  }, [authFetch, newsFilterStatus, newsFilterQuery]);

  const loadTabData = useCallback(async () => {
    if (tab === 'analytics') await loadAnalytics();
    if (tab === 'news') await loadNews();
    if (tab === 'breaking') {
      const res = await authFetch('/api/admin/breaking');
      if (res.ok) setBreakingList((await res.json()).items || []);
    }
    if (tab === 'reporters') {
      const res = await authFetch('/api/admin/reporters');
      if (res.ok) {
        setReportersList((await res.json()).items || []);
      } else {
        const d = await res.json().catch(() => ({}));
        notify(false, d.error || 'প্রতিবেদক তালিকা লোড করা যায়নি।');
      }
    }
    if (tab === 'users' && isSystemAdmin) {
      const res = await authFetch('/api/admin/users');
      if (res.ok) setUsersList((await res.json()).users || []);
    }
    if (tab === 'advertisers' && isSystemAdmin) {
      const res = await authFetch('/api/admin/advertisers');
      if (res.ok) setAdvertisersList((await res.json()).items || []);
    }
    if (tab === 'ads' && isSystemAdmin) {
      const [adsRes, advRes] = await Promise.all([
        authFetch('/api/admin/ads'),
        authFetch('/api/admin/advertisers'),
      ]);
      if (adsRes.ok) setAdsList((await adsRes.json()).items || []);
      if (advRes.ok) setAdvertisersList((await advRes.json()).items || []);
    }
    if (tab === 'ad_analytics' && isSystemAdmin) {
      const res = await authFetch('/api/admin/ads/analytics');
      if (res.ok) setAdAnalytics(await res.json());
    }
    if (tab === 'comments') {
      const res = await authFetch('/api/admin/comments');
      if (res.ok) setCommentsList((await res.json()).items || []);
    }
    if (tab === 'media') {
      const res = await authFetch('/api/admin/media');
      if (res.ok) setMediaList((await res.json()).items || []);
    }
    if (tab === 'inbox' && isSystemAdmin) {
      const res = await authFetch('/api/admin/inbox');
      if (res.ok) {
        const d = await res.json();
        setMessagesList(d.messages || []);
        setSubscribersList(d.subscribers || []);
      }
    }
  }, [tab, authFetch, isSystemAdmin, loadAnalytics, loadNews]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const uploadImage = async (file: File, mediaType: string): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('media_type', mediaType);
    const res = await authFetch('/api/upload', { method: 'POST', body: fd });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'আপলোড ব্যর্থ');
    return d.url as string;
  };

  const quickUpdateNewsStatus = async (item: NewsItem, nextStatus: NewsItem['status']) => {
    const res = await authFetch(`/api/newsroom/news/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadNews();
      await loadAnalytics();
      await refreshPortal();
      notify(true, 'সংবাদের অবস্থা হালনাগাদ করা হয়েছে।');
    }
  };

  const handleDeleteNews = async (id: number) => {
    try {
      const res = await authFetch(`/api/newsroom/news/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({} as { error?: string }));
      if (!res.ok) {
        notify(false, data.error || 'সংবাদটি মুছে ফেলা যায়নি।');
        return;
      }
      setAllNews((prev) => prev.filter((n) => n.id !== id));
      await Promise.all([loadNews(), loadAnalytics(), refreshPortal()]);
      notify(true, 'সংবাদটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
    } catch {
      notify(false, 'সংবাদটি মুছে ফেলার সময় সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।');
    }
  };

  const handleAddBreaking = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/breaking', {
      method: 'POST',
      body: JSON.stringify({ headline: newBreakingText, news_slug: newBreakingSlug }),
    });
    if (res.ok) {
      setNewBreakingText('');
      setNewBreakingSlug('');
      await loadTabData();
      await refreshPortal();
      notify(true, 'ব্রেকিং নিউজ যুক্ত হয়েছে।');
    }
  };

  const handleToggleBreaking = async (item: BreakingNewsItem) => {
    const res = await authFetch(`/api/admin/breaking/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: item.is_active === 0 }),
    });
    if (res.ok) {
      await loadTabData();
      await refreshPortal();
    }
  };

  const handleDeleteBreaking = async (id: number) => {
    const res = await authFetch(`/api/admin/breaking/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadTabData();
      await refreshPortal();
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name_bn: newCatBn,
        name_en: newCatEn,
        slug: newCatSlug,
        parent_id: newCatParentId || null,
        is_region: newCatRegion,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(false, d.error || 'বিভাগ যোগ করা যায়নি।');
      return;
    }
    setNewCatBn('');
    setNewCatEn('');
    setNewCatSlug('');
    setNewCatParentId('');
    await refreshPortal();
    notify(true, 'নতুন বিভাগ যুক্ত হয়েছে।');
  };

  const handleDeleteCategory = async (id: number) => {
    const res = await authFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (!res.ok) {
      notify(false, d.error || 'মুছে ফেলা যায়নি।');
      return;
    }
    await refreshPortal();
    notify(true, 'বিভাগ মুছে ফেলা হয়েছে।');
  };

  const getEffectiveReporterStatus = (r: Reporter): ReporterStatus => {
    if (
      r.status === 'pending' ||
      r.status === 'active' ||
      r.status === 'suspended' ||
      r.status === 'reported' ||
      r.status === 'rejected'
    ) {
      return r.status;
    }
    return r.is_active === 1 ? 'active' : 'suspended';
  };

  const handleSaveReporter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReporter) return;
    const nextStatus = getEffectiveReporterStatus(editingReporter);
    const res = await authFetch(`/api/admin/reporters/${editingReporter.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: editingReporter.name,
        designation: editingReporter.designation,
        beat_location: editingReporter.beat_location,
        phone: editingReporter.phone || '',
        bio: editingReporter.bio || '',
        status: nextStatus,
        status_reason: editingReporter.status_reason || '',
        is_active: nextStatus === 'active',
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setEditingReporter(null);
      await loadTabData();
      await refreshPortal();
      notify(true, 'প্রতিবেদকের তথ্য হালনাগাদ হয়েছে।');
    } else {
      notify(false, d.error || 'প্রতিবেদকের তথ্য সংরক্ষণ করা যায়নি।');
    }
  };

  const handleSetReporterStatus = async (reporter: Reporter, status: ReporterStatus) => {
    setReporterActionId(reporter.id);
    try {
      const res = await authFetch(`/api/admin/reporters/${reporter.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(false, d.error || 'প্রতিবেদকের স্ট্যাটাস পরিবর্তন করা যায়নি।');
        return;
      }
      await loadTabData();
      await refreshPortal();
      const labelMap: Record<ReporterStatus, string> = {
        active: 'সক্রিয় করা হয়েছে',
        pending: 'অপেক্ষমাণ করা হয়েছে',
        suspended: 'সাসপেন্ড করা হয়েছে',
        reported: 'রিপোর্ট করা হয়েছে',
        rejected: 'রিজেক্ট করা হয়েছে',
      };
      notify(true, `${reporter.name}-কে ${labelMap[status]}।`);
    } finally {
      setReporterActionId(null);
    }
  };

  const handleConfirmDeleteReporter = async () => {
    if (!confirmDeleteReporter) return;
    setReporterActionId(confirmDeleteReporter.id);
    try {
      const res = await authFetch(`/api/admin/reporters/${confirmDeleteReporter.id}`, {
        method: 'DELETE',
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(false, d.error || 'প্রতিবেদক মুছে ফেলা যায়নি।');
        return;
      }
      setConfirmDeleteReporter(null);
      await loadTabData();
      await refreshPortal();
      notify(true, 'প্রতিবেদক স্থায়ীভাবে মুছে ফেলা হয়েছে।');
    } finally {
      setReporterActionId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: newUserEmail,
        full_name: newUserName,
        password: newUserPassword,
        role: newUserRole,
        designation: newUserDesignation,
        beat_location: newUserLocation,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(false, d.error || 'ব্যবহারকারী তৈরি করা যায়নি।');
      return;
    }
    setNewUserEmail('');
    setNewUserName('');
    setNewUserPassword('');
    await loadTabData();
    await refreshPortal();
    notify(true, 'নতুন অ্যাকাউন্ট তৈরি হয়েছে।');
  };

  const handleUpdateUserRoleStatus = async (id: number | string, role: UserRole, status: string) => {
    const key = String(id);
    setUserActionId(key);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ role, status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(false, d.error || 'ব্যবহারকারীর তথ্য হালনাগাদ করা যায়নি।');
        return;
      }
      await loadTabData();
      notify(true, 'ব্যবহারকারীর তথ্য হালনাগাদ হয়েছে।');
    } catch {
      notify(false, 'নেটওয়ার্ক সমস্যার কারণে হালনাগাদ করা যায়নি।');
    } finally {
      setUserActionId(null);
    }
  };

  const handleSetUserStatus = async (id: number | string, status: 'active' | 'suspended') => {
    const key = String(id);
    setUserActionId(key);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(key)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(false, d.error || 'ব্যবহারকারীর অবস্থা পরিবর্তন করা যায়নি।');
        return;
      }
      await loadTabData();
      await refreshPortal();
      notify(
        true,
        status === 'suspended'
          ? 'ব্যবহারকারীর অ্যাকাউন্ট স্থগিত (Disable) করা হয়েছে।'
          : 'ব্যবহারকারীর অ্যাকাউন্ট পুনরায় সক্রিয় করা হয়েছে।',
      );
    } catch {
      notify(false, 'নেটওয়ার্ক সমস্যার কারণে অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setUserActionId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    const key = String(confirmDeleteUser.id);
    setUserActionId(key);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(key)}`, {
        method: 'DELETE',
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(false, d.error || 'ব্যবহারকারী মুছে ফেলা যায়নি।');
        return;
      }
      setConfirmDeleteUser(null);
      await loadTabData();
      await refreshPortal();
      notify(true, 'ব্যবহারকারীর অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।');
    } catch {
      notify(false, 'নেটওয়ার্ক সমস্যার কারণে মুছে ফেলা যায়নি।');
    } finally {
      setUserActionId(null);
    }
  };

  const resetAdvertiserForm = () => {
    setEditingAdvertiserId(null);
    setAdvName('');
    setAdvCompany('');
    setAdvEmail('');
    setAdvPhone('');
    setAdvAddress('');
    setAdvNotes('');
  };

  const handleSaveAdvertiser = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingAdvertiserId
      ? `/api/admin/advertisers/${editingAdvertiserId}`
      : '/api/admin/advertisers';
    const method = editingAdvertiserId ? 'PUT' : 'POST';
    const res = await authFetch(url, {
      method,
      body: JSON.stringify({
        name: advName,
        company: advCompany,
        email: advEmail,
        phone: advPhone,
        address: advAddress,
        notes: advNotes,
        is_active: true,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(false, d.error || 'বিজ্ঞাপনদাতা সংরক্ষণ ব্যর্থ হয়েছে।');
      return;
    }
    resetAdvertiserForm();
    await loadTabData();
    notify(true, editingAdvertiserId ? 'বিজ্ঞাপনদাতার তথ্য হালনাগাদ হয়েছে।' : 'নতুন বিজ্ঞাপনদাতা যুক্ত হয়েছে।');
  };

  const resetAdForm = () => {
    setEditingAdId(null);
    setAdTitle('');
    setAdAdvertiserId('');
    setAdAdvertiserName('');
    setAdPos('homepage_top');
    setAdType('image');
    setAdImageUrl('');
    setAdTargetUrl('');
    setAdHtmlCode('');
    setAdSlotId('');
    setAdStart('');
    setAdEnd('');
    setAdPrice('');
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: adTitle,
      advertiser_id: adAdvertiserId || null,
      advertiser_name: adAdvertiserName,
      position: adPos,
      ad_type: adType,
      image_url: adImageUrl,
      target_url: adTargetUrl,
      html_code: adHtmlCode,
      adsense_slot_id: adSlotId,
      start_date: adStart,
      end_date: adEnd,
      campaign_price: Number(adPrice || 0),
    };
    const url = editingAdId ? `/api/admin/ads/${editingAdId}` : '/api/admin/ads';
    const method = editingAdId ? 'PUT' : 'POST';
    const res = await authFetch(url, {
      method,
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(false, d.error || 'বিজ্ঞাপন সংরক্ষণ ব্যর্থ হয়েছে।');
      return;
    }
    resetAdForm();
    await loadTabData();
    await refreshPortal();
    notify(true, editingAdId ? 'বিজ্ঞাপন ক্যাম্পেইন হালনাগাদ হয়েছে।' : 'নতুন বিজ্ঞাপন প্রকাশিত হয়েছে।');
  };

  const handleAdStatusAction = async (
    ad: Advertisement,
    nextStatus: 'active' | 'paused' | 'disabled',
  ) => {
    const res = await authFetch(`/api/admin/ads/${ad.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus, is_active: nextStatus === 'active' }),
    });
    if (res.ok) {
      await loadTabData();
      await refreshPortal();
      notify(true, 'বিজ্ঞাপন ক্যাম্পেইনের অবস্থা পরিবর্তিত হয়েছে।');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: settingsForm, socialLinks: socialForm }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        if (d.settings && typeof d.settings === 'object') {
          const saved = { ...settingsForm, ...(d.settings as Record<string, string>) };
          lastSyncedSettingsRef.current = saved;
          setSettingsForm(saved);
        } else {
          lastSyncedSettingsRef.current = { ...settingsForm };
        }
        await refreshPortal();
        notify(true, 'সেটিংস সংরক্ষিত হয়েছে।');
      } else {
        notify(false, d.error || 'সেটিংস সংরক্ষণ করা যায়নি।');
      }
    } catch {
      notify(false, 'সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const navItems: Array<{
    id: AdminTab | 'add_news';
    label: string;
    icon: React.ReactNode;
    sysOnly?: boolean;
  }> = [
    { id: 'analytics', label: 'ড্যাশবোর্ড', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'add_news', label: 'নতুন সংবাদ', icon: <PenSquare className="w-4 h-4" /> },
    { id: 'news', label: 'সংবাদ ব্যবস্থাপনা', icon: <Newspaper className="w-4 h-4" /> },
    { id: 'categories', label: 'বিভাগসমূহ', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'breaking', label: 'ব্রেকিং নিউজ', icon: <Radio className="w-4 h-4" /> },
    { id: 'reporters', label: 'প্রতিবেদক ব্যবস্থাপনা', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'ads', label: 'বিজ্ঞাপন ব্যবস্থাপনা', icon: <Megaphone className="w-4 h-4" />, sysOnly: true },
    { id: 'advertisers', label: 'বিজ্ঞাপনদাতা', icon: <Briefcase className="w-4 h-4" />, sysOnly: true },
    { id: 'ad_analytics', label: 'বিজ্ঞাপন অ্যানালিটিক্স', icon: <Activity className="w-4 h-4" />, sysOnly: true },
    { id: 'media', label: 'মিডিয়া লাইব্রেরি', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'comments', label: 'মন্তব্য', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'inbox', label: 'বার্তা ও গ্রাহক', icon: <Inbox className="w-4 h-4" />, sysOnly: true },
    { id: 'settings_site', label: 'ওয়েবসাইট সেটিংস', icon: <Settings className="w-4 h-4" />, sysOnly: true },
    { id: 'settings_seo', label: 'এসইও ও AdSense', icon: <Globe className="w-4 h-4" />, sysOnly: true },
    { id: 'settings_social', label: 'সোশ্যাল মিডিয়া', icon: <Share2 className="w-4 h-4" />, sysOnly: true },
    { id: 'users', label: 'ইউজার ম্যানেজমেন্ট', icon: <Users className="w-4 h-4" />, sysOnly: true },
  ];

  const handleNavClick = (id: AdminTab | 'add_news') => {
    setSidebarOpen(false);
    if (id === 'add_news') {
      setEditingNews(null);
      return;
    }
    setTab(id);
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row">
      {/* Sidebar (Desktop fixed rail, Mobile collapsible drawer) */}
      <aside className="w-full lg:w-64 bg-neutral-950 text-neutral-300 shrink-0 flex flex-col">
        <div className="px-4 py-3.5 lg:p-5 border-b border-neutral-800 flex items-center justify-between gap-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
          >
            <BrandLogo inverted />
          </a>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="অ্যাডমিন মেনু"
            className="lg:hidden p-2 text-white hover:bg-neutral-800 min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <nav
          className={`p-3 flex-1 space-y-1 ${
            sidebarOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {navItems
            .filter((n) => !n.sysOnly || isSystemAdmin)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium transition-colors text-left ${
                  tab === item.id
                    ? 'bg-red-700 text-white'
                    : 'text-neutral-300 hover:bg-neutral-900 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}

          <div className="lg:hidden pt-3 mt-3 border-t border-neutral-800 flex items-center justify-between text-xs px-2">
            <div>
              <p className="font-semibold text-white">{user?.full_name}</p>
              <p className="text-neutral-400 uppercase font-mono">{user?.role}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300 py-1.5 px-2.5 border border-neutral-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              লগআউট
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-neutral-800 text-xs space-y-2 hidden lg:block">
          <p className="font-semibold text-white truncate">{user?.full_name}</p>
          <p className="text-neutral-400 uppercase font-mono">{user?.role}</p>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300 pt-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-neutral-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-neutral-950">
            {navItems.find((n) => n.id === tab)?.label}
          </h1>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setEditingNews(null)}
              className="inline-flex items-center gap-1.5 bg-red-700 hover:bg-red-800 text-white px-3 sm:px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <PenSquare className="w-4 h-4 shrink-0" />
              নতুন সংবাদ লিখুন
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-3 py-2 border border-neutral-300 text-xs font-semibold hover:bg-neutral-100 whitespace-nowrap"
            >
              ওয়েবসাইট দেখুন
            </button>
          </div>
        </header>

        {bannerMsg && (
          <div
            className={`px-4 sm:px-6 py-2.5 text-xs font-semibold border-b ${
              bannerMsg.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-6 flex-1 min-w-0">
          {/* 1. ANALYTICS OVERVIEW */}
          {tab === 'analytics' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                {[
                  ['প্রকাশিত সংবাদ', stats.publishedCount, 'text-emerald-700'],
                  ['মোট খসড়া', stats.draftCount, 'text-neutral-800'],
                  ['অনুমোদনের অপেক্ষায়', stats.pendingCount, 'text-amber-700'],
                  ['মোট পেজ ভিউ', stats.totalViews, 'text-red-700'],
                  ['মোট প্রতিবেদক', stats.reportersCount, 'text-neutral-800'],
                  ['মোট বিভাগ', stats.categoriesCount, 'text-neutral-800'],
                  ['সক্রিয় বিজ্ঞাপন', stats.activeAdsCount, 'text-red-700'],
                  ['বিজ্ঞাপন ইম্প্রেশন', stats.totalAdImpressions, 'text-neutral-900'],
                  ['বিজ্ঞাপন ক্লিক', stats.totalAdClicks, 'text-emerald-700'],
                  ['অপেক্ষমাণ মন্তব্য', stats.pendingCommentsCount, 'text-neutral-800'],
                  ['অপঠিত বার্তা', stats.unreadMessagesCount, 'text-red-700'],
                  ['নিউজলেটার গ্রাহক', stats.subscribersCount, 'text-neutral-800'],
                ].map(([label, val, color]) => (
                  <div key={String(label)} className="bg-white border border-neutral-200 p-4">
                    <p className="text-xs text-neutral-500">{label}</p>
                    <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${color}`}>
                      {toBengaliDigits(Number(val || 0))}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-neutral-200 p-5">
                  <h2 className="text-sm font-bold text-neutral-950 border-b border-neutral-200 pb-2 mb-3">
                    সাম্প্রতিক কার্যক্রম
                  </h2>
                  {recentNews.length === 0 ? (
                    <p className="text-xs text-neutral-500">এখনো কোনো সংবাদ তৈরি হয়নি।</p>
                  ) : (
                    <div className="divide-y divide-neutral-200 text-xs">
                      {recentNews.map((n) => (
                        <div key={n.id} className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-semibold text-neutral-900 truncate">{n.title}</span>
                          <span className="text-neutral-500 shrink-0">{n.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-neutral-200 p-5">
                  <h2 className="text-sm font-bold text-neutral-950 border-b border-neutral-200 pb-2 mb-3">
                    সর্বাধিক পঠিত সংবাদ
                  </h2>
                  {topViewed.length === 0 ? (
                    <p className="text-xs text-neutral-500">এখনো কোনো প্রকাশিত সংবাদ নেই।</p>
                  ) : (
                    <div className="divide-y divide-neutral-200 text-xs">
                      {topViewed.map((n) => (
                        <div key={n.id} className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-semibold text-neutral-900 truncate">{n.title}</span>
                          <span className="font-mono tabular-nums text-red-700 font-bold shrink-0">
                            {toBengaliDigits(n.view_count)} বার
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* 2. NEWS MANAGEMENT */}
          {tab === 'news' && (
            <div className="bg-white border border-neutral-200">
              <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={newsFilterQuery}
                  onChange={(e) => setNewsFilterQuery(e.target.value)}
                  placeholder="শিরোনাম বা এলাকা দিয়ে খুঁজুন..."
                  className="border border-neutral-300 px-3 py-2 text-xs flex-1 min-w-[200px] focus:outline-none focus:border-red-700"
                />
                <select
                  value={newsFilterStatus}
                  onChange={(e) => setNewsFilterStatus(e.target.value)}
                  className="border border-neutral-300 px-3 py-2 text-xs bg-white"
                >
                  <option value="">সকল অবস্থা</option>
                  <option value="published">প্রকাশিত</option>
                  <option value="pending">অনুমোদনের অপেক্ষায়</option>
                  <option value="scheduled">নির্ধারিত</option>
                  <option value="draft">খসড়া</option>
                  <option value="rejected">বাতিল</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                    <tr>
                      <th className="py-3 px-4">শিরোনাম</th>
                      <th className="py-3 px-4">বিভাগ · প্রতিবেদক</th>
                      <th className="py-3 px-4">অবস্থা</th>
                      <th className="py-3 px-4 text-right">পাঠক</th>
                      <th className="py-3 px-4 text-right">নিয়ন্ত্রণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {allNews.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-neutral-500">
                          কোনো সংবাদ পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      allNews.map((item) => (
                        <tr key={item.id} className="hover:bg-neutral-50">
                          <td className="py-3 px-4 font-semibold text-neutral-900 max-w-md">
                            {item.title}
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-600">
                            {item.category_name} · {item.reporter_name || 'নিজস্ব প্রতিবেদক'}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold">
                            {item.status === 'published' && <span className="text-emerald-700">প্রকাশিত</span>}
                            {item.status === 'pending' && <span className="text-amber-700">অনুমোদনের অপেক্ষায়</span>}
                            {item.status === 'draft' && <span className="text-neutral-600">খসড়া</span>}
                            {item.status === 'scheduled' && <span className="text-blue-700">নির্ধারিত</span>}
                            {item.status === 'rejected' && <span className="text-red-700">বাতিল</span>}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {toBengaliDigits(item.view_count)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {item.status !== 'published' ? (
                                <button
                                  type="button"
                                  onClick={() => quickUpdateNewsStatus(item, 'published')}
                                  className="px-2 py-1 bg-emerald-700 text-white text-[11px] font-semibold"
                                >
                                  প্রকাশ করুন
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => quickUpdateNewsStatus(item, 'draft')}
                                  className="px-2 py-1 border border-neutral-300 text-[11px] font-semibold"
                                >
                                  অপ্রকাশিত
                                </button>
                              )}
                              {item.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => quickUpdateNewsStatus(item, 'rejected')}
                                  className="px-2 py-1 bg-amber-600 text-white text-[11px] font-semibold"
                                >
                                  ফেরত
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingNews(item)}
                                className="p-1.5 text-neutral-700 hover:text-black"
                                title="সম্পাদনা"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {item.status === 'published' && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/news/${encodeURIComponent(item.slug)}`)}
                                  className="p-1.5 text-neutral-700 hover:text-red-700"
                                  title="দেখুন"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteNews(item.id)}
                                className="p-1.5 text-neutral-500 hover:text-red-700"
                                title="মুছুন"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. BREAKING NEWS */}
          {tab === 'breaking' && (
            <div className="space-y-6">
              <form onSubmit={handleAddBreaking} className="bg-white border border-neutral-200 p-5 flex flex-wrap gap-3">
                <input
                  type="text"
                  required
                  value={newBreakingText}
                  onChange={(e) => setNewBreakingText(e.target.value)}
                  placeholder="ব্রেকিং নিউজের শিরোনাম লিখুন..."
                  className="flex-1 min-w-[220px] border border-neutral-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newBreakingSlug}
                  onChange={(e) => setNewBreakingSlug(e.target.value)}
                  placeholder="সংযুক্ত সংবাদের স্লাগ (ঐচ্ছিক)"
                  className="w-full sm:w-60 border border-neutral-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 text-sm font-semibold"
                >
                  যুক্ত করুন
                </button>
              </form>

              <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
                {breakingList.length === 0 ? (
                  <p className="p-6 text-xs text-neutral-500">কোনো ব্রেকিং নিউজ নেই।</p>
                ) : (
                  breakingList.map((b) => (
                    <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900">{b.headline}</p>
                        {b.news_slug && <p className="text-xs text-neutral-500">/{b.news_slug}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleBreaking(b)}
                          className={`px-3 py-1 text-xs font-semibold ${
                            b.is_active ? 'bg-emerald-700 text-white' : 'bg-neutral-200 text-neutral-700'
                          }`}
                        >
                          {b.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBreaking(b.id)}
                          className="p-1.5 text-neutral-500 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 4. CATEGORIES */}
          {tab === 'categories' && (
            <div className="space-y-6">
              <form onSubmit={handleAddCategory} className="bg-white border border-neutral-200 p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold mb-1">মূল বিভাগ (ঐচ্ছিক)</label>
                  <select
                    value={newCatParentId}
                    onChange={(e) => setNewCatParentId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">নতুন মূল বিভাগ</option>
                    {getParentCategories(categories).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name_bn}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">বাংলা নাম *</label>
                  <input
                    type="text"
                    required
                    value={newCatBn}
                    onChange={(e) => setNewCatBn(e.target.value)}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">ইংরেজি নাম *</label>
                  <input
                    type="text"
                    required
                    value={newCatEn}
                    onChange={(e) => setNewCatEn(e.target.value)}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">স্লাগ (a-z) *</label>
                  <input
                    type="text"
                    required
                    value={newCatSlug}
                    onChange={(e) => setNewCatSlug(e.target.value)}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold pb-2">
                  <input
                    type="checkbox"
                    checked={newCatRegion}
                    onChange={(e) => setNewCatRegion(e.target.checked)}
                    className="accent-red-700"
                  />
                  আঞ্চলিক বিভাগ
                </label>
                <button
                  type="submit"
                  className="bg-red-700 text-white px-4 py-2 text-sm font-semibold hover:bg-red-800"
                >
                  বিভাগ যোগ করুন
                </button>
              </form>

              <div className="space-y-4">
                {getParentCategories(categories).map((parent) => {
                    const children = categories.filter((c) => c.parent_id === parent.id);
                    return (
                      <div key={parent.id} className="bg-white border border-neutral-200">
                        <div className="p-4 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                          <div>
                            <span className="font-bold text-sm text-neutral-950">{parent.name_bn}</span>
                            <span className="text-xs text-neutral-500 ml-2">
                              ({parent.name_en} · /{parent.slug})
                            </span>
                          </div>
                          {isSystemAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(parent.id)}
                              className="text-neutral-500 hover:text-red-700 p-1"
                              title="মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {children.length > 0 && (
                          <div className="divide-y divide-neutral-200">
                            {children.map((child) => (
                              <div key={child.id} className="py-3 px-4 pl-8 flex items-center justify-between">
                                <div>
                                  <span className="font-medium text-sm text-neutral-800">{child.name_bn}</span>
                                  <span className="text-xs text-neutral-500 ml-2">
                                    ({child.name_en} · /{child.slug})
                                  </span>
                                </div>
                                {isSystemAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCategory(child.id)}
                                    className="text-neutral-500 hover:text-red-700 p-1"
                                    title="মুছুন"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* 5. REPORTER MANAGEMENT */}
          {tab === 'reporters' && (() => {
            const statusMeta: Record<ReporterStatus, { label: string; className: string }> = {
              active: { label: 'সক্রিয়', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
              pending: { label: 'অপেক্ষমাণ', className: 'bg-amber-50 text-amber-800 border-amber-200' },
              suspended: { label: 'সাসপেন্ড', className: 'bg-red-50 text-red-700 border-red-200' },
              reported: { label: 'রিপোর্টকৃত', className: 'bg-orange-50 text-orange-800 border-orange-200' },
              rejected: { label: 'রিজেক্ট', className: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
            };
            const filteredReporters = reportersList.filter((r) =>
              reporterStatusFilter === 'all' ? true : getEffectiveReporterStatus(r) === reporterStatusFilter,
            );
            const countByStatus = (st: ReporterStatus) =>
              reportersList.filter((r) => getEffectiveReporterStatus(r) === st).length;

            return (
              <div className="space-y-5">
                {editingReporter && isSystemAdmin && (
                  <form onSubmit={handleSaveReporter} className="bg-white border border-neutral-200 p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                      <h2 className="text-sm font-bold text-neutral-950">প্রতিবেদকের প্রোফাইল ও স্ট্যাটাস সম্পাদনা</h2>
                      <button
                        type="button"
                        onClick={() => setEditingReporter(null)}
                        className="text-xs text-neutral-500 hover:text-neutral-950"
                      >
                        বাতিল
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        value={editingReporter.name}
                        onChange={(e) => setEditingReporter({ ...editingReporter, name: e.target.value })}
                        placeholder="নাম *"
                        className="border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={editingReporter.designation}
                        onChange={(e) =>
                          setEditingReporter({ ...editingReporter, designation: e.target.value })
                        }
                        placeholder="পদবি"
                        className="border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={editingReporter.beat_location}
                        onChange={(e) =>
                          setEditingReporter({ ...editingReporter, beat_location: e.target.value })
                        }
                        placeholder="কর্মস্থল / এলাকা"
                        className="border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={editingReporter.phone || ''}
                        onChange={(e) => setEditingReporter({ ...editingReporter, phone: e.target.value })}
                        placeholder="ফোন"
                        className="border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={getEffectiveReporterStatus(editingReporter)}
                        onChange={(e) => {
                          const nextStatus = e.target.value as ReporterStatus;
                          setEditingReporter({
                            ...editingReporter,
                            status: nextStatus,
                            is_active: nextStatus === 'active' ? 1 : 0,
                          });
                        }}
                        className="border border-neutral-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="active">সক্রিয়</option>
                        <option value="pending">অপেক্ষমাণ</option>
                        <option value="suspended">সাসপেন্ড</option>
                        <option value="reported">রিপোর্টকৃত</option>
                        <option value="rejected">রিজেক্ট</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <textarea
                        rows={2}
                        value={editingReporter.bio || ''}
                        onChange={(e) => setEditingReporter({ ...editingReporter, bio: e.target.value })}
                        placeholder="সংক্ষিপ্ত পরিচিতি"
                        className="w-full border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={editingReporter.status_reason || ''}
                        onChange={(e) =>
                          setEditingReporter({ ...editingReporter, status_reason: e.target.value })
                        }
                        placeholder="স্ট্যাটাস পরিবর্তনের কারণ (সাসপেন্ড/রিপোর্ট/রিজেক্ট নোট - ঐচ্ছিক)"
                        className="w-full border border-neutral-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-center justify-end">
                      <button
                        type="submit"
                        className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 text-xs font-semibold"
                      >
                        হালনাগাদ সংরক্ষণ করুন
                      </button>
                    </div>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-2 bg-white border border-neutral-200 p-3">
                  {(
                    [
                      ['all', `সকল (${toBengaliDigits(reportersList.length)})`],
                      ['active', `সক্রিয় (${toBengaliDigits(countByStatus('active'))})`],
                      ['pending', `অপেক্ষমাণ (${toBengaliDigits(countByStatus('pending'))})`],
                      ['suspended', `সাসপেন্ড (${toBengaliDigits(countByStatus('suspended'))})`],
                      ['reported', `রিপোর্টকৃত (${toBengaliDigits(countByStatus('reported'))})`],
                      ['rejected', `রিজেক্ট (${toBengaliDigits(countByStatus('rejected'))})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setReporterStatusFilter(key)}
                      className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
                        reporterStatusFilter === key
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="bg-white border border-neutral-200 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                      <tr>
                        <th className="py-3 px-4">প্রতিবেদক</th>
                        <th className="py-3 px-4">পদবি ও এলাকা</th>
                        <th className="py-3 px-4">যোগাযোগ</th>
                        <th className="py-3 px-4 text-right">প্রতিবেদন</th>
                        <th className="py-3 px-4">স্ট্যাটাস</th>
                        {isSystemAdmin && <th className="py-3 px-4 text-right">অ্যাকশন</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {filteredReporters.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-neutral-500">
                            এই ফিল্টারে কোনো প্রতিবেদক পাওয়া যায়নি।
                          </td>
                        </tr>
                      ) : (
                        filteredReporters.map((r) => {
                          const st = getEffectiveReporterStatus(r);
                          const badge = statusMeta[st];
                          const busy = reporterActionId === r.id;
                          return (
                            <tr key={r.id} className="hover:bg-neutral-50">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-neutral-900">{r.name}</div>
                                {r.status_reason && (
                                  <div className="text-[11px] text-neutral-500 mt-0.5 max-w-xs truncate" title={r.status_reason}>
                                    নোট: {r.status_reason}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs text-neutral-600">
                                {r.designation} · {r.beat_location}
                              </td>
                              <td className="py-3 px-4 text-xs text-neutral-600">
                                {r.user_email || r.email || '-'} {r.phone ? `· ${r.phone}` : ''}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                                {toBengaliDigits(r.articles_count || 0)}
                              </td>
                              <td className="py-3 px-4 text-xs">
                                <span className={`inline-block px-2 py-0.5 font-semibold border ${badge.className}`}>
                                  {badge.label}
                                </span>
                              </td>
                              {isSystemAdmin && (
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    {st !== 'active' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleSetReporterStatus(r, 'active')}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50"
                                        title="সক্রিয় করুন"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        সক্রিয়
                                      </button>
                                    )}
                                    {st !== 'suspended' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleSetReporterStatus(r, 'suspended')}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50"
                                        title="সাসপেন্ড করুন"
                                      >
                                        <Ban className="w-3.5 h-3.5" />
                                        সাসপেন্ড
                                      </button>
                                    )}
                                    {st !== 'reported' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleSetReporterStatus(r, 'reported')}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100 disabled:opacity-50"
                                        title="রিপোর্ট করুন"
                                      >
                                        <Flag className="w-3.5 h-3.5" />
                                        রিপোর্ট
                                      </button>
                                    )}
                                    {st !== 'rejected' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleSetReporterStatus(r, 'rejected')}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300 hover:bg-neutral-200 disabled:opacity-50"
                                        title="রিজেক্ট করুন"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        রিজেক্ট
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setEditingReporter(r)}
                                      className="p-1.5 text-neutral-700 hover:text-red-700 border border-transparent hover:border-neutral-200"
                                      title="সম্পাদনা"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setConfirmDeleteReporter(r)}
                                      className="p-1.5 text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 disabled:opacity-50"
                                      title="ডিলিট"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* 6. ADVERTISEMENT MANAGEMENT (9 Positions + Direct + HTML + AdSense + Pause/Resume/Expiry) */}
          {tab === 'ads' && isSystemAdmin && (
            <div className="space-y-6">
              <form onSubmit={handleSaveAd} className="bg-white border border-neutral-200 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                  <h2 className="text-sm font-bold text-neutral-950">
                    {editingAdId ? 'বিজ্ঞাপন ক্যাম্পেইন সম্পাদনা' : 'নতুন বিজ্ঞাপন ক্যাম্পেইন যোগ করুন'}
                  </h2>
                  {editingAdId && (
                    <button
                      type="button"
                      onClick={resetAdForm}
                      className="text-xs text-neutral-600 hover:text-neutral-950"
                    >
                      নতুন ফর্মে ফিরে যান
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      বিজ্ঞাপনের নাম *
                    </label>
                    <input
                      type="text"
                      required
                      value={adTitle}
                      onChange={(e) => setAdTitle(e.target.value)}
                      placeholder="যেমন: যমুনা জুয়েলার্স ঈদ অফার"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      বিজ্ঞাপনদাতা নির্বাচন (ঐচ্ছিক)
                    </label>
                    <select
                      value={adAdvertiserId}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : '';
                        setAdAdvertiserId(val);
                        const found = advertisersList.find((a) => a.id === val);
                        if (found) setAdAdvertiserName(found.company || found.name);
                      }}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="">সরাসরি নাম লিখুন</option>
                      {advertisersList.map((adv) => (
                        <option key={adv.id} value={adv.id}>
                          {adv.company ? `${adv.company} (${adv.name})` : adv.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      বিজ্ঞাপনদাতার নাম
                    </label>
                    <input
                      type="text"
                      value={adAdvertiserName}
                      onChange={(e) => setAdAdvertiserName(e.target.value)}
                      placeholder="ব্যবসা বা প্রতিষ্ঠানের নাম"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      বিজ্ঞাপনের অবস্থান *
                    </label>
                    <select
                      value={adPos}
                      onChange={(e) => setAdPos(e.target.value as AdPosition)}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white"
                    >
                      {AD_POSITIONS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      বিজ্ঞাপনের ধরন
                    </label>
                    <select
                      value={adType}
                      onChange={(e) => setAdType(e.target.value as 'image' | 'html' | 'adsense')}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="image">ডিরেক্ট ইমেজ ব্যানার</option>
                      <option value="html">HTML ক্রিয়েটিভ ব্যানার</option>
                      <option value="adsense">Google AdSense স্লট</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      ক্যাম্পেইন মূল্য (টাকা)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={adPrice}
                      onChange={(e) => setAdPrice(e.target.value)}
                      placeholder="5000"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                {adType === 'image' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="text"
                        value={adImageUrl}
                        onChange={(e) => setAdImageUrl(e.target.value)}
                        placeholder="ব্যানার ছবির URL বা ডানদিক থেকে আপলোড করুন"
                        className="flex-1 min-w-[180px] border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => adFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 bg-neutral-900 text-white px-4 py-2 text-xs font-semibold shrink-0"
                      >
                        <Upload className="w-4 h-4" />
                        ব্যানার আপলোড
                      </button>
                      <input
                        ref={adFileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await uploadImage(f, 'ad');
                          setAdImageUrl(url);
                        }}
                      />
                    </div>
                    <input
                      type="url"
                      value={adTargetUrl}
                      onChange={(e) => setAdTargetUrl(e.target.value)}
                      placeholder="টার্গেট ডেস্টিনেশন URL (https://...)"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {adType === 'html' && (
                  <div className="space-y-3">
                    <input
                      type="url"
                      value={adTargetUrl}
                      onChange={(e) => setAdTargetUrl(e.target.value)}
                      placeholder="টার্গেট ডেস্টিনেশন URL (https://...)"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={adHtmlCode}
                      onChange={(e) => setAdHtmlCode(e.target.value)}
                      placeholder="নিরাপদ HTML বিজ্ঞাপন কোড লিখুন (স্ক্রিপ্ট স্বয়ংক্রিয়ভাবে ফিল্টার হবে)"
                      className="w-full border border-neutral-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                )}

                {adType === 'adsense' && (
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Google AdSense Ad Unit Slot ID (এসইও ও AdSense ট্যাবে Publisher ID দিন)
                    </label>
                    <input
                      type="text"
                      value={adSlotId}
                      onChange={(e) => setAdSlotId(e.target.value)}
                      placeholder="যেমন: 1234567890"
                      className="w-full border border-neutral-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">শুরুর তারিখ</label>
                    <input
                      type="date"
                      value={adStart}
                      onChange={(e) => setAdStart(e.target.value)}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">মেয়াদ শেষের তারিখ (স্বয়ংক্রিয় বন্ধ হবে)</label>
                    <input
                      type="date"
                      value={adEnd}
                      onChange={(e) => setAdEnd(e.target.value)}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold"
                >
                  <Plus className="w-4 h-4 inline mr-1" />
                  {editingAdId ? 'ক্যাম্পেইন আপডেট করুন' : 'বিজ্ঞাপন প্রকাশ করুন'}
                </button>
              </form>

              <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
                {adsList.length === 0 ? (
                  <p className="p-6 text-xs text-neutral-500">কোনো বিজ্ঞাপন যুক্ত করা হয়নি।</p>
                ) : (
                  adsList.map((ad) => {
                    const ctr =
                      ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(2) : '0.00';
                    const st = ad.status || (ad.is_active ? 'active' : 'paused');
                    return (
                      <div key={ad.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm text-neutral-950">{ad.title}</p>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold ${
                                st === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : st === 'paused'
                                    ? 'bg-amber-100 text-amber-800'
                                    : st === 'expired'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-neutral-200 text-neutral-700'
                              }`}
                            >
                              {st === 'active'
                                ? 'চলমান'
                                : st === 'paused'
                                  ? 'বিরতি (Paused)'
                                  : st === 'expired'
                                    ? 'মেয়াদোত্তীর্ণ'
                                    : 'নিষ্ক্রিয়'}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-600">
                            অবস্থান: <span className="font-mono">{ad.position}</span>
                            {(ad.resolved_advertiser_name || ad.advertiser_name) &&
                              ` · বিজ্ঞাপনদাতা: ${ad.resolved_advertiser_name || ad.advertiser_name}`}
                            {ad.campaign_price ? ` · মূল্য: ৳${toBengaliDigits(ad.campaign_price)}` : ''}
                          </p>
                          <p className="text-xs text-neutral-500 font-mono tabular-nums">
                            ইম্প্রেশন: {toBengaliDigits(ad.impressions)} · ক্লিক:{' '}
                            {toBengaliDigits(ad.clicks)} · CTR: {ctr}%
                            {ad.start_date || ad.end_date
                              ? ` · মেয়াদ: ${ad.start_date || 'শুরু'} – ${ad.end_date || 'চলমান'}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {st === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleAdStatusAction(ad, 'paused')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                            >
                              <Pause className="w-3.5 h-3.5" />
                              বিরতি
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAdStatusAction(ad, 'active')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              <Play className="w-3.5 h-3.5" />
                              চালু করুন
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleAdStatusAction(ad, 'disabled')}
                            className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-300 text-neutral-700 hover:bg-neutral-100"
                          >
                            বন্ধ
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingAdId(ad.id);
                              setAdTitle(ad.title);
                              setAdAdvertiserId(ad.advertiser_id || '');
                              setAdAdvertiserName(ad.advertiser_name || ad.resolved_advertiser_name || '');
                              setAdPos(ad.position);
                              setAdType(ad.ad_type);
                              setAdImageUrl(ad.image_url || '');
                              setAdTargetUrl(ad.target_url || '');
                              setAdHtmlCode(ad.html_code || '');
                              setAdSlotId(ad.adsense_slot_id || '');
                              setAdStart(ad.start_date || '');
                              setAdEnd(ad.end_date || '');
                              setAdPrice(ad.campaign_price ? String(ad.campaign_price) : '');
                            }}
                            className="p-1.5 text-neutral-700 hover:text-black"
                            title="সম্পাদনা"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/admin/ads/${ad.id}`, { method: 'DELETE' });
                              await loadTabData();
                              await refreshPortal();
                              notify(true, 'বিজ্ঞাপন মুছে ফেলা হয়েছে।');
                            }}
                            className="p-1.5 text-neutral-500 hover:text-red-700"
                            title="মুছুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 7. ADVERTISER MANAGEMENT */}
          {tab === 'advertisers' && isSystemAdmin && (
            <div className="space-y-6">
              <form onSubmit={handleSaveAdvertiser} className="bg-white border border-neutral-200 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                  <h2 className="text-sm font-bold text-neutral-950">
                    {editingAdvertiserId ? 'বিজ্ঞাপনদাতা সম্পাদনা' : 'নতুন বিজ্ঞাপনদাতা যুক্ত করুন'}
                  </h2>
                  {editingAdvertiserId && (
                    <button
                      type="button"
                      onClick={resetAdvertiserForm}
                      className="text-xs text-neutral-600"
                    >
                      বাতিল
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <input
                    type="text"
                    required
                    value={advName}
                    onChange={(e) => setAdvName(e.target.value)}
                    placeholder="যোগাযোগকারীর নাম *"
                    className="border border-neutral-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={advCompany}
                    onChange={(e) => setAdvCompany(e.target.value)}
                    placeholder="প্রতিষ্ঠানের নাম"
                    className="border border-neutral-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    value={advEmail}
                    onChange={(e) => setAdvEmail(e.target.value)}
                    placeholder="ইমেইল"
                    className="border border-neutral-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={advPhone}
                    onChange={(e) => setAdvPhone(e.target.value)}
                    placeholder="ফোন নম্বর"
                    className="border border-neutral-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={advAddress}
                    onChange={(e) => setAdvAddress(e.target.value)}
                    placeholder="ঠিকানা"
                    className="border border-neutral-300 px-3 py-2 text-sm sm:col-span-2"
                  />
                </div>
                <textarea
                  rows={2}
                  value={advNotes}
                  onChange={(e) => setAdvNotes(e.target.value)}
                  placeholder="নোট / চুক্তির বিবরণ"
                  className="w-full border border-neutral-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 text-sm font-semibold"
                >
                  {editingAdvertiserId ? 'আপডেট করুন' : 'বিজ্ঞাপনদাতা সংরক্ষণ করুন'}
                </button>
              </form>

              <div className="bg-white border border-neutral-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                    <tr>
                      <th className="py-3 px-4">প্রতিষ্ঠান / নাম</th>
                      <th className="py-3 px-4">যোগাযোগ</th>
                      <th className="py-3 px-4 text-right">ক্যাম্পেইন</th>
                      <th className="py-3 px-4 text-right">মোট বাজেট</th>
                      <th className="py-3 px-4 text-right">নিয়ন্ত্রণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {advertisersList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-neutral-500">
                          কোনো বিজ্ঞাপনদাতা যুক্ত করা হয়নি।
                        </td>
                      </tr>
                    ) : (
                      advertisersList.map((adv) => (
                        <tr key={adv.id} className="hover:bg-neutral-50">
                          <td className="py-3 px-4">
                            <p className="font-bold text-neutral-900">{adv.company || adv.name}</p>
                            {adv.company && <p className="text-xs text-neutral-500">{adv.name}</p>}
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-600">
                            {adv.phone || '-'} · {adv.email || '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {toBengaliDigits(adv.campaigns_count || 0)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            ৳{toBengaliDigits(adv.total_spend || 0)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAdvertiserId(adv.id);
                                setAdvName(adv.name);
                                setAdvCompany(adv.company || '');
                                setAdvEmail(adv.email || '');
                                setAdvPhone(adv.phone || '');
                                setAdvAddress(adv.address || '');
                                setAdvNotes(adv.notes || '');
                              }}
                              className="p-1.5 text-neutral-700 hover:text-black mr-1"
                              title="সম্পাদনা"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await authFetch(`/api/admin/advertisers/${adv.id}`, { method: 'DELETE' });
                                await loadTabData();
                                notify(true, 'বিজ্ঞাপনদাতা মুছে ফেলা হয়েছে।');
                              }}
                              className="p-1.5 text-neutral-500 hover:text-red-700"
                              title="মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. ADVERTISEMENT ANALYTICS */}
          {tab === 'ad_analytics' && isSystemAdmin && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-neutral-200 p-4">
                  <p className="text-xs text-neutral-500">সক্রিয় ক্যাম্পেইন</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
                    {toBengaliDigits(adAnalytics?.summary.activeCampaigns || 0)} /{' '}
                    {toBengaliDigits(adAnalytics?.summary.totalCampaigns || 0)}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 p-4">
                  <p className="text-xs text-neutral-500">মোট ইম্প্রেশন (সরাসরি বিজ্ঞাপন)</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {toBengaliDigits(adAnalytics?.summary.totalImpressions || 0)}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 p-4">
                  <p className="text-xs text-neutral-500">মোট ক্লিক (ডুপ্লিকেট ফিল্টারসহ)</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {toBengaliDigits(adAnalytics?.summary.totalClicks || 0)}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 p-4">
                  <p className="text-xs text-neutral-500">গড় CTR (Click-Through Rate)</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {adAnalytics?.summary.ctr ?? 0}%
                  </p>
                </div>
              </div>

              <div className="bg-neutral-50 border border-neutral-200 p-4 text-xs text-neutral-700">
                <strong>Google AdSense পারফরম্যান্স:</strong> সরাসরি স্থানীয় বিজ্ঞাপনের ইম্প্রেশন ও ক্লিক এখানে আলাদাভাবে হিসাব করা হয়। Google AdSense-এর প্রকৃত আয় ও ইম্প্রেশন কেবলমাত্র আপনার AdSense Publisher অ্যাকাউন্ট থেকে পরিচালিত হয় (Publisher ID:{' '}
                <span className="font-mono font-semibold">
                  {settings.adsense_client_id || 'কনফিগার করা হয়নি'}
                </span>
                )।
              </div>

              <div className="bg-white border border-neutral-200 overflow-x-auto">
                <h2 className="p-4 border-b border-neutral-200 font-bold text-sm">
                  ক্যাম্পেইন ভিত্তিক পারফরম্যান্স রিপোর্ট
                </h2>
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                    <tr>
                      <th className="py-3 px-4">ক্যাম্পেইন</th>
                      <th className="py-3 px-4">অবস্থান</th>
                      <th className="py-3 px-4 text-right">ইম্প্রেশন</th>
                      <th className="py-3 px-4 text-right">ক্লিক</th>
                      <th className="py-3 px-4 text-right">CTR %</th>
                      <th className="py-3 px-4">অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {(adAnalytics?.campaigns || []).map((c) => {
                      const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                      return (
                        <tr key={c.id} className="hover:bg-neutral-50">
                          <td className="py-3 px-4 font-semibold">
                            {c.title}
                            {c.resolved_advertiser_name && (
                              <span className="block text-xs font-normal text-neutral-500">
                                {c.resolved_advertiser_name}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono text-neutral-600">{c.position}</td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {toBengaliDigits(c.impressions)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {toBengaliDigits(c.clicks)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{ctr}%</td>
                          <td className="py-3 px-4 text-xs font-semibold">{c.status || 'active'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-neutral-200">
                  <h3 className="p-4 border-b border-neutral-200 font-bold text-sm">দৈনিক পরিসংখ্যান (৩০ দিন)</h3>
                  <div className="divide-y divide-neutral-200 text-xs">
                    {(adAnalytics?.dailyStats || []).length === 0 ? (
                      <p className="p-4 text-neutral-500">এখনো কোনো দৈনিক ইভেন্ট রেকর্ড হয়নি।</p>
                    ) : (
                      adAnalytics?.dailyStats.map((d) => (
                        <div key={d.date} className="px-4 py-2.5 flex justify-between font-mono tabular-nums">
                          <span>{d.date}</span>
                          <span>
                            ইম্প্রেশন: {toBengaliDigits(d.impressions)} · ক্লিক: {toBengaliDigits(d.clicks)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-neutral-200">
                  <h3 className="p-4 border-b border-neutral-200 font-bold text-sm">মাসিক পরিসংখ্যান</h3>
                  <div className="divide-y divide-neutral-200 text-xs">
                    {(adAnalytics?.monthlyStats || []).length === 0 ? (
                      <p className="p-4 text-neutral-500">এখনো কোনো মাসিক ইভেন্ট রেকর্ড হয়নি।</p>
                    ) : (
                      adAnalytics?.monthlyStats.map((m) => (
                        <div key={m.month} className="px-4 py-2.5 flex justify-between font-mono tabular-nums">
                          <span>{m.month}</span>
                          <span>
                            ইম্প্রেশন: {toBengaliDigits(m.impressions)} · ক্লিক: {toBengaliDigits(m.clicks)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 9. MEDIA LIBRARY */}
          {tab === 'media' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-white border border-neutral-200 p-4">
                <p className="text-sm font-semibold">মিডিয়া লাইব্রেরি ({toBengaliDigits(mediaList.length)})</p>
                <button
                  type="button"
                  onClick={() => mediaFileRef.current?.click()}
                  className="bg-red-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  ছবি আপলোড করুন
                </button>
                <input
                  ref={mediaFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    await uploadImage(f, 'photo');
                    await loadTabData();
                    notify(true, 'ছবি মিডিয়া গ্যালারিতে যোগ হয়েছে।');
                  }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4">
                {mediaList.map((m) => (
                  <div key={m.id} className="bg-white border border-neutral-200 overflow-hidden">
                    <img
                      src={m.file_url}
                      alt={m.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-32 object-cover bg-neutral-100"
                    />
                    <div className="p-2 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">{m.title}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/media/${m.id}`, { method: 'DELETE' });
                          await loadTabData();
                        }}
                        className="text-neutral-500 hover:text-red-700 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. COMMENTS MODERATION */}
          {tab === 'comments' && (
            <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
              {commentsList.length === 0 ? (
                <p className="p-6 text-xs text-neutral-500">কোনো মন্তব্য পাওয়া যায়নি।</p>
              ) : (
                commentsList.map((cm) => (
                  <div key={cm.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <div className="text-xs text-neutral-500 mb-1">
                        <strong className="text-neutral-900">{cm.author_name}</strong> ({cm.author_email}) ·{' '}
                        <span className="text-red-700">{cm.news_title}</span>
                      </div>
                      <p className="text-sm text-neutral-800">{cm.body}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/comments/${cm.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ status: 'approved' }),
                          });
                          await loadTabData();
                        }}
                        className={`p-1.5 border ${
                          cm.status === 'approved' ? 'bg-emerald-700 text-white border-emerald-700' : 'border-neutral-300'
                        }`}
                        title="অনুমোদন"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/comments/${cm.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ status: 'rejected' }),
                          });
                          await loadTabData();
                        }}
                        className={`p-1.5 border ${
                          cm.status === 'rejected' ? 'bg-amber-600 text-white border-amber-600' : 'border-neutral-300'
                        }`}
                        title="বাতিল"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/comments/${cm.id}`, { method: 'DELETE' });
                          await loadTabData();
                        }}
                        className="p-1.5 text-neutral-500 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 11. INBOX & SUBSCRIBERS */}
          {tab === 'inbox' && isSystemAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-neutral-200">
                <h2 className="p-4 border-b border-neutral-200 font-bold text-sm">যোগাযোগ ও প্রতিবেদক আবেদন</h2>
                <div className="divide-y divide-neutral-200">
                  {messagesList.length === 0 ? (
                    <p className="p-6 text-xs text-neutral-500">কোনো বার্তা আসেনি।</p>
                  ) : (
                    messagesList.map((m) => (
                      <div key={m.id} className="p-4 space-y-1.5">
                        <div className="flex flex-wrap justify-between gap-2 text-xs text-neutral-500">
                          <strong className="text-neutral-900">
                            {m.name} ({m.email}{m.phone ? ` · ${m.phone}` : ''})
                          </strong>
                          <span>{formatBanglaDateTime(m.created_at)}</span>
                        </div>
                        <p className="text-sm font-semibold text-neutral-950">{m.subject}</p>
                        <p className="text-xs text-neutral-700 leading-relaxed">{m.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-neutral-200">
                <h2 className="p-4 border-b border-neutral-200 font-bold text-sm">
                  নিউজলেটার গ্রাহক ({toBengaliDigits(subscribersList.length)})
                </h2>
                <div className="divide-y divide-neutral-200 text-xs">
                  {subscribersList.map((s) => (
                    <div key={s.id} className="px-4 py-2.5 flex justify-between">
                      <span>{s.email}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12. WEBSITE SETTINGS */}
          {tab === 'settings_site' && isSystemAdmin && (
            <form onSubmit={handleSaveSettings} className="bg-white border border-neutral-200 p-6 space-y-6 max-w-4xl">
              <div className="border border-neutral-200 bg-neutral-50 p-4 space-y-3">
                <h3 className="text-sm font-bold text-neutral-950">অফিশিয়াল DDF NEWS লোগো আপলোড</h3>
                <div className="flex flex-wrap items-center gap-4">
                  {settingsForm.logo_url ? (
                    <img
                      src={settingsForm.logo_url}
                      alt="DDF NEWS Official Logo"
                      referrerPolicy="no-referrer"
                      className="h-12 w-auto object-contain bg-white border border-neutral-200 p-1"
                    />
                  ) : (
                    <span className="text-xs text-neutral-500">এখনো কোনো লোগো ছবি আপলোড করা হয়নি</span>
                  )}
                  <button
                    type="button"
                    onClick={() => logoFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 bg-neutral-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    <Upload className="w-4 h-4" />
                    অফিশিয়াল লোগো আপলোড করুন
                  </button>
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const url = await uploadImage(f, 'logo');
                        setSettingsForm((prev) => ({ ...prev, logo_url: url }));
                        notify(true, 'লোগো আপলোড হয়েছে। পরিবর্তন স্থায়ী করতে নিচের "সেটিংস সংরক্ষণ করুন" বাটনে ক্লিক করুন।');
                      } catch (err) {
                        notify(false, err instanceof Error ? err.message : 'লোগো আপলোড করা যায়নি।');
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">পোর্টালের নাম</label>
                  <input
                    type="text"
                    value={settingsForm.site_name || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, site_name: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">স্লোগান / ট্যাগলাইন</label>
                  <input
                    type="text"
                    value={settingsForm.tagline || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">সম্পাদক</label>
                  <input
                    type="text"
                    value={settingsForm.editor_name || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, editor_name: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">প্রকাশক</label>
                  <input
                    type="text"
                    value={settingsForm.publisher_name || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, publisher_name: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">যোগাযোগ ইমেইল</label>
                  <input
                    type="email"
                    value={settingsForm.contact_email || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contact_email: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">ফোন নম্বর</label>
                  <input
                    type="text"
                    value={settingsForm.contact_phone || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contact_phone: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">কার্যালয়ের ঠিকানা</label>
                  <input
                    type="text"
                    value={settingsForm.office_address || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, office_address: e.target.value })}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-sm border-t border-neutral-200 pt-4">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.comments_enabled !== 'false'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, comments_enabled: e.target.checked ? 'true' : 'false' })
                    }
                    className="accent-red-700"
                  />
                  মন্তব্য সিস্টেম চালু রাখুন
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.comments_require_approval !== 'false'}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        comments_require_approval: e.target.checked ? 'true' : 'false',
                      })
                    }
                    className="accent-red-700"
                  />
                  প্রকাশের আগে সম্পাদকের অনুমোদন প্রয়োজন
                </label>
              </div>

              <button
                type="submit"
                className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold"
              >
                ওয়েবসাইট সেটিংস সংরক্ষণ করুন
              </button>
            </form>
          )}

          {/* 13. SEO & GOOGLE ADSENSE SETTINGS */}
          {tab === 'settings_seo' && isSystemAdmin && (
            <form onSubmit={handleSaveSettings} className="bg-white border border-neutral-200 p-6 space-y-6 max-w-4xl">
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-neutral-950 border-b border-neutral-200 pb-2">
                  এসইও ও গুগল ইনডেক্সিং সেটিংস
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Google Search Console Verification Code</label>
                    <input
                      type="text"
                      value={settingsForm.google_verification_code || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, google_verification_code: e.target.value })}
                      className="w-full border border-neutral-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ডিফল্ট SEO Title</label>
                    <input
                      type="text"
                      value={settingsForm.seo_default_title || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, seo_default_title: e.target.value })}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ডিফল্ট SEO Description</label>
                    <input
                      type="text"
                      value={settingsForm.seo_default_description || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, seo_default_description: e.target.value })}
                      className="w-full border border-neutral-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 border-t border-neutral-200 pt-5">
                <div>
                  <h2 className="text-sm font-bold text-neutral-950">Google AdSense কনফিগারেশন</h2>
                  <p className="text-xs text-neutral-600 mt-1">
                    বৈধ Publisher ID (ca-pub-...) ও Ad Unit ID দিলে তবেই সাইটে প্রকৃত Google AdSense কোড লোড হবে। ভুয়া বা ডেমো বিজ্ঞাপন দেখানো হবে না।
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold mb-1">AdSense Publisher ID</label>
                    <input
                      type="text"
                      value={settingsForm.adsense_client_id || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, adsense_client_id: e.target.value })}
                      placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                      className="w-full border border-neutral-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  {[
                    ['adsense_header_unit', 'Header Ad Unit ID'],
                    ['adsense_homepage_unit', 'Homepage Ad Unit ID'],
                    ['adsense_sidebar_unit', 'Sidebar Ad Unit ID'],
                    ['adsense_in_article_unit', 'In-Article Ad Unit ID'],
                    ['adsense_mobile_unit', 'Mobile Responsive Ad Unit ID'],
                    ['adsense_footer_unit', 'Footer Ad Unit ID'],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-xs font-semibold mb-1">{label}</label>
                      <input
                        type="text"
                        value={settingsForm[key] || ''}
                        onChange={(e) => setSettingsForm({ ...settingsForm, [key]: e.target.value })}
                        placeholder="1234567890"
                        className="w-full border border-neutral-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold"
              >
                এসইও ও AdSense সেটিংস সংরক্ষণ করুন
              </button>
            </form>
          )}

          {/* 14. SOCIAL MEDIA SETTINGS */}
          {tab === 'settings_social' && isSystemAdmin && (
            <form onSubmit={handleSaveSettings} className="bg-white border border-neutral-200 p-6 space-y-5 max-w-3xl">
              <h2 className="text-sm font-bold text-neutral-950 border-b border-neutral-200 pb-2">
                সোশ্যাল মিডিয়া লিংক ব্যবস্থাপনা
              </h2>
              <div className="space-y-3">
                {socialForm.map((s) => (
                  <div key={s.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 border-b border-neutral-100 pb-3">
                    <span className="text-xs font-bold w-28 shrink-0">{s.label}</span>
                    <input
                      type="url"
                      value={s.url}
                      onChange={(e) =>
                        setSocialForm((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, url: e.target.value } : x)),
                        )
                      }
                      placeholder="https://..."
                      className="flex-1 min-w-[200px] border border-neutral-300 px-3 py-2 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
                      <input
                        type="checkbox"
                        checked={Boolean(s.is_active)}
                        onChange={(e) =>
                          setSocialForm((prev) =>
                            prev.map((x) =>
                              x.id === s.id ? { ...x, is_active: e.target.checked ? 1 : 0 } : x,
                            ),
                          )
                        }
                        className="accent-red-700"
                      />
                      সক্রিয়
                    </label>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold"
              >
                সোশ্যাল মিডিয়া সেটিংস সংরক্ষণ করুন
              </button>
            </form>
          )}

          {/* 15. USER MANAGEMENT */}
          {tab === 'users' && isSystemAdmin && (
            <div className="space-y-6">
              <form onSubmit={handleCreateUser} className="bg-white border border-neutral-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="পূর্ণ নাম *"
                  className="border border-neutral-300 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="ইমেইল *"
                  className="border border-neutral-300 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *"
                  className="border border-neutral-300 px-3 py-2 text-sm"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="reporter">Reporter (প্রতিবেদক)</option>
                  <option value="editor">Editor (সম্পাদক)</option>
                  <option value="admin">Admin (অ্যাডমিন)</option>
                  {user?.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                </select>
                <input
                  type="text"
                  value={newUserDesignation}
                  onChange={(e) => setNewUserDesignation(e.target.value)}
                  placeholder="পদবি (যেমন: দেওয়ানগঞ্জ প্রতিনিধি)"
                  className="border border-neutral-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newUserLocation}
                  onChange={(e) => setNewUserLocation(e.target.value)}
                  placeholder="এলাকা (যেমন: জামালপুর)"
                  className="border border-neutral-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 bg-red-700 hover:bg-red-800 text-white py-2 text-sm font-semibold"
                >
                  নতুন প্রতিবেদক / স্টাফ অ্যাকাউন্ট তৈরি করুন
                </button>
              </form>

              {/* Search & Status Filter */}
              {(() => {
                const activeCount = usersList.filter((u) => u.status === 'active').length;
                const suspendedCount = usersList.filter((u) => u.status !== 'active').length;
                const term = userSearch.trim().toLowerCase();
                const filteredUsers = usersList.filter((u) => {
                  const matchesStatus =
                    userStatusFilter === 'all' ||
                    (userStatusFilter === 'active' ? u.status === 'active' : u.status !== 'active');
                  const matchesQuery =
                    !term ||
                    u.full_name.toLowerCase().includes(term) ||
                    u.email.toLowerCase().includes(term) ||
                    u.role.toLowerCase().includes(term);
                  return matchesStatus && matchesQuery;
                });

                return (
                  <div className="space-y-4">
                    <div className="bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                        <input
                          type="search"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="নাম, ইমেইল বা ভূমিকা দিয়ে খুঁজুন..."
                          className="w-full border border-neutral-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-red-700"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setUserStatusFilter('all')}
                          className={`px-3 py-1.5 border transition-colors ${
                            userStatusFilter === 'all'
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                          }`}
                        >
                          সকল ({toBengaliDigits(usersList.length)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserStatusFilter('active')}
                          className={`px-3 py-1.5 border transition-colors ${
                            userStatusFilter === 'active'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-neutral-700 border-neutral-300 hover:border-emerald-700'
                          }`}
                        >
                          সক্রিয় ({toBengaliDigits(activeCount)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserStatusFilter('suspended')}
                          className={`px-3 py-1.5 border transition-colors ${
                            userStatusFilter === 'suspended'
                              ? 'bg-red-700 text-white border-red-700'
                              : 'bg-white text-neutral-700 border-neutral-300 hover:border-red-700'
                          }`}
                        >
                          স্থগিত ({toBengaliDigits(suspendedCount)})
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-neutral-200 overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                          <tr>
                            <th className="py-3 px-4">নাম</th>
                            <th className="py-3 px-4">ইমেইল</th>
                            <th className="py-3 px-4">ভূমিকা (Role)</th>
                            <th className="py-3 px-4">অবস্থা</th>
                            <th className="py-3 px-4 text-right">অ্যাকশন</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {filteredUsers.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 px-4 text-center text-sm text-neutral-500">
                                কোনো ব্যবহারকারী পাওয়া যায়নি।
                              </td>
                            </tr>
                          ) : (
                            filteredUsers.map((u) => {
                              const isSelf =
                                String(u.id) === String(user?.id) ||
                                u.email.toLowerCase() === (user?.email || '').toLowerCase();
                              const protectedSuperAdmin =
                                u.role === 'super_admin' && user?.role !== 'super_admin';
                              const cannotManage = isSelf || protectedSuperAdmin;
                              const isBusy = userActionId === String(u.id);

                              return (
                                <tr key={String(u.id)} className={u.status !== 'active' ? 'bg-red-50/40' : ''}>
                                  <td className="py-3 px-4 font-semibold whitespace-nowrap">
                                    <span>{u.full_name}</span>
                                    {isSelf && (
                                      <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold bg-neutral-900 text-white">
                                        আপনি
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-xs text-neutral-600 whitespace-nowrap">{u.email}</td>
                                  <td className="py-3 px-4">
                                    <select
                                      value={u.role}
                                      disabled={cannotManage || isBusy}
                                      onChange={(e) =>
                                        handleUpdateUserRoleStatus(u.id, e.target.value as UserRole, u.status)
                                      }
                                      className="border border-neutral-300 px-2 py-1 text-xs bg-white disabled:opacity-50"
                                    >
                                      <option value="reporter">reporter</option>
                                      <option value="editor">editor</option>
                                      <option value="admin">admin</option>
                                      {(user?.role === 'super_admin' || u.role === 'super_admin') && (
                                        <option value="super_admin">super_admin</option>
                                      )}
                                    </select>
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold ${
                                        u.status === 'active'
                                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                          : 'bg-red-100 text-red-800 border border-red-200'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'সক্রিয়' : 'স্থগিত / নিষ্ক্রিয়'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      {u.status === 'active' ? (
                                        <button
                                          type="button"
                                          disabled={cannotManage || isBusy}
                                          onClick={() => handleSetUserStatus(u.id, 'suspended')}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-amber-600 text-amber-800 bg-amber-50 hover:bg-amber-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                          title="অ্যাকাউন্ট সাসপেন্ড / নিষ্ক্রিয় করুন"
                                        >
                                          <Ban className="w-3.5 h-3.5" />
                                          সাসপেন্ড
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={cannotManage || isBusy}
                                          onClick={() => handleSetUserStatus(u.id, 'active')}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-emerald-700 text-emerald-800 bg-emerald-50 hover:bg-emerald-700 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                          title="অ্যাকাউন্ট পুনরায় সক্রিয় করুন"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          সক্রিয় করুন
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={cannotManage || isBusy}
                                        onClick={() =>
                                          setConfirmDeleteUser({
                                            id: u.id,
                                            full_name: u.full_name,
                                            email: u.email,
                                            role: u.role,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-red-700 text-red-700 bg-white hover:bg-red-700 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                        title="ব্যবহারকারী স্থায়ীভাবে মুছে ফেলুন"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        ডিলিট
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => {
            if (userActionId !== String(confirmDeleteUser.id)) {
              setConfirmDeleteUser(null);
            }
          }}
        >
          <div
            className="bg-white border border-neutral-300 max-w-md w-full p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 pb-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-neutral-950">ব্যবহারকারী মুছে ফেলুন</h3>
                <p className="text-xs text-neutral-500 mt-0.5">এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                disabled={userActionId === String(confirmDeleteUser.id)}
                className="p-1 text-neutral-500 hover:text-neutral-900"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-800 leading-relaxed mb-5">
              আপনি কি নিশ্চিতভাবে <strong>{confirmDeleteUser.full_name}</strong> ({confirmDeleteUser.email}) অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলতে চান? এই ব্যবহারকারীর প্রকাশিত সংবাদগুলো অক্ষত থাকবে।
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                disabled={userActionId === String(confirmDeleteUser.id)}
                className="px-4 py-2 text-sm font-semibold border border-neutral-300 text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                disabled={userActionId === String(confirmDeleteUser.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-red-700 hover:bg-red-800 text-white disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {userActionId === String(confirmDeleteUser.id) ? 'মুছে ফেলা হচ্ছে...' : 'স্থায়ীভাবে মুছে ফেলুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteReporter && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => {
            if (reporterActionId !== confirmDeleteReporter.id) {
              setConfirmDeleteReporter(null);
            }
          }}
        >
          <div
            className="bg-white border border-neutral-300 max-w-md w-full p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 pb-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-neutral-950">প্রতিবেদক মুছে ফেলুন</h3>
                <p className="text-xs text-neutral-500 mt-0.5">এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteReporter(null)}
                disabled={reporterActionId === confirmDeleteReporter.id}
                className="p-1 text-neutral-500 hover:text-neutral-900"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-800 leading-relaxed mb-5">
              আপনি কি নিশ্চিতভাবে <strong>{confirmDeleteReporter.name}</strong>
              {confirmDeleteReporter.user_email || confirmDeleteReporter.email
                ? ` (${confirmDeleteReporter.user_email || confirmDeleteReporter.email})`
                : ''}{' '}
              প্রতিবেদক প্রোফাইলটি স্থায়ীভাবে মুছে ফেলতে চান? এই প্রতিবেদকের প্রকাশিত সংবাদগুলো অক্ষত থাকবে।
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteReporter(null)}
                disabled={reporterActionId === confirmDeleteReporter.id}
                className="px-4 py-2 text-sm font-semibold border border-neutral-300 text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteReporter}
                disabled={reporterActionId === confirmDeleteReporter.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-red-700 hover:bg-red-800 text-white disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {reporterActionId === confirmDeleteReporter.id ? 'মুছে ফেলা হচ্ছে...' : 'স্থায়ীভাবে মুছে ফেলুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingNews !== undefined && (
        <NewsEditorModal
          article={editingNews}
          onClose={() => setEditingNews(undefined)}
          onSaved={() => {
            setEditingNews(undefined);
            loadAnalytics();
            loadNews();
            refreshPortal();
          }}
        />
      )}
    </div>
  );
}
