import { useEffect, useState } from 'react';
import { ArrowRight, Camera, Clock, Image as ImageIcon, PenSquare, Play, Radio } from 'lucide-react';
import { usePortal } from '../context/PortalContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';
import { getParentCategories, toBengaliDigits } from '../lib/formatters.ts';
import { NewsCard } from '../components/NewsCard.tsx';
import { AdSlot } from '../components/AdSlot.tsx';
import type { MediaItem, NewsItem } from '../types/news.ts';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { settings, categories } = usePortal();
  const [latestNews, setLatestNews] = useState<NewsItem[]>([]);
  const [popularNews, setPopularNews] = useState<NewsItem[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<MediaItem[]>([]);
  const [videoNews, setVideoNews] = useState<NewsItem[]>([]);
  const [sidebarTab, setSidebarTab] = useState<'popular' | 'latest' | 'trending'>('popular');
  const [loading, setLoading] = useState(true);
  const [sectionTabs, setSectionTabs] = useState<Record<string, string>>({});

  useDocumentSEO({
    title: settings.seo_default_title || 'DDF NEWS – বাংলাদেশের নির্ভরযোগ্য ডিজিটাল সংবাদ মাধ্যম',
    description: settings.seo_default_description,
    googleVerification: settings.google_verification_code,
    canonicalPath: '/',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'NewsMediaOrganization',
      name: settings.site_name || 'DDF NEWS',
      url: window.location.origin,
      description: settings.seo_default_description,
      areaServed: ['Dewanganj', 'Jamalpur', 'Islampur', 'Melandah', 'Bangladesh'],
    },
  });

  useEffect(() => {
    let active = true;
    async function loadHome() {
      setLoading(true);
      try {
        const [latestRes, popRes, galRes] = await Promise.all([
          fetch('/api/public/news?limit=50&sort=latest', { cache: 'no-store' }),
          fetch('/api/public/news?limit=8&sort=popular', { cache: 'no-store' }),
          fetch('/api/public/gallery', { cache: 'no-store' }),
        ]);
        if (!active) return;
        if (latestRes.ok) {
          const d = await latestRes.json();
          setLatestNews(d.items || []);
        }
        if (popRes.ok) {
          const d = await popRes.json();
          setPopularNews(d.items || []);
        }
        if (galRes.ok) {
          const d = await galRes.json();
          setGalleryPhotos(d.photos || []);
          setVideoNews(d.videos || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHome();
    return () => {
      active = false;
    };
  }, []);

  const leadStory = latestNews.find((n) => n.is_featured === 1) || latestNews[0];
  const importantPool = latestNews.filter((n) => n.id !== leadStory?.id && n.is_important === 1);
  const topRailStories = (
    importantPool.length >= 3
      ? importantPool
      : latestNews.filter((n) => n.id !== leadStory?.id)
  ).slice(0, 4);

  const parentCategories = getParentCategories(categories);

  const belongsToParentOrChild = (
    article: NewsItem,
    parentCat: (typeof categories)[number],
    activeSubSlug?: string,
  ) => {
    if (activeSubSlug && activeSubSlug !== 'all') {
      return article.category_slug === activeSubSlug;
    }
    return article.category_slug === parentCat.slug || article.category_parent_id === parentCat.id;
  };

  const getPillarNews = (parentSlug: string, limit = 4) => {
    const parent = parentCategories.find((c) => c.slug === parentSlug);
    if (!parent) return [];
    const activeSub = sectionTabs[parentSlug] || 'all';
    return latestNews.filter((n) => belongsToParentOrChild(n, parent, activeSub)).slice(0, limit);
  };

  const sidebarItems =
    sidebarTab === 'latest'
      ? latestNews.slice(0, 6)
      : sidebarTab === 'popular'
        ? popularNews.slice(0, 6)
        : [...popularNews].sort((a, b) => b.view_count - a.view_count).slice(0, 6);

  const jamalpurParent = parentCategories.find((c) => c.slug === 'jamalpur');
  const jamalpurChildren = jamalpurParent
    ? categories.filter((c) => c.parent_id === jamalpurParent.id)
    : [];
  const splitPillarSlugs = ['divisional', 'national'];
  const bottomPillarSlugs = ['international', 'health-tips'];
  const flagshipSlugs = new Set(['jamalpur', ...splitPillarSlugs, ...bottomPillarSlugs]);
  const extraPillarSlugs = parentCategories
    .filter((c) => !flagshipSlugs.has(c.slug))
    .map((c) => c.slug);

  return (
    <main className="w-full min-w-0">
      {/* Mobile Quick Utility Tabs: সর্বশেষ · ছবি · ভিডিও */}
      <div className="lg:hidden border-b border-neutral-200 bg-white">
        <div className="ddf-container grid grid-cols-3 divide-x divide-neutral-200 text-xs font-bold">
          <a
            href="/archive"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/archive');
            }}
            className="py-2.5 flex items-center justify-center gap-1.5 text-neutral-900 hover:text-red-700 min-h-[42px]"
          >
            <Clock className="w-3.5 h-3.5 text-red-700 shrink-0" />
            <span>সর্বশেষ</span>
          </a>
          <a
            href="/photo-gallery"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/photo-gallery');
            }}
            className="py-2.5 flex items-center justify-center gap-1.5 text-neutral-900 hover:text-red-700 min-h-[42px]"
          >
            <Camera className="w-3.5 h-3.5 text-red-700 shrink-0" />
            <span>ছবি</span>
          </a>
          <a
            href="/video-gallery"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/video-gallery');
            }}
            className="py-2.5 flex items-center justify-center gap-1.5 text-neutral-900 hover:text-red-700 min-h-[42px]"
          >
            <Play className="w-3.5 h-3.5 text-red-700 shrink-0" />
            <span>ভিডিও</span>
          </a>
        </div>
      </div>

      {/* Homepage Top & Mobile Responsive Banners */}
      <div className="ddf-container pt-3 sm:pt-4 space-y-3">
        <AdSlot position="mobile_banner" />
        <AdSlot position="homepage_top" />
      </div>

      {loading ? (
        <div className="ddf-container grid grid-cols-1 lg:grid-cols-12 gap-6 py-6">
          <div className="lg:col-span-6 h-72 lg:h-96 bg-neutral-100 animate-pulse" />
          <div className="lg:col-span-3 h-72 lg:h-96 bg-neutral-100 animate-pulse" />
          <div className="lg:col-span-3 h-72 lg:h-96 bg-neutral-100 animate-pulse" />
        </div>
      ) : latestNews.length === 0 ? (
        <section className="ddf-container py-6 sm:py-8">
          <div className="grid grid-cols-1 md:grid-cols-12 border border-neutral-200 bg-white items-stretch">
            <div className="md:col-span-7 p-5 sm:p-8 lg:p-12 flex flex-col justify-center min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-red-700 mb-3 tracking-wide">
                <Radio className="w-4 h-4 shrink-0" />
                DDF 24/7 NEWS · সরাসরি বার্তাকক্ষ
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-neutral-950 mb-4 leading-snug">
                সত্য, বস্তুনিষ্ঠ ও দ্রুততম সংবাদের বিশ্বস্ত ডিজিটাল মাধ্যম
              </h1>
              <p className="text-neutral-700 text-sm sm:text-base leading-relaxed mb-6 sm:mb-7 max-w-2xl">
                জামালপুর, আটটি বিভাগ, জাতীয়, আন্তর্জাতিক ও স্বাস্থ্য টিপসসহ নির্ভরযোগ্য সংবাদ প্রকাশের জন্য DDF NEWS প্রস্তুত। অ্যাডমিন প্যানেল বা প্রতিবেদক ডেস্ক থেকে প্রথম প্রতিবেদন প্রকাশ করলেই প্রচ্ছদ ও বিভাগসমূহে স্বয়ংক্রিয়ভাবে সংবাদ যুক্ত হবে।
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-2 bg-red-700 hover:bg-red-800 text-white px-4 sm:px-5 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <PenSquare className="w-4 h-4 shrink-0" />
                  অ্যাডমিন প্যানেল থেকে প্রকাশ করুন
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/reporter')}
                  className="inline-flex items-center gap-2 bg-neutral-950 hover:bg-neutral-800 text-white px-4 sm:px-5 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
                >
                  প্রতিবেদক ডেস্ক
                </button>
              </div>
            </div>
            <div className="md:col-span-5 aspect-video md:aspect-auto md:min-h-[300px] bg-neutral-950 overflow-hidden">
              <img
                src="/src/assets/images/ddf_newsroom_studio_1797520732257.jpg"
                alt="DDF NEWS বার্তাকক্ষ"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="mt-8 sm:mt-10 border-t-2 border-red-700 pt-5">
            <h2 className="text-xl sm:text-2xl font-bold text-neutral-950 mb-5">সংবাদ বিভাগসমূহ</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {parentCategories.map((parent) => {
                const children = categories.filter((c) => c.parent_id === parent.id);
                return (
                  <div key={parent.id} className="border border-neutral-200 bg-white p-4 flex flex-col min-w-0">
                    <a
                      href={`/category/${parent.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/category/${parent.slug}`);
                      }}
                      className="font-bold text-base text-neutral-950 hover:text-red-700 border-b border-neutral-200 pb-2 mb-3 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{parent.name_bn}</span>
                      <ArrowRight className="w-4 h-4 text-red-700 shrink-0" />
                    </a>
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-x-3 gap-y-1.5">
                      {children.map((child) => (
                        <a
                          key={child.id}
                          href={`/category/${child.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/category/${child.slug}`);
                          }}
                          className="text-xs sm:text-sm font-medium text-neutral-700 hover:text-red-700 py-0.5 transition-colors truncate"
                        >
                          {child.name_bn}
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* ABOVE-THE-FOLD BROADCAST GRID (Hero Overlay + Stacked Stories + Right Sidebar) */}
          <section className="ddf-container py-4 sm:py-6 border-b border-neutral-200">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 9 Columns: Hero Story + Stacked Headlines (+ Jamalpur Section cleanly flowing) */}
              <div className="lg:col-span-9 space-y-6 min-w-0">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                  {/* Lead Story (8 cols on md/lg) */}
                  <div className="md:col-span-7 xl:col-span-8 min-w-0">
                    {leadStory && (
                      <NewsCard item={leadStory} onNavigate={onNavigate} variant="hero-overlay" />
                    )}
                  </div>

                  {/* Stacked Latest/Important Stories (4 cols on md/lg) */}
                  <div className="md:col-span-5 xl:col-span-4 min-w-0 flex flex-col justify-between bg-white border border-neutral-200 p-3.5 sm:p-4">
                    <div>
                      <div className="flex items-center justify-between border-b-2 border-red-700 pb-2 mb-2">
                        <h2 className="text-base font-bold text-neutral-950">সর্বশেষ সংবাদ</h2>
                        <a
                          href="/archive"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate('/archive');
                          }}
                          className="text-xs font-semibold text-red-700 hover:underline"
                        >
                          সব দেখুন
                        </a>
                      </div>
                      <div className="divide-y divide-neutral-200">
                        {topRailStories.map((item) => (
                          <NewsCard
                            key={item.id}
                            item={item}
                            onNavigate={onNavigate}
                            variant="compact"
                          />
                        ))}
                      </div>
                    </div>

                    <a
                      href="/archive"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('/archive');
                      }}
                      className="mt-3 md:hidden w-full border border-neutral-300 py-2 text-center text-sm font-semibold text-neutral-900 hover:border-red-700 hover:text-red-700 transition-colors"
                    >
                      আরও দেখুন
                    </a>
                  </div>
                </div>

                {/* Between-Sections Ad */}
                <AdSlot position="between_sections" />

                {/* PILLAR 1: JAMALPUR DISTRICT & 7 UPAZILAS (Directly aligned under hero on desktop) */}
                {jamalpurParent && (
                  <div className="pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-red-700 pb-2 mb-4">
                      <h2 className="text-xl sm:text-2xl font-bold text-neutral-950">
                        {jamalpurParent.name_bn}
                      </h2>
                      <a
                        href={`/category/${jamalpurParent.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/category/${jamalpurParent.slug}`);
                        }}
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-red-700 hover:underline whitespace-nowrap"
                      >
                        সব দেখুন <ArrowRight className="w-4 h-4" />
                      </a>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setSectionTabs((prev) => ({ ...prev, jamalpur: 'all' }))}
                        className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[34px] ${
                          (sectionTabs.jamalpur || 'all') === 'all'
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
                        }`}
                      >
                        সকল উপজেলা
                      </button>
                      {jamalpurChildren.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() =>
                            setSectionTabs((prev) => ({ ...prev, jamalpur: child.slug }))
                          }
                          className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[34px] ${
                            sectionTabs.jamalpur === child.slug
                              ? 'bg-red-700 text-white border-red-700'
                              : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
                          }`}
                        >
                          {child.name_bn}
                        </button>
                      ))}
                    </div>

                    {(() => {
                      const items = getPillarNews('jamalpur', 4);
                      if (items.length === 0) {
                        return (
                          <p className="text-sm text-neutral-500 bg-neutral-50 border border-neutral-200 p-6 text-center">
                            এই বিভাগে এখনো কোনো সংবাদ প্রকাশিত হয়নি।
                          </p>
                        );
                      }
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                          {items.map((item) => (
                            <NewsCard key={item.id} item={item} onNavigate={onNavigate} />
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Right 3 Columns: Most Read / Latest / Trending + Sidebar 300x250 Ad + Video Spotlight */}
              <aside className="lg:col-span-3 space-y-6 min-w-0">
                <div className="border border-neutral-200 bg-white">
                  <div className="grid grid-cols-3 border-b border-neutral-200 bg-neutral-950 text-white">
                    <button
                      type="button"
                      onClick={() => setSidebarTab('popular')}
                      className={`py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        sidebarTab === 'popular'
                          ? 'bg-red-700 text-white'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      সর্বাধিক পঠিত
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('latest')}
                      className={`py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        sidebarTab === 'latest'
                          ? 'bg-red-700 text-white'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      সর্বশেষ
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('trending')}
                      className={`py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        sidebarTab === 'trending'
                          ? 'bg-red-700 text-white'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      জনপ্রিয়
                    </button>
                  </div>
                  <div className="px-3.5 divide-y divide-neutral-200">
                    {sidebarItems.map((item, idx) => (
                      <div key={item.id} className="py-3 flex items-start gap-2.5">
                        <span className="w-6 h-6 bg-red-700 text-white font-mono text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                          {toBengaliDigits(idx + 1)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <a
                            href={`/news/${encodeURIComponent(item.slug)}`}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(`/news/${encodeURIComponent(item.slug)}`);
                            }}
                            className="text-xs sm:text-sm font-semibold text-neutral-900 hover:text-red-700 leading-snug line-clamp-2"
                          >
                            {item.title}
                          </a>
                          <div className="text-[11px] text-neutral-500 mt-1 flex items-center gap-1.5">
                            <span className="truncate">{item.category_name}</span>
                            <span>·</span>
                            <span className="tabular-nums shrink-0">{toBengaliDigits(item.view_count)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 300x250 Sidebar Ad */}
                <AdSlot position="homepage_sidebar" />

                {/* Sidebar Video Spotlight */}
                {videoNews.length > 0 && (
                  <div className="border border-neutral-200 bg-white">
                    <div className="flex items-center justify-between border-b-2 border-red-700 px-3.5 py-2.5 bg-neutral-950 text-white">
                      <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                        <Play className="w-4 h-4 text-red-500 fill-red-500" />
                        ভিডিও সংবাদ
                      </h3>
                      <a
                        href="/video-gallery"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate('/video-gallery');
                        }}
                        className="text-xs text-red-300 hover:text-white"
                      >
                        সব ভিডিও
                      </a>
                    </div>
                    <a
                      href={`/news/${encodeURIComponent(videoNews[0].slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/news/${encodeURIComponent(videoNews[0].slug)}`);
                      }}
                      className="block group p-3"
                    >
                      <div className="relative aspect-video bg-black overflow-hidden mb-2">
                        {videoNews[0].featured_image && (
                          <img
                            src={videoNews[0].featured_image}
                            alt={videoNews[0].title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <span className="w-11 h-11 rounded-full bg-red-700/95 text-white flex items-center justify-center">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </span>
                        </span>
                      </div>
                      <p className="text-sm font-bold text-neutral-950 group-hover:text-red-700 line-clamp-2 leading-snug">
                        {videoNews[0].title}
                      </p>
                    </a>
                  </div>
                )}
              </aside>
            </div>
          </section>

          {/* PILLARS 2 & 3 SIDE-BY-SIDE SPLIT: বিভাগীয় সংবাদ & জাতীয় সংবাদ */}
          <section className="ddf-container py-8 sm:py-10">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 lg:gap-10">
              {splitPillarSlugs.map((slug) => {
                const parent = parentCategories.find((c) => c.slug === slug);
                if (!parent) return null;
                const children = categories.filter((c) => c.parent_id === parent.id);
                const activeSub = sectionTabs[slug] || 'all';
                const items = getPillarNews(slug, 4);
                return (
                  <div key={parent.id} className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-red-700 pb-2 mb-4">
                      <h2 className="text-xl sm:text-2xl font-bold text-neutral-950">{parent.name_bn}</h2>
                      <a
                        href={`/category/${activeSub === 'all' ? parent.slug : activeSub}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/category/${activeSub === 'all' ? parent.slug : activeSub}`);
                        }}
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-red-700 hover:underline whitespace-nowrap"
                      >
                        সব দেখুন <ArrowRight className="w-4 h-4" />
                      </a>
                    </div>

                    {children.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 no-scrollbar">
                        <button
                          type="button"
                          onClick={() => setSectionTabs((prev) => ({ ...prev, [slug]: 'all' }))}
                          className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[32px] ${
                            activeSub === 'all'
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-950'
                          }`}
                        >
                          সব
                        </button>
                        {children.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() =>
                              setSectionTabs((prev) => ({ ...prev, [slug]: child.slug }))
                            }
                            className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[32px] ${
                              activeSub === child.slug
                                ? 'bg-neutral-950 text-white border-neutral-950'
                                : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-950'
                            }`}
                          >
                            {child.name_bn}
                          </button>
                        ))}
                      </div>
                    )}

                    {items.length === 0 ? (
                      <p className="text-xs sm:text-sm text-neutral-500 border border-neutral-200 bg-neutral-50 p-5 text-center">
                        এই উপ-বিভাগে এখনো কোনো সংবাদ প্রকাশিত হয়নি।
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {items.map((item) => (
                          <NewsCard key={item.id} item={item} onNavigate={onNavigate} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* PILLARS 4 & 5: আন্তর্জাতিক & স্বাস্থ্য টিপস */}
          <section className="ddf-container pb-8 sm:pb-10 space-y-10">
            <AdSlot position="between_sections" />

            {[...bottomPillarSlugs, ...extraPillarSlugs].map((slug) => {
              const parent = parentCategories.find((c) => c.slug === slug);
              if (!parent) return null;
              const children = categories.filter((c) => c.parent_id === parent.id);
              const activeSub = sectionTabs[slug] || 'all';
              const items = getPillarNews(slug, 4);
              return (
                <div key={parent.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-neutral-950 pb-2 mb-4">
                    <h2 className="text-xl sm:text-2xl font-bold text-neutral-950">{parent.name_bn}</h2>
                    <a
                      href={`/category/${activeSub === 'all' ? parent.slug : activeSub}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/category/${activeSub === 'all' ? parent.slug : activeSub}`);
                      }}
                      className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-red-700 hover:underline whitespace-nowrap"
                    >
                      সকল {parent.name_bn} <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>

                  {children.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setSectionTabs((prev) => ({ ...prev, [slug]: 'all' }))}
                        className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[32px] ${
                          activeSub === 'all'
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-950'
                        }`}
                      >
                        সব
                      </button>
                      {children.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() =>
                            setSectionTabs((prev) => ({ ...prev, [slug]: child.slug }))
                          }
                          className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[32px] ${
                            activeSub === child.slug
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-950'
                          }`}
                        >
                          {child.name_bn}
                        </button>
                      ))}
                    </div>
                  )}

                  {items.length === 0 ? (
                    <p className="text-xs sm:text-sm text-neutral-500 border border-neutral-200 bg-neutral-50 p-5 text-center">
                      এই উপ-বিভাগে এখনো কোনো সংবাদ প্রকাশিত হয়নি।
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
                      {items.map((item) => (
                        <NewsCard key={item.id} item={item} onNavigate={onNavigate} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}

      {/* DARK BROADCAST THEATER: PHOTO GALLERY & VIDEO NEWS */}
      {(galleryPhotos.length > 0 || videoNews.length > 0) && (
        <section className="bg-neutral-950 text-white py-10 sm:py-12 mt-4">
          <div className="ddf-container grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10">
            {galleryPhotos.length > 0 && (
              <div className="min-w-0">
                <div className="flex items-center justify-between border-t-2 border-red-600 pt-3 mb-5">
                  <h2 className="text-lg sm:text-xl font-bold text-white inline-flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-red-500 shrink-0" />
                    ফটো গ্যালারি
                  </h2>
                  <a
                    href="/photo-gallery"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/photo-gallery');
                    }}
                    className="text-xs font-semibold text-red-400 hover:underline whitespace-nowrap"
                  >
                    সম্পূর্ণ ছবি গ্যালারি
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  {galleryPhotos.slice(0, 4).map((p) => (
                    <a
                      key={p.id}
                      href="/photo-gallery"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('/photo-gallery');
                      }}
                      className="group border border-neutral-800 bg-neutral-900 overflow-hidden block"
                    >
                      <div className="aspect-[4/3] overflow-hidden">
                        <img
                          src={p.file_url}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <p className="p-2.5 text-xs font-medium text-neutral-200 line-clamp-2">
                        {p.title}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {videoNews.length > 0 && (
              <div className="min-w-0">
                <div className="flex items-center justify-between border-t-2 border-white pt-3 mb-5">
                  <h2 className="text-lg sm:text-xl font-bold text-white inline-flex items-center gap-2">
                    <Play className="w-5 h-5 text-red-500 shrink-0" />
                    ভিডিও সংবাদ
                  </h2>
                  <a
                    href="/video-gallery"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/video-gallery');
                    }}
                    className="text-xs font-semibold text-red-400 hover:underline whitespace-nowrap"
                  >
                    সব ভিডিও
                  </a>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {videoNews.slice(0, 4).map((v) => (
                    <a
                      key={v.id}
                      href={`/news/${encodeURIComponent(v.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/news/${encodeURIComponent(v.slug)}`);
                      }}
                      className="group border border-neutral-800 bg-neutral-900 overflow-hidden block"
                    >
                      <div className="relative aspect-video overflow-hidden bg-black">
                        {v.featured_image && (
                          <img
                            src={v.featured_image}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <span className="absolute bottom-2 left-2 bg-red-700 text-white px-2 py-0.5 text-[11px] inline-flex items-center gap-1">
                          <Play className="w-3 h-3 fill-white" /> দেখুন
                        </span>
                      </div>
                      <p className="p-3 text-sm font-semibold text-white line-clamp-2 group-hover:text-red-400">
                        {v.title}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
