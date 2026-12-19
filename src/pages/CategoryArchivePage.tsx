import { useEffect, useState } from 'react';
import { Calendar, Search, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';
import { getParentCategories, toBengaliDigits } from '../lib/formatters.ts';
import { AdSlot } from '../components/AdSlot.tsx';
import { NewsCard } from '../components/NewsCard.tsx';
import type { MediaItem, NewsItem } from '../types/news.ts';

interface CategoryArchivePageProps {
  mode: 'category' | 'search' | 'archive' | 'gallery' | 'photo-gallery' | 'video-gallery';
  categorySlug?: string;
  initialQuery?: string;
  onNavigate: (path: string) => void;
}

export function CategoryArchivePage({
  mode,
  categorySlug,
  initialQuery = '',
  onNavigate,
}: CategoryArchivePageProps) {
  const { categories, settings } = usePortal();
  const [items, setItems] = useState<NewsItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [query, setQuery] = useState(initialQuery);
  const [selectedCat, setSelectedCat] = useState(categorySlug || '');
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);

  const [photos, setPhotos] = useState<MediaItem[]>([]);
  const [videos, setVideos] = useState<NewsItem[]>([]);
  const [lightboxPhoto, setLightboxPhoto] = useState<MediaItem | null>(null);

  const isGalleryMode =
    mode === 'gallery' || mode === 'photo-gallery' || mode === 'video-gallery';

  useEffect(() => {
    setSelectedCat(categorySlug || '');
    setQuery(initialQuery);
    setPage(1);
  }, [categorySlug, initialQuery, mode]);

  const currentCategory = categories.find((c) => c.slug === (selectedCat || categorySlug));
  const parentCategories = getParentCategories(categories);
  const parentGroup = currentCategory
    ? currentCategory.parent_id
      ? categories.find((c) => c.id === currentCategory.parent_id) || null
      : currentCategory
    : null;
  const subCategories = parentGroup
    ? categories.filter((c) => c.parent_id === parentGroup.id)
    : [];

  const pageTitle =
    mode === 'photo-gallery'
      ? 'ফটো গ্যালারি | DDF NEWS'
      : mode === 'video-gallery'
        ? 'ভিডিও গ্যালারি | DDF NEWS'
        : mode === 'gallery'
          ? 'ফটো ও ভিডিও গ্যালারি | DDF NEWS'
          : mode === 'archive'
            ? 'সংবাদ আর্কাইভ | DDF NEWS'
            : mode === 'search'
              ? `অনুসন্ধান: ${query || 'সকল সংবাদ'} | DDF NEWS`
              : `${currentCategory?.name_bn || 'বিভাগীয় সংবাদ'} | DDF NEWS`;

  useDocumentSEO({
    title: pageTitle,
    description: currentCategory?.description || settings.seo_default_description,
    googleVerification: settings.google_verification_code,
    noindex: mode === 'search',
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        if (isGalleryMode) {
          const res = await fetch('/api/public/gallery', { cache: 'no-store' });
          if (res.ok && active) {
            const d = await res.json();
            setPhotos(d.photos || []);
            setVideos(d.videos || []);
          }
          return;
        }
        const params = new URLSearchParams();
        if (selectedCat) params.set('category', selectedCat);
        if (query.trim()) params.set('q', query.trim());
        if (selectedDate) params.set('date', selectedDate);
        params.set('page', String(page));
        params.set('limit', '16');

        const res = await fetch(`/api/public/news?${params.toString()}`, { cache: 'no-store' });
        if (res.ok && active) {
          const d = await res.json();
          setItems(d.items || []);
          setTotal(d.total || 0);
          setTotalPages(d.totalPages || 1);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isGalleryMode, selectedCat, query, selectedDate, page]);

  if (isGalleryMode) {
    const showPhotos = mode === 'gallery' || mode === 'photo-gallery';
    const showVideos = mode === 'gallery' || mode === 'video-gallery';

    return (
      <main className="ddf-container py-6 sm:py-8">
        <AdSlot position="mobile_banner" className="mb-4" />

        <div className="border-t-2 border-red-700 pt-3 mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950">
              {mode === 'photo-gallery'
                ? 'ফটো গ্যালারি'
                : mode === 'video-gallery'
                  ? 'ভিডিও গ্যালারি'
                  : 'ফটো ও ভিডিও গ্যালারি'}
            </h1>
            <p className="text-sm text-neutral-600 mt-1">
              DDF NEWS-এর নির্বাচিত আলোকচিত্র ও ভিডিও প্রতিবেদন
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <a
              href="/photo-gallery"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/photo-gallery');
              }}
              className={`px-3 py-1.5 border ${
                mode === 'photo-gallery'
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
              }`}
            >
              ছবি গ্যালারি
            </a>
            <a
              href="/video-gallery"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/video-gallery');
              }}
              className={`px-3 py-1.5 border ${
                mode === 'video-gallery'
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
              }`}
            >
              ভিডিও গ্যালারি
            </a>
          </div>
        </div>

        {loading ? (
          <div className="h-64 bg-neutral-100 animate-pulse" />
        ) : (
          <>
            {showPhotos && (
              <section className="mb-12">
                {mode === 'gallery' && (
                  <h2 className="text-xl font-bold text-neutral-950 mb-4">ফটো গ্যালারি</h2>
                )}
                {photos.length === 0 ? (
                  <p className="text-sm text-neutral-500 border border-neutral-200 p-6 text-center">
                    গ্যালারিতে এখনো কোনো ছবি যুক্ত হয়নি।
                  </p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {photos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setLightboxPhoto(p)}
                        className="text-left border border-neutral-200 bg-white overflow-hidden group"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-neutral-100">
                          <img
                            src={p.file_url}
                            alt={p.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <p className="p-3 text-xs font-semibold text-neutral-900 line-clamp-2">
                          {p.title}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {showVideos && (
              <section>
                {mode === 'gallery' && (
                  <h2 className="text-xl font-bold text-neutral-950 mb-4">ভিডিও সংবাদ</h2>
                )}
                {videos.length === 0 ? (
                  <p className="text-sm text-neutral-500 border border-neutral-200 p-6 text-center">
                    এখনো কোনো ভিডিও সংবাদ প্রকাশিত হয়নি।
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {videos.map((v) => (
                      <NewsCard key={v.id} item={v} onNavigate={onNavigate} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {lightboxPhoto && (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
            onClick={() => setLightboxPhoto(null)}
          >
            <div
              className="bg-white max-w-3xl w-full p-4 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="বন্ধ করুন"
                className="absolute top-3 right-3 p-2 bg-neutral-900 text-white"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={lightboxPhoto.file_url}
                alt={lightboxPhoto.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain bg-neutral-100"
              />
              <h3 className="text-base font-bold text-neutral-950 mt-3">{lightboxPhoto.title}</h3>
              {lightboxPhoto.caption && (
                <p className="text-sm text-neutral-600 mt-1">{lightboxPhoto.caption}</p>
              )}
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="ddf-container py-6 sm:py-8">
      <AdSlot position="mobile_banner" className="mb-4" />

      <div className="border-t-2 border-red-700 pt-3 mb-5">
        {mode === 'category' && parentGroup && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mb-1.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="hover:text-red-700"
            >
              প্রচ্ছদ
            </a>
            <span>/</span>
            <a
              href={`/category/${parentGroup.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/category/${parentGroup.slug}`);
              }}
              className="hover:text-red-700 font-semibold text-neutral-700"
            >
              {parentGroup.name_bn}
            </a>
            {currentCategory && currentCategory.id !== parentGroup.id && (
              <>
                <span>/</span>
                <span className="text-red-700 font-semibold">{currentCategory.name_bn}</span>
              </>
            )}
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950">
          {mode === 'archive'
            ? 'তারিখভিত্তিক সংবাদ আর্কাইভ'
            : mode === 'search'
              ? 'সংবাদ অনুসন্ধান'
              : currentCategory?.name_bn || 'সংবাদ তালিকা'}
        </h1>
        {currentCategory?.description && (
          <p className="text-sm text-neutral-600 mt-1">{currentCategory.description}</p>
        )}
      </div>

      {parentGroup && subCategories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 border-b border-neutral-200 no-scrollbar">
          <a
            href={`/category/${parentGroup.slug}`}
            onClick={(e) => {
              e.preventDefault();
              setSelectedCat(parentGroup.slug);
              setPage(1);
              onNavigate(`/category/${parentGroup.slug}`);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
              selectedCat === parentGroup.slug
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
            }`}
          >
            সকল {parentGroup.name_bn}
          </a>
          {subCategories.map((sub) => (
            <a
              key={sub.id}
              href={`/category/${sub.slug}`}
              onClick={(e) => {
                e.preventDefault();
                setSelectedCat(sub.slug);
                setPage(1);
                onNavigate(`/category/${sub.slug}`);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                selectedCat === sub.slug
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-white text-neutral-800 border-neutral-300 hover:border-red-700'
              }`}
            >
              {sub.name_bn}
            </a>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-neutral-50 border border-neutral-200 p-4 mb-6 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="শিরোনাম বা এলাকা লিখুন..."
            className="w-full bg-white border border-neutral-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-red-700"
          />
        </div>
        <select
          value={selectedCat}
          onChange={(e) => {
            const val = e.target.value;
            setSelectedCat(val);
            setPage(1);
            if (mode === 'category' && val) {
              onNavigate(`/category/${val}`);
            }
          }}
          className="bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
        >
          <option value="">সকল বিভাগ</option>
          {parentCategories.map((parent) => {
            const children = categories.filter((c) => c.parent_id === parent.id);
            return (
              <optgroup key={parent.id} label={parent.name_bn}>
                <option value={parent.slug}>সকল {parent.name_bn}</option>
                {children.map((child) => (
                  <option key={child.id} value={child.slug}>
                    {child.name_bn}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
        <div className="relative">
          <Calendar className="w-4 h-4 text-neutral-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setPage(1);
            }}
            className="w-full bg-white border border-neutral-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-red-700"
          />
        </div>
      </div>

      <AdSlot position="between_sections" className="mb-6" />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-64 bg-neutral-100 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-neutral-200 p-10 text-center text-neutral-600">
          এই ফিল্টারের অধীনে কোনো প্রকাশিত সংবাদ পাওয়া যায়নি।
        </div>
      ) : (
        <>
          <p className="text-xs text-neutral-500 mb-4 tabular-nums">
            মোট {toBengaliDigits(total)}টি সংবাদ পাওয়া গেছে
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {items.map((item) => (
              <NewsCard key={item.id} item={item} onNavigate={onNavigate} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-10">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-4 py-2 border border-neutral-300 text-sm disabled:opacity-40 hover:bg-neutral-100"
              >
                পূর্ববর্তী
              </button>
              <span className="text-sm font-mono tabular-nums px-3">
                {toBengaliDigits(page)} / {toBengaliDigits(totalPages)}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-4 py-2 border border-neutral-300 text-sm disabled:opacity-40 hover:bg-neutral-100"
              >
                পরবর্তী
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
