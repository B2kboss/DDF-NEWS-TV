import { useEffect, useMemo, useRef } from 'react';
import DOMPurify from 'dompurify';
import { usePortal } from '../context/PortalContext.tsx';
import type { AdPosition, SiteSettings } from '../types/news.ts';

interface AdSlotProps {
  position: AdPosition;
  className?: string;
}

const SESSION_ID =
  typeof window !== 'undefined' && typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `ddf_${Math.random().toString(36).slice(2, 12)}`;

function resolveSettingsAdSenseSlot(position: AdPosition, settings: SiteSettings): string {
  switch (position) {
    case 'header_banner':
      return (settings.adsense_header_unit || '').trim();
    case 'homepage_top':
    case 'between_sections':
      return (settings.adsense_homepage_unit || '').trim();
    case 'homepage_sidebar':
      return (settings.adsense_sidebar_unit || '').trim();
    case 'article_top':
    case 'article_middle':
    case 'article_bottom':
      return (settings.adsense_in_article_unit || '').trim();
    case 'mobile_banner':
      return (settings.adsense_mobile_unit || '').trim();
    case 'footer_banner':
      return (settings.adsense_footer_unit || '').trim();
    default:
      return '';
  }
}

function getContainerSizing(position: AdPosition): string {
  switch (position) {
    case 'header_banner':
      return 'w-full max-w-[728px] mx-auto';
    case 'homepage_sidebar':
      return 'w-full max-w-[336px] mx-auto';
    case 'mobile_banner':
      return 'w-full lg:hidden';
    default:
      return 'w-full';
  }
}

function getImageSizing(position: AdPosition): string {
  switch (position) {
    case 'header_banner':
      return 'w-full max-h-[90px] object-contain mx-auto';
    case 'homepage_sidebar':
      return 'w-full max-h-[300px] object-contain mx-auto';
    case 'mobile_banner':
      return 'w-full max-h-[120px] object-contain mx-auto';
    default:
      return 'w-full max-h-[180px] sm:max-h-[220px] object-contain mx-auto';
  }
}

export function AdSlot({ position, className = '' }: AdSlotProps) {
  const { ads, settings } = usePortal();
  const trackedRef = useRef<number | null>(null);
  const adsenseLoadedRef = useRef<boolean>(false);

  const today = new Date().toISOString().slice(0, 10);

  const activeAd = useMemo(
    () =>
      ads.find((a) => {
        if (a.position !== position || a.is_active !== 1) return false;
        if (a.status && a.status !== 'active') return false;
        if (a.start_date && a.start_date > today) return false;
        if (a.end_date && a.end_date < today) return false;
        return true;
      }),
    [ads, position, today],
  );

  const publisherId = (settings.adsense_client_id || '').trim();
  const validPublisherId = /^ca-pub-\d{10,}$/.test(publisherId);
  const globalUnitId = resolveSettingsAdSenseSlot(position, settings);
  const activeAdSenseSlot =
    activeAd?.ad_type === 'adsense'
      ? (activeAd.adsense_slot_id || activeAd.adsense_code || globalUnitId).trim()
      : '';

  const shouldRenderAdSense =
    validPublisherId &&
    ((activeAd?.ad_type === 'adsense' && Boolean(activeAdSenseSlot)) ||
      (!activeAd && Boolean(globalUnitId)));

  const resolvedAdSenseUnit = activeAdSenseSlot || globalUnitId;

  useEffect(() => {
    if (!activeAd || trackedRef.current === activeAd.id) return;
    trackedRef.current = activeAd.id;
    fetch(`/api/public/ads/${activeAd.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'impression', session_id: SESSION_ID }),
    }).catch(() => {});
  }, [activeAd]);

  useEffect(() => {
    if (!shouldRenderAdSense || !validPublisherId || !resolvedAdSenseUnit) return;
    if (typeof document === 'undefined') return;

    const scriptId = 'ddf-google-adsense-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;
      document.head.appendChild(script);
    }

    if (!adsenseLoadedRef.current) {
      adsenseLoadedRef.current = true;
      try {
        const w = window as unknown as { adsbygoogle?: unknown[] };
        w.adsbygoogle = w.adsbygoogle || [];
        w.adsbygoogle.push({});
      } catch {
        // AdSense blocked by browser privacy tools; fail silently
      }
    }
  }, [shouldRenderAdSense, validPublisherId, publisherId, resolvedAdSenseUnit]);

  const sizingClass = getContainerSizing(position);

  // Real Google AdSense unit ONLY when valid Publisher ID & Ad Unit ID exist
  if (shouldRenderAdSense && resolvedAdSenseUnit) {
    return (
      <div
        className={`${sizingClass} ${className} overflow-hidden`}
        aria-label="বিজ্ঞাপন"
      >
        <div className="text-[10px] text-neutral-500 mb-1 uppercase tracking-wider">বিজ্ঞাপন</div>
        <div className="border border-neutral-200 bg-neutral-50 p-1.5 text-center overflow-hidden">
          <ins
            className="adsbygoogle block w-full"
            data-ad-client={publisherId}
            data-ad-slot={resolvedAdSenseUnit}
            data-ad-format={position === 'homepage_sidebar' ? 'rectangle' : 'auto'}
            data-full-width-responsive="true"
          />
        </div>
      </div>
    );
  }

  if (!activeAd) return null;

  const handleClick = () => {
    fetch(`/api/public/ads/${activeAd.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click', session_id: SESSION_ID }),
    }).catch(() => {});
  };

  const isExternalHref = Boolean(activeAd.target_url && /^https?:\/\//i.test(activeAd.target_url));
  const isInternalHref = Boolean(
    activeAd.target_url && activeAd.target_url.startsWith('/') && !activeAd.target_url.startsWith('//'),
  );
  const safeHref = isExternalHref || isInternalHref ? activeAd.target_url : '#';

  if (activeAd.ad_type === 'html' && activeAd.html_code) {
    const cleanHtml = DOMPurify.sanitize(activeAd.html_code, {
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'style'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    });
    return (
      <div className={`${sizingClass} ${className} overflow-hidden`} aria-label="বিজ্ঞাপন">
        <div className="text-[10px] text-neutral-500 mb-1 tracking-wide">বিজ্ঞাপন</div>
        <a
          href={safeHref}
          target={isExternalHref ? '_blank' : undefined}
          rel={isExternalHref ? 'noopener noreferrer sponsored' : 'sponsored'}
          onClick={handleClick}
          className="block border border-neutral-200 bg-neutral-50 overflow-hidden hover:opacity-95 transition-opacity"
        >
          <div
            className="text-sm text-neutral-900 break-words"
            dangerouslySetInnerHTML={{ __html: cleanHtml }}
          />
        </a>
      </div>
    );
  }

  if (!activeAd.image_url) return null;

  return (
    <div className={`${sizingClass} ${className} overflow-hidden`} aria-label="বিজ্ঞাপন">
      <div className="text-[10px] text-neutral-500 mb-1 tracking-wide">বিজ্ঞাপন</div>
      <a
        href={safeHref}
        target={isExternalHref ? '_blank' : undefined}
        rel={isExternalHref ? 'noopener noreferrer sponsored' : 'sponsored'}
        onClick={handleClick}
        className="block border border-neutral-200 bg-neutral-50 overflow-hidden hover:opacity-95 transition-opacity"
      >
        <img
          src={activeAd.image_url}
          alt={activeAd.title || 'বিজ্ঞাপন'}
          referrerPolicy="no-referrer"
          loading="lazy"
          className={getImageSizing(position)}
        />
      </a>
    </div>
  );
}
