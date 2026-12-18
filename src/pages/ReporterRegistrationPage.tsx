import { useState } from 'react';
import { CheckCircle2, ShieldCheck, UserPlus } from 'lucide-react';
import { useDocumentSEO } from '../lib/seo.ts';

interface ReporterRegistrationPageProps {
  onNavigate: (path: string) => void;
}

export function ReporterRegistrationPage({ onNavigate }: ReporterRegistrationPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [beatLocation, setBeatLocation] = useState('');
  const [experience, setExperience] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useDocumentSEO({
    title: 'প্রতিবেদক নিবন্ধন ও আবেদন | DDF NEWS',
    description:
      'DDF NEWS-এ জেলা ও উপজেলা প্রতিনিধি বা প্রতিবেদক হিসেবে যুক্ত হতে অনুমোদনের জন্য আবেদন করুন।',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/public/reporter-application', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          beat_location: beatLocation,
          experience,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ ok: false, text: data.error || 'আবেদন পাঠানো যায়নি।' });
      } else {
        setStatus({ ok: true, text: data.message });
        setFullName('');
        setEmail('');
        setPhone('');
        setBeatLocation('');
        setExperience('');
      }
    } catch {
      setStatus({ ok: false, text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="ddf-container py-8 sm:py-10">
      <div className="max-w-4xl mx-auto">
        <div className="border-t-2 border-red-700 pt-3 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950 flex items-center gap-2">
            <UserPlus className="w-7 h-7 text-red-700 shrink-0" />
            প্রতিবেদক নিবন্ধন ও আবেদন
          </h1>
          <p className="text-sm text-neutral-600 mt-1">
            সংবাদমাধ্যমের নিরাপত্তা ও মান নিয়ন্ত্রণের স্বার্থে অ্যাডমিন অনুমোদনের মাধ্যমেই প্রতিবেদক অ্যাকাউন্ট সক্রিয় করা হয়।
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-neutral-50 border border-neutral-200 p-5 space-y-3 text-sm text-neutral-700">
              <h2 className="font-bold text-neutral-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-700" />
                নিয়ন্ত্রিত প্রতিবেদক অনুমোদন প্রক্রিয়া
              </h2>
              <p className="leading-relaxed">
                DDF NEWS-এ অননুমোদিত সংবাদ প্রকাশ রোধ করতে সরাসরি উন্মুক্ত অ্যাকাউন্ট তৈরি বন্ধ রাখা হয়েছে।
              </p>
              <ul className="space-y-2 text-xs sm:text-sm list-disc pl-4">
                <li>নিচের ফর্মে আপনার এলাকা ও সাংবাদিকতার অভিজ্ঞতা জমা দিন।</li>
                <li>সম্পাদকীয় বোর্ড যাচাই শেষে অ্যাডমিন প্যানেল থেকে আপনার লগইন তৈরি করবে।</li>
                <li>অনুমোদনের পর আপনি প্রতিবেদক ডেস্ক (/reporter) থেকে সংবাদ পাঠাতে পারবেন।</li>
              </ul>
              <div className="pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="text-xs font-semibold text-red-700 hover:underline"
                >
                  ইতিমধ্যে অ্যাকাউন্ট আছে? লগইন করুন
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-neutral-200 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-neutral-950 mb-4">আবেদন ফর্ম</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    পূর্ণ নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    ইমেইল ঠিকানা *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="reporter@example.com"
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    মোবাইল নম্বর *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    কর্মস্থল / উপজেলা / জেলা *
                  </label>
                  <input
                    type="text"
                    required
                    value={beatLocation}
                    onChange={(e) => setBeatLocation(e.target.value)}
                    placeholder="যেমন: দেওয়ানগঞ্জ, জামালপুর"
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  সাংবাদিকতার অভিজ্ঞতা ও সংক্ষিপ্ত পরিচিতি *
                </label>
                <textarea
                  required
                  rows={4}
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="আপনার পূর্বে কাজের অভিজ্ঞতা, শিক্ষাগত যোগ্যতা এবং কোন এলাকার সংবাদ পাঠাতে আগ্রহী তা লিখুন..."
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>

              {status && (
                <div
                  className={`p-3 text-xs font-medium flex items-start gap-2 ${
                    status.ok
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {status.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                  <span>{status.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="bg-red-700 hover:bg-red-800 text-white px-6 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {submitting ? 'পাঠানো হচ্ছে...' : 'প্রতিবেদক আবেদন জমা দিন'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
