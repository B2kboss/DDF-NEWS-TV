import { useState } from 'react';
import { Lock, ShieldAlert, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

interface NewsroomAuthGateProps {
  area: 'admin' | 'reporter';
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export function NewsroomAuthGate({ area, onNavigate, children }: NewsroomAuthGateProps) {
  const {
    user,
    loading,
    needsSetup,
    hasEnvAdminPasscode,
    login,
    bootstrapSuperAdmin,
    passcodeLogin,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'password' | 'passcode'>('password');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-neutral-600">
        যাচাই করা হচ্ছে...
      </div>
    );
  }

  if (user) {
    const isAdminAreaAllowed = ['super_admin', 'admin', 'editor'].includes(user.role);
    if (area === 'admin' && !isAdminAreaAllowed) {
      return (
        <div className="max-w-lg mx-4 sm:mx-auto my-12 sm:my-16 border border-neutral-200 bg-white p-5 sm:p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-red-700 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-neutral-950 mb-2">
            অ্যাডমিন প্যানেলে প্রবেশের অনুমতি নেই
          </h1>
          <p className="text-sm text-neutral-600 mb-6">
            আপনার বর্তমান ভূমিকা ({user.role}) শুধুমাত্র প্রতিবেদক ডেস্কের জন্য নির্ধারিত।
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/reporter')}
              className="bg-red-700 text-white px-5 py-2 text-sm font-semibold hover:bg-red-800"
            >
              প্রতিবেদক ডেস্কে যান
            </button>
            <button
              type="button"
              onClick={logout}
              className="border border-neutral-300 px-5 py-2 text-sm font-semibold hover:bg-neutral-100"
            >
              লগআউট
            </button>
          </div>
        </div>
      );
    }
    return <>{children}</>;
  }

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await bootstrapSuperAdmin(email, fullName, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সেটআপ ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'passcode') {
        await passcodeLogin(passcode);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লগইন ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-neutral-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-neutral-200 p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-4 mb-6">
          <BrandLogo />
          <span className="text-xs font-semibold text-neutral-500">
            {area === 'admin' ? 'অ্যাডমিন প্যানেল' : 'প্রতিবেদক ডেস্ক'}
          </span>
        </div>

        {needsSetup && mode !== 'passcode' ? (
          <form onSubmit={handleBootstrap} className="space-y-4">
            <div className="bg-red-50 border border-red-200 p-3 text-xs text-red-900">
              <p className="font-bold flex items-center gap-1.5 mb-1">
                <UserPlus className="w-4 h-4" />
                প্রথমবার সুপার অ্যাডমিন সেটআপ
              </p>
              <p>
                এটি প্রথম সেটআপ। আপনার সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন। একবার তৈরি হয়ে গেলে এই ফর্মটি স্বয়ংক্রিয়ভাবে বন্ধ হয়ে যাবে।
              </p>
            </div>
            {hasEnvAdminPasscode && area === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('passcode');
                }}
                className="w-full border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-neutral-900 py-2 text-xs font-semibold transition-colors"
              >
                অথবা অ্যাডমিন পাসকোড দিয়ে সরাসরি প্রবেশ করুন →
              </button>
            )}
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">পূর্ণ নাম *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="যেমন: প্রধান সম্পাদক"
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
                placeholder="admin@ddfnews.com"
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
              />
            </div>
            {error && <p className="text-xs font-medium text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-red-700 hover:bg-red-800 text-white py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? 'তৈরি হচ্ছে...' : 'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <h1 className="text-xl font-bold text-neutral-950 flex items-center gap-2">
              <Lock className="w-5 h-5 text-red-700" />
              {area === 'admin' ? 'সম্পাদক ও অ্যাডমিন লগইন' : 'প্রতিবেদক লগইন'}
            </h1>

            {hasEnvAdminPasscode && area === 'admin' && (
              <div className="grid grid-cols-2 bg-neutral-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className={`py-1.5 ${mode === 'password' ? 'bg-white text-neutral-950' : 'text-neutral-600'}`}
                >
                  ইমেইল ও পাসওয়ার্ড
                </button>
                <button
                  type="button"
                  onClick={() => setMode('passcode')}
                  className={`py-1.5 ${mode === 'passcode' ? 'bg-white text-neutral-950' : 'text-neutral-600'}`}
                >
                  অ্যাডমিন পাসকোড
                </button>
              </div>
            )}

            {mode === 'passcode' ? (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  সার্ভার অ্যাডমিন পাসকোড *
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                />
              </div>
            ) : (
              <>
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
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">পাসওয়ার্ড *</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:border-red-700"
                  />
                </div>
              </>
            )}

            {error && <p className="text-xs font-medium text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-red-700 hover:bg-red-800 text-white py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? 'লগইন হচ্ছে...' : 'প্রবেশ করুন'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="hover:text-red-700 underline"
          >
            পোর্টালে ফিরে যান
          </button>
          <button
            type="button"
            onClick={() => onNavigate(area === 'admin' ? '/reporter' : '/admin')}
            className="hover:text-red-700"
          >
            {area === 'admin' ? 'প্রতিবেদক ডেস্ক ->' : 'অ্যাডমিন প্যানেল ->'}
          </button>
        </div>
      </div>
    </div>
  );
}
