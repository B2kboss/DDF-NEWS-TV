import { useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import { parseGalleryImages } from '../lib/formatters.ts';
import { parseJsonResponse } from '../lib/safeJson.ts';
import { RichTextEditor } from './RichTextEditor.tsx';
import type { NewsItem } from '../types/news.ts';

interface NewsEditorModalProps {
  article?: NewsItem | null;
  onClose: () => void;
  onSaved: () => void;
}

const LOCATION_PRESETS = [
  'দেওয়ানগঞ্জ',
  'জামালপুর সদর',
  'ইসলামপুর',
  'মেলান্দহ',
  'মাদারগঞ্জ',
  'সরিষাবাড়ী',
  'বকশীগঞ্জ',
  'জামালপুর',
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'বরিশাল',
  'সিলেট',
  'রংপুর',
  'ময়মনসিংহ',
  'বাংলাদেশ',
  'আন্তর্জাতিক',
];

export function NewsEditorModal({ article, onClose, onSaved }: NewsEditorModalProps) {
  const { user, authFetch } = useAuth();
  const { categories, reporters, refreshPortal } = usePortal();
  const isEditorialAdmin = user ? ['super_admin', 'admin', 'editor'].includes(user.role) : false;

  const [title, setTitle] = useState(article?.title || '');
  const [subtitle, setSubtitle] = useState(article?.subtitle || '');
  const [slug, setSlug] = useState(article?.slug || '');
  const [summary, setSummary] = useState(article?.summary || '');
  const [contentHtml, setContentHtml] = useState(article?.content_html || '');
  const [categoryId, setCategoryId] = useState<number>(
    article?.category_id || categories[0]?.id || 1,
  );
  const [location, setLocation] = useState(article?.location || 'দেওয়ানগঞ্জ');
  const [reporterId, setReporterId] = useState<number | ''>(article?.reporter_id || '');
  const [newsType, setNewsType] = useState<'article' | 'photo' | 'video'>(
    article?.news_type || 'article',
  );
  const [videoUrl, setVideoUrl] = useState(article?.video_url || '');
  const [featuredImage, setFeaturedImage] = useState(article?.featured_image || '');
  const [featuredCaption, setFeaturedCaption] = useState(article?.featured_caption || '');
  const [galleryImages, setGalleryImages] = useState<string[]>(
    parseGalleryImages(article?.gallery_images_json),
  );
  const [status, setStatus] = useState<NewsItem['status']>(
    article?.status || (isEditorialAdmin ? 'published' : 'pending'),
  );
  const [scheduledAt, setScheduledAt] = useState(
    article?.scheduled_at ? article.scheduled_at.slice(0, 16) : '',
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(article?.is_featured));
  const [isImportant, setIsImportant] = useState(Boolean(article?.is_important));
  const [isBreaking, setIsBreaking] = useState(Boolean(article?.is_breaking));
  const [seoTitle, setSeoTitle] = useState(article?.seo_title || '');
  const [seoDescription, setSeoDescription] = useState(article?.seo_description || '');
  const [seoKeywords, setSeoKeywords] = useState(article?.seo_keywords || '');

  const [uploadingFeatured, setUploadingFeatured] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const featuredFileRef = useRef<HTMLInputElement>(null);
  const galleryFileRef = useRef<HTMLInputElement>(null);

  const uploadSingleFile = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('media_type', 'photo');
    fd.append('title', title || file.name);
    const res = await authFetch('/api/upload', { method: 'POST', body: fd });
    const data = await parseJsonResponse<{ url?: string; error?: string }>(
      res,
      'ছবি আপলোড ব্যর্থ হয়েছে।',
    );
    if (!res.ok || !data.url) throw new Error(data.error || 'ছবি আপলোড ব্যর্থ হয়েছে।');
    return data.url;
  };

  const handleFeaturedUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFeatured(true);
    setError('');
    try {
      const url = await uploadSingleFile(file);
      setFeaturedImage(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploadingFeatured(false);
      if (featuredFileRef.current) featuredFileRef.current.value = '';
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingGallery(true);
    setError('');
    try {
      const uploaded: string[] = [];
      for (const f of files) {
        uploaded.push(await uploadSingleFile(f));
      }
      setGalleryImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'গ্যালারি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploadingGallery(false);
      if (galleryFileRef.current) galleryFileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent, overrideStatus?: NewsItem['status']) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const targetStatus = overrideStatus || status;
      const payload = {
        title,
        subtitle,
        slug: article ? undefined : slug,
        summary,
        content_html: contentHtml,
        category_id: categoryId,
        location,
        reporter_id: reporterId || undefined,
        news_type: newsType,
        video_url: videoUrl,
        featured_image: featuredImage,
        featured_caption: featuredCaption,
        gallery_images: galleryImages,
        status: targetStatus,
        scheduled_at: targetStatus === 'scheduled' ? scheduledAt : null,
        is_featured: isFeatured,
        is_important: isImportant,
        is_breaking: isBreaking,
        seo_title: seoTitle,
        seo_description: seoDescription,
        seo_keywords: seoKeywords,
      };

      const url = article ? `/api/newsroom/news/${article.id}` : '/api/newsroom/news';
      const method = article ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await parseJsonResponse<{ error?: string }>(res, 'সংরক্ষণ করা যায়নি।');
      if (!res.ok) {
        setError(data.error || 'সংরক্ষণ করা যায়নি।');
        return;
      }
      await refreshPortal();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ত্রুটি হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
      <div className="w-full max-w-4xl bg-white h-full overflow-y-auto shadow-2xl flex flex-col">
        <div className="sticky top-0 z-10 bg-white border-b border-neutral-200 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-neutral-950 truncate">
            {article ? 'সংবাদ সম্পাদনা করুন' : 'নতুন সংবাদ তৈরি করুন'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-2 text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => handleSubmit(e)} className="p-4 sm:p-6 space-y-5 sm:space-y-6 flex-1">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-neutral-800 mb-1">সংবাদের শিরোনাম *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="আকর্ষণীয় ও তথ্যবহুল বাংলা শিরোনাম লিখুন"
                className="w-full border border-neutral-300 px-3 py-2.5 text-base font-semibold focus:outline-none focus:border-red-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">উপ-শিরোনাম (ঐচ্ছিক)</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              />
            </div>

            {!article && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">কাস্টম URL স্লাগ (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="খালি রাখলে শিরোনাম থেকে স্বয়ংক্রিয়ভাবে তৈরি হবে"
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1">বিভাগ (Category) *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
              >
                {categories
                  .filter((c) => !c.parent_id)
                  .map((parent) => {
                    const children = categories.filter((c) => c.parent_id === parent.id);
                    return (
                      <optgroup key={parent.id} label={parent.name_bn}>
                        <option value={parent.id}>
                          {parent.name_bn} — মূল বিভাগ ({parent.name_en})
                        </option>
                        {children.map((child) => (
                          <option key={child.id} value={child.id}>
                            {child.name_bn} ({child.name_en})
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1">এলাকা / অবস্থান *</label>
              <input
                type="text"
                list="ddf-location-presets"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              />
              <datalist id="ddf-location-presets">
                {LOCATION_PRESETS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">সংবাদের ধরন</label>
              <select
                value={newsType}
                onChange={(e) => setNewsType(e.target.value as 'article' | 'photo' | 'video')}
                className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
              >
                <option value="article">সাধারণ সংবাদ (Article)</option>
                <option value="photo">ফটো স্টোরি (Photo)</option>
                <option value="video">ভিডিও সংবাদ (Video)</option>
              </select>
            </div>

            {isEditorialAdmin && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">প্রতিবেদক</label>
                <select
                  value={reporterId}
                  onChange={(e) => setReporterId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-red-700"
                >
                  <option value="">স্বয়ংক্রিয় (বর্তমান লেখক)</option>
                  {reporters.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — {r.beat_location}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {newsType === 'video' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  YouTube ভিডিও URL (https://...)
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 mb-1">সংক্ষিপ্ত সারসংক্ষেপ *</label>
            <textarea
              rows={2}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="২-৩ লাইনে মূল সংবাদটি লিখুন (কার্ড ও এসইও বর্ণনায় প্রদর্শিত হবে)"
              className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
            />
          </div>

          {/* Featured Image */}
          <div className="border border-neutral-200 bg-neutral-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-neutral-800">মূল ছবি (Featured Image)</label>
              <button
                type="button"
                disabled={uploadingFeatured}
                onClick={() => featuredFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 bg-neutral-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-neutral-800"
              >
                <ImagePlus className="w-4 h-4" />
                {uploadingFeatured ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড করুন'}
              </button>
              <input
                ref={featuredFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFeaturedUpload}
                className="hidden"
              />
            </div>

            {featuredImage && (
              <div className="relative w-full max-w-sm aspect-video overflow-hidden border border-neutral-300 bg-neutral-100">
                <img
                  src={featuredImage}
                  alt="Featured preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setFeaturedImage('')}
                  className="absolute top-2 right-2 bg-red-700 text-white p-1"
                  title="ছবি সরান"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={featuredImage}
                onChange={(e) => setFeaturedImage(e.target.value)}
                placeholder="অথবা ছবির URL দিন (/uploads/... বা https://...)"
                className="bg-white border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
              />
              <input
                type="text"
                value={featuredCaption}
                onChange={(e) => setFeaturedCaption(e.target.value)}
                placeholder="ছবির ক্যাপশন"
                className="bg-white border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
              />
            </div>
          </div>

          {/* Rich Text Editor */}
          <div>
            <label className="block text-xs font-bold text-neutral-800 mb-1">বিস্তারিত সংবাদ *</label>
            <RichTextEditor value={contentHtml} onChange={setContentHtml} />
          </div>

          {/* Gallery Images */}
          <div className="border border-neutral-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-neutral-800">অতিরিক্ত ছবির গ্যালারি</label>
              <button
                type="button"
                disabled={uploadingGallery}
                onClick={() => galleryFileRef.current?.click()}
                className="inline-flex items-center gap-1 bg-neutral-100 border border-neutral-300 px-3 py-1.5 text-xs font-semibold hover:bg-neutral-200"
              >
                <Plus className="w-3.5 h-3.5" />
                {uploadingGallery ? 'আপলোড হচ্ছে...' : 'একাধিক ছবি যোগ'}
              </button>
              <input
                ref={galleryFileRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleGalleryUpload}
                className="hidden"
              />
            </div>
            {galleryImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {galleryImages.map((img, i) => (
                  <div key={i} className="relative group aspect-[4/3] overflow-hidden border border-neutral-200 bg-neutral-100">
                    <img
                      src={img}
                      alt={`Gallery ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setGalleryImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-1 right-1 bg-red-700 text-white p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editorial Flags & Publishing Controls */}
          {isEditorialAdmin && (
            <div className="border border-neutral-200 bg-neutral-50 p-4 space-y-4">
              <h3 className="text-xs font-bold text-neutral-900">প্রকাশনা ও অগ্রাধিকার নিয়ন্ত্রণ</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">প্রকাশনা অবস্থা</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as NewsItem['status'])}
                    className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  >
                    <option value="published">প্রকাশিত (Publish Now)</option>
                    <option value="scheduled">নির্ধারিত সময় (Schedule)</option>
                    <option value="pending">অনুমোদনের অপেক্ষায় (Pending)</option>
                    <option value="draft">খসড়া (Draft)</option>
                    <option value="rejected">বাতিল/সংশোধন (Rejected)</option>
                  </select>
                </div>
                {status === 'scheduled' && (
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      প্রকাশের তারিখ ও সময় *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 sm:gap-6 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-red-700"
                  />
                  প্রধান ফিচার্ড সংবাদ
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isImportant}
                    onChange={(e) => setIsImportant(e.target.checked)}
                    className="accent-red-700"
                  />
                  গুরুত্বপূর্ণ সংবাদ গ্রিড
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBreaking}
                    onChange={(e) => setIsBreaking(e.target.checked)}
                    className="accent-red-700"
                  />
                  ব্রেকিং নিউজ টিকারে যুক্ত করুন
                </label>
              </div>
            </div>
          )}

          {/* SEO Metadata */}
          <div className="border border-neutral-200 p-4 space-y-3">
            <h3 className="text-xs font-bold text-neutral-900">গুগল এসইও মেটাডাটা (SEO)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="SEO Title (খালি রাখলে মূল শিরোনাম ব্যবহৃত হবে)"
                className="border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
              />
              <input
                type="text"
                value={seoKeywords}
                onChange={(e) => setSeoKeywords(e.target.value)}
                placeholder="কীওয়ার্ড (যেমন: দেওয়ানগঞ্জ, জামালপুর, ডিডিএফ নিউজ)"
                className="border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
              />
            </div>
            <textarea
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              placeholder="SEO Meta Description (১২ থেকে ১৬০ অক্ষরের মধ্যে)"
              className="w-full border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-red-700"
            />
          </div>

          {/* Sticky Action Footer */}
          <div className="sticky bottom-0 bg-white border-t border-neutral-200 py-4 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-neutral-300 text-sm font-semibold hover:bg-neutral-100"
            >
              বাতিল
            </button>
            {isEditorialAdmin ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSubmit(e, 'draft')}
                  className="px-4 py-2 border border-neutral-300 bg-neutral-100 text-sm font-semibold hover:bg-neutral-200 disabled:opacity-60"
                >
                  খসড়া হিসেবে রাখুন
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : article ? 'হালনাগাদ করুন' : 'সংবাদ প্রকাশ/সংরক্ষণ করুন'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSubmit(e, 'draft')}
                  className="px-4 py-2 border border-neutral-300 bg-neutral-100 text-sm font-semibold hover:bg-neutral-200 disabled:opacity-60"
                >
                  খসড়া সংরক্ষণ
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSubmit(e, 'pending')}
                  className="px-6 py-2 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'জমা হচ্ছে...' : 'প্রকাশের জন্য জমা দিন'}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
