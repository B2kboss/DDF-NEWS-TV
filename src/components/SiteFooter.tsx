import { useState } from 'react';
import { Facebook, Globe, Instagram, Twitter, Youtube } from 'lucide-react';
import { usePortal } from '../context/PortalContext.tsx';
import { getParentCategories } from '../lib/formatters.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { AdSlot } from './AdSlot.tsx';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
}

function FooterSocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  if (key === 'facebook') return <Facebook className="w-4 h-4 shrink-0" />;
  if (key === 'youtube') return <Youtube className="w-4 h-4 shrink-0" />;
  if (key === 'instagram') return <Instagram className="w-4 h-4 shrink-0" />;
  if (key === 'twitter' || key === 'x') return <Twitter className="w-4 h-4 shrink-0" />;
  return <Globe className="w-4 h-4 shrink-0" />;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { settings, categories, socialLinks } = usePortal();
  const [email, setEmail] = useState('');
  const [subMessage, setSubMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubMessage(null);
    try {
      const res = await fetch('/api/public/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubMessage({ ok: false, text: data.error || 'সাবস্ক্রিপশন ব্যর্থ হয়েছে।' });
      } else {
        setSubMessage({ ok: true, text: data.message });
        setEmail('');
      }
    } catch {
      setSubMessage({ ok: false, text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setSubmitting(false);
    }
  };

  const parentCats = getParentCategories(categories);
  const jamalpurParent = parentCats.find((c) => c.slug === 'jamalpur');
  const jamalpurChildren = jamalpurParent
    ? categories.filter((c) => c.parent_id === jamalpurParent.id)
    : [];
  const nationalParent = parentCats.find((c) => c.slug === 'national');
  const nationalHighlights = nationalParent
    ? categories.filter((c) => c.parent_id === nationalParent.id).slice(0, 4)
    : [];
  const footerCategories = [...parentCats, ...jamalpurChildren, ...nationalHighlights].filter(
    (c, index, self) => self.findIndex((x) => x.id === c.id) === index,
  );

  return (
    <footer className="bg-neutral-950 text-neutral-300 mt-12 border-t-4 border-red-700">
      <div className="ddf-container pt-6">
        <AdSlot position="footer_banner" />
      </div>

      <div className="ddf-container py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
        {/* Brand & Editorial Contact */}
        <div className="min-w-0">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="inline-block mb-4">
            <BrandLogo inverted />
          </a>
          <p className="text-sm text-neutral-400 leading-relaxed mb-4">
            {settings.tagline}
          </p>
          <div className="text-xs sm:text-sm text-neutral-400 space-y-1.5 break-words">
            <p><strong className="text-neutral-200">সম্পাদক:</strong> {settings.editor_name}</p>
            <p><strong className="text-neutral-200">প্রকাশক:</strong> {settings.publisher_name}</p>
            <p><strong className="text-neutral-200">ঠিকানা:</strong> {settings.office_address}</p>
            <p><strong className="text-neutral-200">ইমেইল:</strong> {settings.contact_email}</p>
            <p><strong className="text-neutral-200">ফোন:</strong> {settings.contact_phone}</p>
          </div>
        </div>

        {/* Categories & Jamalpur Upazila Coverage */}
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white border-b border-neutral-800 pb-2 mb-4">
            সংবাদ বিভাগ ও জামালপুর
          </h3>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:text-sm">
            {footerCategories.map((c) => (
              <li key={c.id} className="min-w-0">
                <a
                  href={`/category/${c.slug}`}
                  onClick={(e) => handleLink(e, `/category/${c.slug}`)}
                  className={`block truncate hover:text-red-400 transition-colors ${
                    !c.parent_id ? 'text-white font-semibold' : 'text-neutral-300'
                  }`}
                >
                  {c.name_bn}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Institutional & Media Links */}
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white border-b border-neutral-800 pb-2 mb-4">
            প্রতিষ্ঠান ও গ্যালারি
          </h3>
          <ul className="grid grid-cols-2 sm:grid-cols-1 gap-x-3 gap-y-2 text-sm">
            <li><a href="/about" onClick={(e) => handleLink(e, '/about')} className="hover:text-red-400 transition-colors">আমাদের সম্পর্কে</a></li>
            <li><a href="/editorial-policy" onClick={(e) => handleLink(e, '/editorial-policy')} className="hover:text-red-400 transition-colors">সম্পাদকীয় নীতিমালা</a></li>
            <li><a href="/privacy-policy" onClick={(e) => handleLink(e, '/privacy-policy')} className="hover:text-red-400 transition-colors">গোপনীয়তা নীতি</a></li>
            <li><a href="/terms" onClick={(e) => handleLink(e, '/terms')} className="hover:text-red-400 transition-colors">ব্যবহারের শর্তাবলী</a></li>
            <li><a href="/advertise" onClick={(e) => handleLink(e, '/advertise')} className="hover:text-red-400 transition-colors">বিজ্ঞাপন দিন</a></li>
            <li><a href="/contact" onClick={(e) => handleLink(e, '/contact')} className="hover:text-red-400 transition-colors">যোগাযোগ করুন</a></li>
            <li><a href="/photo-gallery" onClick={(e) => handleLink(e, '/photo-gallery')} className="hover:text-red-400 transition-colors">ছবি গ্যালারি</a></li>
            <li><a href="/video-gallery" onClick={(e) => handleLink(e, '/video-gallery')} className="hover:text-red-400 transition-colors">ভিডিও গ্যালারি</a></li>
            <li><a href="/archive" onClick={(e) => handleLink(e, '/archive')} className="hover:text-red-400 transition-colors">সংবাদ আর্কাইভ</a></li>
          </ul>
        </div>

        {/* Newsletter & Social Media */}
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white border-b border-neutral-800 pb-2 mb-4">
            নিউজলেটার ও সোশ্যাল মিডিয়া
          </h3>
          <p className="text-xs sm:text-sm text-neutral-400 mb-3 leading-relaxed">
            প্রতিদিনের গুরুত্বপূর্ণ ও স্থানীয় সংবাদ সরাসরি ইনবক্সে পেতে সাবস্ক্রাইব করুন।
          </p>
          <form onSubmit={handleSubscribe} className="space-y-2 mb-5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="আপনার ইমেইল ঠিকানা"
              className="w-full bg-neutral-900 border border-neutral-700 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-red-600"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-red-700 hover:bg-red-800 text-white text-sm font-semibold py-2.5 px-4 transition-colors disabled:opacity-60"
            >
              {submitting ? 'অপেক্ষা করুন...' : 'সাবস্ক্রাইব করুন'}
            </button>
            {subMessage && (
              <p className={`text-xs ${subMessage.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                {subMessage.text}
              </p>
            )}
          </form>

          <div className="flex flex-wrap gap-2 text-xs">
            {socialLinks.map((s) => (
              <a
                key={s.id}
                href={s.url || '#'}
                target={s.url && s.url !== '#' ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 border border-neutral-800 hover:border-red-700 text-neutral-200 transition-colors"
              >
                <FooterSocialIcon platform={s.platform} />
                <span>{s.label}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-neutral-900 py-5 text-xs text-neutral-400">
        <div className="ddf-container flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p>© {new Date().getFullYear()} {settings.site_name || 'DDF NEWS'}। সর্বস্বত্ব সংরক্ষিত।</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-neutral-200">
              XML Sitemap
            </a>
            <a href="/reporter-registration" onClick={(e) => handleLink(e, '/reporter-registration')} className="hover:text-neutral-200">
              প্রতিবেদক আবেদন
            </a>
            <a href="/login" onClick={(e) => handleLink(e, '/login')} className="hover:text-neutral-200">
              নিউজরুম লগইন
            </a>
            <a href="/admin" onClick={(e) => handleLink(e, '/admin')} className="hover:text-neutral-200">
              অ্যাডমিন প্যানেল
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
