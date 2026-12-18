import { useCallback, useEffect, useState } from 'react';
import { Bell, Edit3, ExternalLink, LogOut, PenSquare, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useDocumentSEO } from '../lib/seo.ts';
import { formatBanglaDateTime, toBengaliDigits } from '../lib/formatters.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { NewsEditorModal } from '../components/NewsEditorModal.tsx';
import type { NewsItem } from '../types/news.ts';

interface ReporterDashboardProps {
  onNavigate: (path: string) => void;
}

const STATUS_LABELS: Record<NewsItem['status'], { label: string; color: string }> = {
  published: { label: 'প্রকাশিত', color: 'text-emerald-700' },
  pending: { label: 'সম্পাদকের পর্যালোচনায়', color: 'text-amber-700' },
  draft: { label: 'খসড়া', color: 'text-neutral-600' },
  scheduled: { label: 'নির্ধারিত সময়', color: 'text-blue-700' },
  rejected: { label: 'সংশোধন/বাতিল', color: 'text-red-700' },
};

export function ReporterDashboard({ onNavigate }: ReporterDashboardProps) {
  const { user, reporter, notifications, authFetch, logout, markNotificationsRead } = useAuth();
  const [submissions, setSubmissions] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<NewsItem | null | undefined>(undefined);

  useDocumentSEO({
    title: 'প্রতিবেদক ডেস্ক | DDF NEWS',
    description: 'DDF NEWS প্রতিবেদকদের সংবাদ জমাদান ও ব্যবস্থাপনা প্যানেল।',
    noindex: true,
  });

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/newsroom/my-submissions');
      if (res.ok) {
        const data = await res.json();
        setSubmissions(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const handleDeleteDraft = async (id: number) => {
    const res = await authFetch(`/api/newsroom/news/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSubmissions((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;
  const publishedCount = submissions.filter((s) => s.status === 'published').length;
  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const draftCount = submissions.filter((s) => s.status === 'draft').length;

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="bg-white border-b border-neutral-200 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
          >
            <BrandLogo />
          </a>
          <span className="hidden sm:inline text-xs font-semibold text-neutral-500 border-l border-neutral-300 pl-4 whitespace-nowrap">
            প্রতিবেদক ডেস্ক
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setEditingItem(null)}
            className="inline-flex items-center gap-1.5 bg-red-700 hover:bg-red-800 text-white px-3 sm:px-4 py-2 text-xs font-semibold whitespace-nowrap min-h-[38px]"
          >
            <PenSquare className="w-4 h-4 shrink-0" />
            নতুন সংবাদ জমা দিন
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-3 py-2 border border-neutral-300 text-xs font-semibold hover:bg-neutral-100 whitespace-nowrap min-h-[38px]"
          >
            পোর্টাল দেখুন
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-neutral-700 hover:text-red-700 whitespace-nowrap min-h-[38px]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            লগআউট
          </button>
        </div>
      </header>

      <main className="ddf-container py-6 sm:py-8 space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">স্বাগতম, {user?.full_name}</h1>
            <p className="text-xs text-neutral-600 mt-0.5">
              {reporter?.designation || 'প্রতিবেদক'} · {reporter?.beat_location || 'বাংলাদেশ'}
            </p>
          </div>
          {['super_admin', 'admin', 'editor'].includes(user?.role || '') && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="text-xs font-semibold text-red-700 underline"
            >
              সম্পূর্ণ অ্যাডমিন প্যানেলে যান
            </button>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-neutral-200 p-4">
            <p className="text-xs text-neutral-500">মোট জমা দেওয়া সংবাদ</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">
              {toBengaliDigits(submissions.length)}
            </p>
          </div>
          <div className="bg-white border border-neutral-200 p-4">
            <p className="text-xs text-neutral-500">প্রকাশিত সংবাদ</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {toBengaliDigits(publishedCount)}
            </p>
          </div>
          <div className="bg-white border border-neutral-200 p-4">
            <p className="text-xs text-neutral-500">পর্যালোচনার অপেক্ষায়</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {toBengaliDigits(pendingCount)}
            </p>
          </div>
          <div className="bg-white border border-neutral-200 p-4">
            <p className="text-xs text-neutral-500">সংরক্ষিত খসড়া</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-neutral-700 mt-1">
              {toBengaliDigits(draftCount)}
            </p>
          </div>
        </div>

        {/* Editorial Notifications */}
        {notifications.length > 0 && (
          <div className="bg-white border border-neutral-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-neutral-950 inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-red-700" />
                সম্পাদকীয় বিজ্ঞপ্তি ({toBengaliDigits(unreadCount)} নতুন)
              </h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markNotificationsRead}
                  className="text-xs text-red-700 hover:underline"
                >
                  সব পঠিত হিসেবে চিহ্নিত করুন
                </button>
              )}
            </div>
            <div className="divide-y divide-neutral-200 text-xs">
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} className={`py-2 ${n.is_read === 0 ? 'font-semibold text-neutral-950' : 'text-neutral-600'}`}>
                  <span>{n.title}: </span>
                  <span>{n.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Submissions List (Responsive Mobile Cards + Desktop Table) */}
        <div className="bg-white border border-neutral-200">
          <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-neutral-950">আপনার জমাকৃত প্রতিবেদনসমূহ</h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-neutral-500">লোড হচ্ছে...</div>
          ) : submissions.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-neutral-600">আপনি এখনো কোনো সংবাদ জমা দেননি।</p>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="bg-red-700 text-white px-5 py-2.5 text-xs font-semibold hover:bg-red-800"
              >
                প্রথম প্রতিবেদন লিখুন
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-neutral-200">
                {submissions.map((item) => {
                  const st = STATUS_LABELS[item.status];
                  return (
                    <div key={item.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm text-neutral-950 leading-snug">
                          {item.title}
                        </h3>
                        <span className={`text-[11px] font-bold shrink-0 ${st.color}`}>
                          {st.label}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{item.category_name}</span>
                        <span>·</span>
                        <span>{item.location}</span>
                        <span>·</span>
                        <span className="tabular-nums">{toBengaliDigits(item.view_count)} পাঠক</span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-neutral-500">
                          {formatBanglaDateTime(item.updated_at || item.created_at)}
                        </span>
                        <div className="inline-flex items-center gap-2">
                          {item.status === 'published' ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/news/${encodeURIComponent(item.slug)}`)}
                              className="px-2.5 py-1 border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              দেখুন
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingItem(item)}
                              className="px-2.5 py-1 border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              সম্পাদনা
                            </button>
                          )}
                          {item.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDraft(item.id)}
                              className="p-1.5 text-neutral-500 hover:text-red-700"
                              title="খসড়া মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">শিরোনাম</th>
                      <th className="py-3 px-4 font-semibold">বিভাগ ও এলাকা</th>
                      <th className="py-3 px-4 font-semibold">অবস্থা</th>
                      <th className="py-3 px-4 font-semibold text-right">পাঠক</th>
                      <th className="py-3 px-4 font-semibold">তারিখ</th>
                      <th className="py-3 px-4 font-semibold text-right">কার্যক্রম</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {submissions.map((item) => {
                      const st = STATUS_LABELS[item.status];
                      return (
                        <tr key={item.id} className="hover:bg-neutral-50">
                          <td className="py-3 px-4 font-semibold text-neutral-900 max-w-md">
                            {item.title}
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-600 whitespace-nowrap">
                            {item.category_name} · {item.location}
                          </td>
                          <td className={`py-3 px-4 text-xs font-bold whitespace-nowrap ${st.color}`}>
                            {st.label}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {toBengaliDigits(item.view_count)}
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-500 whitespace-nowrap">
                            {formatBanglaDateTime(item.updated_at || item.created_at)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {item.status === 'published' ? (
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/news/${encodeURIComponent(item.slug)}`)}
                                  className="p-1.5 text-neutral-600 hover:text-red-700"
                                  title="প্রকাশিত সংবাদ দেখুন"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingItem(item)}
                                  className="p-1.5 text-neutral-600 hover:text-neutral-950"
                                  title="সম্পাদনা করুন"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              {item.status === 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDraft(item.id)}
                                  className="p-1.5 text-neutral-500 hover:text-red-700"
                                  title="খসড়া মুছুন"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>

      {editingItem !== undefined && (
        <NewsEditorModal
          article={editingItem}
          onClose={() => setEditingItem(undefined)}
          onSaved={() => {
            setEditingItem(undefined);
            loadSubmissions();
          }}
        />
      )}
    </div>
  );
}
