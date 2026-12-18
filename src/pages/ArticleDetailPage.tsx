import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { Check, Clock, Copy, Eye, MapPin, MessageSquare, Printer, Share2, Type, User } from 'lucide-react';
import { usePortal } from '../context/PortalContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';
import {
  estimateReadingTimeBn,
  extractYouTubeEmbedUrl,
  formatBanglaDateTime,
  parseGalleryImages,
  toBengaliDigits,
} from '../lib/formatters.ts';
import { AdSlot } from '../components/AdSlot.tsx';
import { NewsCard } from '../components/NewsCard.tsx';
import type { CommentItem, NewsItem } from '../types/news.ts';

interface ArticleDetailPageProps {
  slug: string;
  onNavigate: (path: string) => void;
}

export function ArticleDetailPage({ slug, onNavigate }: ArticleDetailPageProps) {
  const { settings } = usePortal();
  const [article, setArticle] = useState<NewsItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [related, setRelated] = useState<NewsItem[]>([]);
  const [popular, setPopular] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [fontScale, setFontScale] = useState<'normal' | 'large'>('normal');
  const [scrollProgress, setScrollProgress] = useState(0);

  // Comment form
  const [authorName, setAuthorName] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentStatus, setCommentStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/public/news/${encodeURIComponent(slug)}`, { cache: 'no-store' });
        if (!active) return;
        if (!res.ok) {
          setError('সংবাদটি খুঁজে পাওয়া যায়নি অথবা এখনো প্রকাশিত হয়নি।');
          setArticle(null);
          return;
        }
        const data = await res.json();
        setArticle(data.article);
        setComments(data.comments || []);
        setRelated(data.related || []);
        setPopular(data.popular || []);
      } catch {
        if (active) setError('সংবাদ লোড করতে সমস্যা হয়েছে।');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    window.scrollTo({ top: 0 });
    return () => {
      active = false;
    };
  }, [slug]);

  const jsonLd = useMemo(() => {
    if (!article) return undefined;
    const origin = window.location.origin;
    const url = `${origin}/news/${encodeURIComponent(article.slug)}`;
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: article.title,
        description: article.seo_description || article.summary,
        image: article.featured_image ? [article.featured_image] : undefined,
        datePublished: article.published_at || article.created_at,
        dateModified: article.updated_at || article.published_at || article.created_at,
        author: {
          '@type': 'Person',
          name: article.reporter_name || 'DDF NEWS প্রতিবেদক',
        },
        publisher: {
          '@type': 'Organization',
          name: settings.site_name || 'DDF NEWS',
        },
        mainEntityOfPage: url,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'প্রচ্ছদ', item: origin },
          {
            '@type': 'ListItem',
            position: 2,
            name: article.category_name,
            item: `${origin}/category/${article.category_slug}`,
          },
          { '@type': 'ListItem', position: 3, name: article.title, item: url },
        ],
      },
    ];
  }, [article, settings.site_name]);

  useDocumentSEO({
    title: article ? `${article.seo_title || article.title} | DDF NEWS` : 'DDF NEWS',
    description: article?.seo_description || article?.summary || settings.seo_default_description,
    keywords: article?.seo_keywords,
    image: article?.featured_image,
    type: 'article',
    author: article?.reporter_name || 'DDF NEWS প্রতিবেদক',
    publishedTime: article?.published_at || article?.created_at,
    modifiedTime: article?.updated_at || article?.published_at || article?.created_at,
    section: article?.category_name,
    canonicalPath: article ? `/news/${encodeURIComponent(article.slug)}` : undefined,
    googleVerification: settings.google_verification_code,
    jsonLd,
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    setSubmittingComment(true);
    setCommentStatus(null);
    try {
      const res = await fetch(`/api/public/news/${article.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author_name: authorName,
          author_email: authorEmail,
          body: commentBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCommentStatus({ ok: false, text: data.error || 'মন্তব্য পাঠানো যায়নি।' });
      } else {
        setCommentStatus({ ok: true, text: data.message });
        if (data.status === 'approved') {
          setComments((prev) => [
            {
              id: data.id,
              news_id: article.id,
              author_name: authorName,
              body: commentBody,
              created_at: new Date().toISOString(),
            },
            ...prev,
          ]);
        }
        setAuthorName('');
        setAuthorEmail('');
        setCommentBody('');
      }
    } catch {
      setCommentStatus({ ok: false, text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setSubmittingComment(false);
    }
  };

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (loading) {
    return (
      <main className="ddf-container py-8 sm:py-10">
        <div className="h-10 w-2/3 bg-neutral-100 animate-pulse mb-6" />
        <div className="h-72 sm:h-96 bg-neutral-100 animate-pulse" />
      </main>
    );
  }

  if (error || !article) {
    return (
      <main className="ddf-container py-16 text-center">
        <h1 className="text-xl sm:text-2xl font-bold text-neutral-950 mb-4">{error}</h1>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="bg-red-700 text-white px-5 py-2.5 text-sm font-semibold hover:bg-red-800"
        >
          প্রচ্ছদে ফিরে যান
        </button>
      </main>
    );
  }

  const shareUrl = encodeURIComponent(window.location.href);
  const shareTitle = encodeURIComponent(article.title);
  const gallery = parseGalleryImages(article.gallery_images_json);
  const youtubeEmbed = extractYouTubeEmbedUrl(article.video_url);
  const cleanHtml = DOMPurify.sanitize(article.content_html || '', {
    USE_PROFILES: { html: true },
  });

  const parts = cleanHtml.split('</p>');
  const firstHalf = parts.length > 3 ? parts.slice(0, 2).join('</p>') + '</p>' : cleanHtml;
  const secondHalf = parts.length > 3 ? parts.slice(2).join('</p>') : '';

  return (
    <main className="ddf-container py-5 sm:py-6">
      {/* Reading Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-0.5 z-50 bg-transparent pointer-events-none">
        <div
          className="h-full bg-red-700 transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Mobile Article Ad */}
      <AdSlot position="mobile_banner" className="mb-4" />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-neutral-600 mb-4 flex items-center gap-2 min-w-0 overflow-hidden">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="hover:text-red-700 shrink-0"
        >
          প্রচ্ছদ
        </a>
        <span className="shrink-0">/</span>
        <a
          href={`/category/${article.category_slug}`}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(`/category/${article.category_slug}`);
          }}
          className="text-red-700 font-semibold hover:underline shrink-0"
        >
          {article.category_name}
        </a>
        <span className="shrink-0">/</span>
        <span className="truncate min-w-0 flex-1 text-neutral-500">{article.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Main Article Column */}
        <article className="lg:col-span-8 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 mb-3">
            <span className="font-bold text-red-700">{article.category_name}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-neutral-500" />
              {article.location}
            </span>
            <span>·</span>
            <span>প্রকাশ: {formatBanglaDateTime(article.published_at || article.created_at)}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-neutral-500" />
              {estimateReadingTimeBn(article.content_html)}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="w-3.5 h-3.5 text-neutral-500" />
              {toBengaliDigits(article.view_count)} বার পঠিত
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-neutral-950 leading-tight mb-3">
            {article.title}
          </h1>
          {article.subtitle && (
            <p className="text-base sm:text-lg text-neutral-700 font-medium mb-5">{article.subtitle}</p>
          )}

          {/* Author & Social Share Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-neutral-200 mb-6">
            <div className="flex items-center gap-2.5 text-sm">
              <User className="w-4 h-4 text-red-700 shrink-0" />
              <div>
                <span className="font-semibold text-neutral-900">
                  {article.reporter_name || 'নিজস্ব প্রতিবেদক'}
                </span>
                {article.reporter_designation && (
                  <span className="text-neutral-500 text-xs ml-2">
                    ({article.reporter_designation})
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFontScale((s) => (s === 'normal' ? 'large' : 'normal'))}
                title="লেখার আকার পরিবর্তন করুন"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 min-h-[34px]"
              >
                <Type className="w-3.5 h-3.5" />
                {fontScale === 'normal' ? 'বড় অক্ষর' : 'সাধারণ'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                title="প্রিন্ট করুন"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 min-h-[34px]"
              >
                <Printer className="w-3.5 h-3.5" />
                প্রিন্ট
              </button>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-neutral-950 text-white hover:bg-neutral-800 transition-colors min-h-[34px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                Facebook
              </a>
              <a
                href={`https://wa.me/?text=${shareTitle}%20${shareUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors min-h-[34px]"
              >
                WhatsApp
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 transition-colors min-h-[34px]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'কপি হয়েছে' : 'লিংক কপি'}
              </button>
            </div>
          </div>

          <AdSlot position="article_top" className="mb-6" />

          {/* Featured Image or Video */}
          {youtubeEmbed ? (
            <div className="aspect-video w-full mb-6 bg-black">
              <iframe
                src={youtubeEmbed}
                title={article.title}
                className="w-full h-full"
                allowFullScreen
              />
            </div>
          ) : (
            article.featured_image && (
              <figure className="mb-6">
                <div className="aspect-video sm:aspect-[16/10] w-full overflow-hidden bg-neutral-100">
                  <img
                    src={article.featured_image}
                    alt={article.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                {article.featured_caption && (
                  <figcaption className="text-xs text-neutral-500 mt-2 italic">
                    {article.featured_caption}
                  </figcaption>
                )}
              </figure>
            )
          )}

          {/* Article Body with Mid-Article Ad */}
          <div
            className={`article-prose max-w-none ${fontScale === 'large' ? 'text-[1.1875rem] sm:text-[1.25rem] leading-[1.95]' : ''}`}
            dangerouslySetInnerHTML={{ __html: firstHalf }}
          />
          {secondHalf && (
            <>
              <AdSlot position="article_middle" className="my-6" />
              <div
                className={`article-prose max-w-none ${fontScale === 'large' ? 'text-[1.1875rem] sm:text-[1.25rem] leading-[1.95]' : ''}`}
                dangerouslySetInnerHTML={{ __html: secondHalf }}
              />
            </>
          )}

          {/* Extra Image Gallery */}
          {gallery.length > 0 && (
            <section className="my-8 border-t border-neutral-200 pt-6">
              <h3 className="text-lg font-bold text-neutral-950 mb-4">সংবাদ সংশ্লিষ্ট ছবি</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {gallery.map((imgUrl, idx) => (
                  <img
                    key={idx}
                    src={imgUrl}
                    alt={`${article.title} - ছবি ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full aspect-[4/3] object-cover border border-neutral-200"
                  />
                ))}
              </div>
            </section>
          )}

          <AdSlot position="article_bottom" className="my-6" />

          {/* Comment Section */}
          {settings.comments_enabled !== 'false' && (
            <section className="mt-10 border-t-2 border-neutral-950 pt-6">
              <h3 className="text-xl font-bold text-neutral-950 mb-4 inline-flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-red-700" />
                পাঠকের মন্তব্য ({toBengaliDigits(comments.length)})
              </h3>

              <form onSubmit={handleCommentSubmit} className="bg-neutral-50 border border-neutral-200 p-4 sm:p-5 mb-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="আপনার নাম *"
                    className="bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                  <input
                    type="email"
                    required
                    value={authorEmail}
                    onChange={(e) => setAuthorEmail(e.target.value)}
                    placeholder="আপনার ইমেইল (প্রকাশিত হবে না) *"
                    className="bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="এই সংবাদ সম্পর্কে আপনার মতামত লিখুন..."
                  className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={submittingComment}
                    className="bg-red-700 hover:bg-red-800 text-white px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {submittingComment ? 'পাঠানো হচ্ছে...' : 'মন্তব্য জমা দিন'}
                  </button>
                  {commentStatus && (
                    <span
                      className={`text-xs font-medium ${
                        commentStatus.ok ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {commentStatus.text}
                    </span>
                  )}
                </div>
              </form>

              <div className="divide-y divide-neutral-200">
                {comments.length === 0 ? (
                  <p className="text-sm text-neutral-500">এখনো কোনো মন্তব্য প্রকাশিত হয়নি।</p>
                ) : (
                  comments.map((cm) => (
                    <div key={cm.id} className="py-4">
                      <div className="flex items-center justify-between text-xs text-neutral-500 mb-1">
                        <strong className="text-sm text-neutral-900">{cm.author_name}</strong>
                        <span>{formatBanglaDateTime(cm.created_at)}</span>
                      </div>
                      <p className="text-sm text-neutral-800 leading-relaxed">{cm.body}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* Related News */}
          {related.length > 0 && (
            <section className="mt-12 border-t-2 border-red-700 pt-5">
              <h3 className="text-xl font-bold text-neutral-950 mb-5">আরও সম্পর্কিত সংবাদ</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {related.map((item) => (
                  <NewsCard key={item.id} item={item} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </article>

        {/* Desktop Article Right Sidebar */}
        <aside className="lg:col-span-4 space-y-6 min-w-0">
          <AdSlot position="homepage_sidebar" />

          {popular.length > 0 && (
            <div className="border border-neutral-200 p-4 bg-white">
              <h3 className="text-base font-bold text-neutral-950 border-b-2 border-red-700 pb-2 mb-3">
                সর্বাধিক পঠিত সংবাদ
              </h3>
              <div className="divide-y divide-neutral-200">
                {popular.map((item) => (
                  <NewsCard
                    key={item.id}
                    item={item}
                    onNavigate={onNavigate}
                    variant="compact"
                  />
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
