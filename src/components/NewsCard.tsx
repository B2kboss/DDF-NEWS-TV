import { Clock, Image as ImageIcon, Newspaper, Play } from 'lucide-react';
import { formatRelativeBangla, toBengaliDigits } from '../lib/formatters.ts';
import type { NewsItem } from '../types/news.ts';

interface NewsCardProps {
  item: NewsItem;
  onNavigate: (path: string) => void;
  variant?: 'hero-overlay' | 'lead' | 'grid' | 'compact' | 'video';
}

function ImageFallback({ title, isVideo }: { title: string; isVideo?: boolean }) {
  return (
    <div className="w-full h-full bg-neutral-100 flex flex-col items-center justify-center p-4 text-neutral-400">
      {isVideo ? <Play className="w-8 h-8 mb-2 text-red-700" /> : <Newspaper className="w-8 h-8 mb-2" />}
      <span className="text-xs text-center line-clamp-2 text-neutral-500">{title}</span>
    </div>
  );
}

export function NewsCard({ item, onNavigate, variant = 'grid' }: NewsCardProps) {
  const href = `/news/${encodeURIComponent(item.slug)}`;
  const dateText = formatRelativeBangla(item.published_at || item.created_at);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate(href);
  };

  if (variant === 'hero-overlay') {
    return (
      <article className="group relative min-w-0 bg-neutral-950 overflow-hidden">
        <a href={href} onClick={handleClick} className="block relative aspect-[16/10] sm:aspect-video w-full">
          {item.featured_image ? (
            <img
              src={item.featured_image}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
            />
          ) : (
            <ImageFallback title={item.title} isVideo={item.news_type === 'video'} />
          )}

          {/* Editorial dark scrim so headline stays crisp >= 7:1 contrast */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />

          {item.news_type === 'video' && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-red-700 text-white px-2.5 py-1 text-xs font-semibold">
              <Play className="w-3.5 h-3.5 fill-white text-white" />
              ভিডিও
            </span>
          )}

          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 lg:p-7 text-white">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-red-700 text-white px-2.5 py-0.5 font-bold">
                {item.category_name}
              </span>
              {item.location && (
                <span className="text-neutral-200 font-medium">{item.location}</span>
              )}
            </div>
            <h1 className="font-editorial text-xl sm:text-2xl lg:text-[1.75rem] xl:text-[2rem] font-bold leading-snug text-white group-hover:text-red-300 transition-colors mb-2 line-clamp-3">
              {item.title}
            </h1>
            {item.summary && (
              <p className="hidden sm:line-clamp-2 text-sm text-neutral-200 leading-relaxed mb-2.5 max-w-3xl">
                {item.summary}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-xs text-neutral-300 tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>প্রকাশ: {dateText}</span>
            </div>
          </div>
        </a>
      </article>
    );
  }

  if (variant === 'lead') {
    return (
      <article className="group border-b border-neutral-200 pb-6 min-w-0">
        <a href={href} onClick={handleClick} className="block">
          <div className="relative aspect-video w-full overflow-hidden bg-neutral-100 mb-4">
            {item.featured_image ? (
              <img
                src={item.featured_image}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-300"
              />
            ) : (
              <ImageFallback title={item.title} isVideo={item.news_type === 'video'} />
            )}
            {item.news_type === 'video' && (
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 bg-neutral-950/90 text-white px-2.5 py-1 text-xs font-medium">
                <Play className="w-3.5 h-3.5 fill-red-600 text-red-600" />
                ভিডিও সংবাদ
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 mb-2">
            <span className="font-semibold text-red-700">{item.category_name}</span>
            <span aria-hidden="true">·</span>
            <span>{item.location}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{dateText}</span>
          </div>
          <h2 className="ddf-headline-lead font-bold text-neutral-950 group-hover:text-red-700 transition-colors mb-3">
            {item.title}
          </h2>
          {item.summary && (
            <p className="text-neutral-700 text-sm sm:text-base leading-relaxed line-clamp-3">
              {item.summary}
            </p>
          )}
        </a>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group py-3 border-b border-neutral-200 last:border-b-0 min-w-0">
        <a href={href} onClick={handleClick} className="flex gap-3 items-start">
          {item.featured_image && (
            <div className="w-24 sm:w-28 aspect-[4/3] shrink-0 overflow-hidden bg-neutral-100">
              <img
                src={item.featured_image}
                alt={item.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-neutral-500 mb-1">
              <span className="font-semibold text-red-700 truncate">{item.category_name}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate shrink-0 inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                {dateText}
              </span>
            </div>
            <h3 className="text-sm sm:text-[15px] font-semibold text-neutral-900 leading-snug line-clamp-2 group-hover:text-red-700 transition-colors">
              {item.title}
            </h3>
          </div>
        </a>
      </article>
    );
  }

  return (
    <article className="group flex flex-col border-b border-neutral-200 pb-4 min-w-0">
      <a href={href} onClick={handleClick} className="block">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100 mb-3">
          {item.featured_image ? (
            <img
              src={item.featured_image}
              alt={item.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          ) : (
            <ImageFallback title={item.title} isVideo={item.news_type === 'video'} />
          )}
          {item.news_type === 'video' && (
            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 bg-neutral-950/90 text-white px-2 py-0.5 text-xs">
              <Play className="w-3 h-3 fill-red-600 text-red-600" />
              ভিডিও
            </span>
          )}
          {item.news_type === 'photo' && (
            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 bg-neutral-950/90 text-white px-2 py-0.5 text-xs">
              <ImageIcon className="w-3 h-3 text-red-500" />
              ছবি
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500 mb-1.5">
          <span className="font-semibold text-red-700">{item.category_name}</span>
          <span aria-hidden="true">·</span>
          <span>{item.location}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{toBengaliDigits(item.view_count)} পাঠক</span>
        </div>
        <h3 className="text-base lg:text-[17px] font-bold text-neutral-950 leading-snug line-clamp-2 group-hover:text-red-700 transition-colors mb-1.5">
          {item.title}
        </h3>
        {item.summary && (
          <p className="text-sm text-neutral-600 line-clamp-2 leading-relaxed">
            {item.summary}
          </p>
        )}
      </a>
    </article>
  );
}
