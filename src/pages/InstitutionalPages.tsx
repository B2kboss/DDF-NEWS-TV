import { useState } from 'react';
import DOMPurify from 'dompurify';
import { Mail, MapPin, Phone } from 'lucide-react';
import { usePortal } from '../context/PortalContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';

interface InstitutionalPageProps {
  page: 'about' | 'contact' | 'privacy' | 'terms' | 'editorial' | 'advertise';
  onNavigate: (path: string) => void;
}

export function InstitutionalPages({ page, onNavigate }: InstitutionalPageProps) {
  const { settings } = usePortal();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const metaMap = {
    about: { title: 'আমাদের সম্পর্কে | DDF NEWS', html: settings.about_html },
    contact: { title: 'যোগাযোগ করুন | DDF NEWS', html: '' },
    privacy: { title: 'গোপনীয়তা নীতি | DDF NEWS', html: settings.privacy_html },
    terms: { title: 'ব্যবহারের শর্তাবলী | DDF NEWS', html: settings.terms_html },
    editorial: { title: 'সম্পাদকীয় নীতিমালা | DDF NEWS', html: settings.editorial_policy_html },
    advertise: { title: 'বিজ্ঞাপন দিন | DDF NEWS', html: settings.advertise_html },
  }[page];

  useDocumentSEO({
    title: metaMap.title,
    description: settings.seo_default_description,
    googleVerification: settings.google_verification_code,
  });

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ ok: false, text: data.error || 'বার্তা পাঠানো যায়নি।' });
      } else {
        setStatus({ ok: true, text: data.message });
        setName('');
        setEmail('');
        setPhone('');
        setSubject('');
        setMessage('');
      }
    } catch {
      setStatus({ ok: false, text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setSubmitting(false);
    }
  };

  if (page === 'contact') {
    return (
      <main className="ddf-container py-8 sm:py-10">
        <div className="border-t-2 border-red-700 pt-3 mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950">যোগাযোগ করুন</h1>
          <p className="text-sm text-neutral-600 mt-1">
            সংবাদ সংক্রান্ত তথ্য, মতামত বা বিজ্ঞাপনের জন্য আমাদের বার্তাকক্ষে যোগাযোগ করুন।
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10">
          <div className="md:col-span-5 space-y-5 bg-neutral-50 border border-neutral-200 p-6">
            <h2 className="text-lg font-bold text-neutral-950">DDF NEWS কার্যালয়</h2>
            <div className="space-y-4 text-sm text-neutral-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <span>{settings.office_address}</span>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <span>{settings.contact_email}</span>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <span>{settings.contact_phone}</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="md:col-span-7 space-y-4 border border-neutral-200 p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">আপনার নাম *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">ইমেইল *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">ফোন নম্বর</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">বিষয় *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">বার্তা *</label>
              <textarea
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
            </button>
            {status && (
              <p className={`text-sm font-medium ${status.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                {status.text}
              </p>
            )}
          </form>
        </div>
      </main>
    );
  }

  const cleanHtml = DOMPurify.sanitize(metaMap.html || '', { USE_PROFILES: { html: true } });

  return (
    <main className="ddf-container py-8 sm:py-10">
      <div className="max-w-5xl mx-auto">
        {page === 'about' && (
          <div className="mb-8 aspect-video overflow-hidden bg-neutral-100 border border-neutral-200">
            <img
              src="/src/assets/images/ddf_newsroom_studio_1797520732257.jpg"
              alt="DDF NEWS বার্তাকক্ষ"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}
        {page === 'advertise' && (
          <div className="mb-8 aspect-video overflow-hidden bg-neutral-900 border border-neutral-200">
            <img
              src="/src/assets/images/ddf_editorial_backdrop_1797520731550.jpg"
              alt="DDF NEWS বিজ্ঞাপন সেবা"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div
          className="article-prose max-w-none"
          dangerouslySetInnerHTML={{ __html: cleanHtml }}
        />

      {page === 'advertise' && (
        <div className="mt-10 border-t border-neutral-200 pt-8">
          <h3 className="text-xl font-bold text-neutral-950 mb-4">উপলব্ধ বিজ্ঞাপন অবস্থানসমূহ</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm mb-6">
            {[
              ['হেডার ব্যানার (Header Banner – 728×90)', 'ডেস্কটপ হেডারের শীর্ষে প্রিমিয়াম ব্যানার'],
              ['হোমপেজ টপ (Homepage Top)', 'ব্রেকিং টিকারের নিচে প্রিমিয়াম ব্যানার'],
              ['হোমপেজ সাইডবার (Homepage Sidebar – 300×250)', 'সর্বাধিক পঠিত সংবাদের নিচে ডানদিকে'],
              ['সেকশনের মাঝে (Between News Sections)', 'হোমপেজের সংবাদ বিভাগের মাঝে প্রশস্ত ব্যানার'],
              ['সংবাদ শীর্ষ / মধ্য / নিচ (Article Top/Mid/Bottom)', 'প্রতিটি সংবাদ পাঠকের দৃষ্টির ভেতরে'],
              ['মোবাইল ব্যানার (Mobile Responsive Banner)', 'শুধুমাত্র মোবাইল ও ট্যাবলেট স্ক্রিনের জন্য'],
              ['ফুটার ব্যানার (Footer Banner)', 'সকল পেজের নিচে ফুটারের ওপরে'],
              ['Google AdSense প্রস্তুত', 'অ্যাডমিন প্যানেল থেকে Publisher ও Ad Unit ID কনফিগার করা যায়'],
            ].map(([title, desc]) => (
              <div key={title} className="border border-neutral-200 p-4 bg-neutral-50">
                <p className="font-bold text-neutral-950">{title}</p>
                <p className="text-xs text-neutral-600 mt-1">{desc}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold transition-colors"
          >
            বিজ্ঞাপনের জন্য যোগাযোগ করুন
          </button>
        </div>
      )}
      </div>
    </main>
  );
}
