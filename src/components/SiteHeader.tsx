import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Facebook,
  Home,
  Instagram,
  LogIn,
  Menu,
  PlayCircle,
  Search,
  ShieldCheck,
  Twitter,
  X,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import { formatBanglaDateHeader, getParentCategories } from '../lib/formatters.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { AdSlot } from './AdSlot.tsx';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

function SocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  if (key === 'facebook') return <Facebook className="w-3.5 h-3.5" />;
  if (key === 'youtube') return <Youtube className="w-3.5 h-3.5" />;
  if (key === 'instagram') return <Instagram className="w-3.5 h-3.5" />;
  if (key === 'twitter' || key === 'x') return <Twitter className="w-3.5 h-3.5" />;
  return null;
}

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const { user } = useAuth();
  const { categories, breakingNews, socialLinks } = usePortal();
  const headerRef = useRef<HTMLElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileParent, setExpandedMobileParent] = useState<number | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<number | null>(null);
  const [mobileStripCatId, setMobileStripCatId] = useState<number | null>(null);
  const [allCatsOpen, setAllCatsOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tickerIndex, setTickerIndex] = useState(0);

  const activeCategories = categories.filter((c) => Number(c.is_active ?? 1) === 1);
  const parentCategories = getParentCategories(activeCategories);
  const primaryNavCategories = parentCategories.slice(0, 6);

  const getSubcategories = (parentId: number) =>
    activeCategories
      .filter((c) => Number(c.parent_id) === Number(parentId))
      .sort(
        (a, b) =>
          Number(a.display_order ?? 0) - Number(b.display_order ?? 0) ||
          Number(a.id) - Number(b.id),
      );

  const clearHoverCloseTimer = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const handleDesktopCatEnter = (catId: number, hasChildren: boolean) => {
    clearHoverCloseTimer();
    setAllCatsOpen(false);
    setOpenDropdownId(hasChildren ? catId : null);
  };

  const handleDesktopNavLeave = () => {
    clearHoverCloseTimer();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setOpenDropdownId(null);
      hoverCloseTimerRef.current = null;
    }, 120);
  };

  const activeMobileStripParent =
    mobileStripCatId !== null
      ? primaryNavCategories.find((c) => Number(c.id) === Number(mobileStripCatId)) || null
      : null;
  const activeMobileStripChildren = activeMobileStripParent
    ? getSubcategories(activeMobileStripParent.id)
    : [];

  useEffect(() => {
    if (breakingNews.length <= 1) return;
    const timer = window.setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % breakingNews.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [breakingNews.length]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        clearHoverCloseTimer();
        setOpenDropdownId(null);
        setMobileStripCatId(null);
        setAllCatsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearHoverCloseTimer();
        setOpenDropdownId(null);
        setMobileStripCatId(null);
        setAllCatsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearHoverCloseTimer();
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isCategoryActive = (parentCat: (typeof categories)[number]) => {
    const parentPath = `/category/${parentCat.slug}`;
    if (currentPath === parentPath) return true;
    return activeCategories.some(
      (child) =>
        Number(child.parent_id) === Number(parentCat.id) &&
        currentPath === `/category/${child.slug}`,
    );
  };

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    clearHoverCloseTimer();
    setMobileMenuOpen(false);
    setAllCatsOpen(false);
    setOpenDropdownId(null);
    setMobileStripCatId(null);
    onNavigate(path);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
    onNavigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const dashboardPath = user ? (user.role === 'reporter' ? '/reporter' : '/admin') : '/login';
  const dashboardLabel = user
    ? user.role === 'reporter'
      ? 'প্রতিবেদক ডেস্ক'
      : 'ড্যাশবোর্ড'
    : 'লগইন';

  const activeSocials = socialLinks.filter((s) => s.url && s.url !== '#');
  const displaySocials = activeSocials.length > 0 ? activeSocials : socialLinks;

  const activeTicker =
    breakingNews.length > 0 ? breakingNews[tickerIndex % breakingNews.length] : null;

  return (
    <>
      {/* 1. Top Utility Bar (Desktop & Mobile slim strip) */}
      <div className="bg-neutral-950 text-neutral-200 text-xs border-b border-neutral-800">
        <div className="ddf-container py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate font-medium text-neutral-200">
              {formatBanglaDateHeader()}
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-4 text-neutral-300">
              <a
                href="/advertise"
                onClick={(e) => handleLink(e, '/advertise')}
                className="hover:text-white transition-colors whitespace-nowrap"
              >
                বিজ্ঞাপন দিন
              </a>
              <a
                href="/contact"
                onClick={(e) => handleLink(e, '/contact')}
                className="hover:text-white transition-colors whitespace-nowrap"
              >
                যোগাযোগ
              </a>
              <a
                href="/about"
                onClick={(e) => handleLink(e, '/about')}
                className="hover:text-white transition-colors whitespace-nowrap"
              >
                আমাদের সম্পর্কে
              </a>
            </div>

            {displaySocials.length > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 border-l border-neutral-800 pl-3">
                {displaySocials.slice(0, 4).map((s) => (
                  <a
                    key={s.id}
                    href={s.url || '#'}
                    target={s.url && s.url !== '#' ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="w-6 h-6 bg-neutral-800 hover:bg-red-700 text-white inline-flex items-center justify-center transition-colors"
                  >
                    <SocialIcon platform={s.platform} />
                  </a>
                ))}
              </div>
            )}

            <a
              href={dashboardPath}
              onClick={(e) => handleLink(e, dashboardPath)}
              className="lg:hidden inline-flex items-center gap-1 text-red-400 hover:text-white font-semibold whitespace-nowrap"
            >
              {user ? <ShieldCheck className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              {dashboardLabel}
            </a>
          </div>
        </div>
      </div>

      {/* 2. Desktop Masthead: Logo + 728x90 Banner + Search & Login */}
      <div className="hidden lg:block bg-white border-b border-neutral-200">
        <div className="ddf-container py-3 flex items-center justify-between gap-4 xl:gap-6">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="shrink-0">
            <BrandLogo />
          </a>

          <div className="flex-1 min-w-0 flex justify-center">
            <AdSlot position="header_banner" className="my-0" />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form onSubmit={handleSearchSubmit} className="flex items-stretch">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="খুঁজুন..."
                aria-label="খবর খুঁজুন"
                className="w-40 xl:w-52 border border-neutral-300 border-r-0 px-3 py-2 text-sm text-neutral-950 bg-neutral-50 focus:bg-white focus:outline-none focus:border-red-700"
              />
              <button
                type="submit"
                aria-label="অনুসন্ধান"
                className="bg-red-700 hover:bg-red-800 text-white px-3.5 flex items-center justify-center transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            <a
              href={dashboardPath}
              onClick={(e) => handleLink(e, dashboardPath)}
              className="inline-flex items-center gap-1.5 bg-neutral-950 hover:bg-red-700 text-white px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {user ? <ShieldCheck className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              {dashboardLabel}
            </a>
          </div>
        </div>
      </div>

      {/* 3. Sticky Navigation Wrapper (Compact on mobile <=15% viewport height) */}
      <header ref={headerRef} className="sticky top-0 z-40 shadow-sm">
        {/* Mobile/Tablet Masthead */}
        <div className="lg:hidden bg-white border-b border-neutral-200">
          <div className="ddf-container h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((v) => !v);
                setMobileSearchOpen(false);
              }}
              aria-label={mobileMenuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileMenuOpen}
              className="-ml-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-neutral-950 hover:bg-neutral-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <a href="/" onClick={(e) => handleLink(e, '/')} className="shrink-0">
              <BrandLogo />
            </a>

            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((v) => !v);
                setMobileMenuOpen(false);
              }}
              aria-label="খবর খুঁজুন"
              aria-expanded={mobileSearchOpen}
              className="-mr-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-neutral-950 hover:bg-neutral-100"
            >
              {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Red Scrollable Category Strip */}
        <nav
          aria-label="মোবাইল সংবাদ বিভাগ"
          className="lg:hidden bg-red-700 text-white border-b border-red-800 relative"
        >
          <div className="ddf-container flex items-center gap-3 overflow-x-auto no-scrollbar py-2 text-[13px] font-semibold">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                currentPath === '/' ? 'border-white text-white' : 'border-transparent text-red-100'
              }`}
            >
              প্রচ্ছদ
            </a>
            {primaryNavCategories.map((cat) => {
              const path = `/category/${cat.slug}`;
              const active = isCategoryActive(cat);
              const children = getSubcategories(cat.id);
              const hasChildren = children.length > 0;
              const isOpen = Number(mobileStripCatId) === Number(cat.id);
              return (
                <div key={cat.id} className="inline-flex items-center shrink-0">
                  <a
                    href={path}
                    onClick={(e) => handleLink(e, path)}
                    className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                      active || isOpen ? 'border-white text-white' : 'border-transparent text-red-50'
                    }`}
                  >
                    {cat.name_bn}
                  </a>
                  {hasChildren && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMobileMenuOpen(false);
                        setMobileSearchOpen(false);
                        setMobileStripCatId(isOpen ? null : cat.id);
                      }}
                      aria-label={`${cat.name_bn} সাব-ক্যাটাগরি মেনু`}
                      aria-expanded={isOpen}
                      className="ml-0.5 -mr-1 p-1 text-red-100 hover:text-white inline-flex items-center justify-center shrink-0"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>
              );
            })}
            <a
              href="/archive"
              onClick={(e) => handleLink(e, '/archive')}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                currentPath === '/archive'
                  ? 'border-white text-white'
                  : 'border-transparent text-red-50'
              }`}
            >
              আর্কাইভ
            </a>
          </div>

          {activeMobileStripParent && activeMobileStripChildren.length > 0 && (
            <div className="bg-white text-neutral-900 border-b border-neutral-200 shadow-xl">
              <div className="ddf-container py-2">
                <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-neutral-200">
                  <a
                    href={`/category/${activeMobileStripParent.slug}`}
                    onClick={(e) => handleLink(e, `/category/${activeMobileStripParent.slug}`)}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700 hover:underline py-1"
                  >
                    <span>সব {activeMobileStripParent.name_bn} সংবাদ</span>
                    <ChevronRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setMobileStripCatId(null)}
                    aria-label="মেনু বন্ধ করুন"
                    className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ul role="menu" className="flex flex-col divide-y divide-neutral-100 max-h-[60vh] overflow-y-auto">
                  {activeMobileStripChildren.map((child) => {
                    const isChildActive = currentPath === `/category/${child.slug}`;
                    return (
                      <li key={child.id}>
                        <a
                          role="menuitem"
                          href={`/category/${child.slug}`}
                          onClick={(e) => handleLink(e, `/category/${child.slug}`)}
                          className={`flex items-center justify-between px-3 py-2.5 text-sm font-medium border-l-2 transition-colors ${
                            isChildActive
                              ? 'bg-red-50 border-l-red-700 text-red-700 font-semibold'
                              : 'border-l-transparent text-neutral-800 hover:bg-red-50 hover:border-l-red-700 hover:text-red-700'
                          }`}
                        >
                          <span>{child.name_bn}</span>
                          <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </nav>

        {/* Desktop Red & Black Broadcast Navigation Bar */}
        <nav
          aria-label="প্রধান নেভিগেশন"
          className="hidden lg:block bg-neutral-950 text-white border-b-2 border-red-700"
          onMouseLeave={handleDesktopNavLeave}
        >
          <div className="ddf-container flex items-center justify-between gap-2">
            <div className="flex items-center min-w-0">
              <a
                href="/"
                onClick={(e) => handleLink(e, '/')}
                aria-label="প্রচ্ছদ"
                className={`px-3.5 py-2.5 inline-flex items-center gap-1.5 font-semibold text-sm transition-colors shrink-0 ${
                  currentPath === '/' ? 'bg-red-700 text-white' : 'bg-red-700/90 hover:bg-red-700 text-white'
                }`}
              >
                <Home className="w-4 h-4" />
                <span className="sr-only">প্রচ্ছদ</span>
              </a>

              {primaryNavCategories.map((cat) => {
                const path = `/category/${cat.slug}`;
                const active = isCategoryActive(cat);
                const children = getSubcategories(cat.id);
                const hasChildren = children.length > 0;
                const isOpen = hasChildren && Number(openDropdownId) === Number(cat.id);

                return (
                  <div
                    key={cat.id}
                    className={`relative inline-flex items-center transition-colors ${
                      active || isOpen
                        ? 'bg-red-700 text-white'
                        : 'text-neutral-100 hover:bg-red-700 hover:text-white'
                    }`}
                    onMouseEnter={() => handleDesktopCatEnter(cat.id, hasChildren)}
                    onMouseLeave={handleDesktopNavLeave}
                  >
                    <a
                      href={path}
                      onClick={(e) => handleLink(e, path)}
                      onFocus={() => handleDesktopCatEnter(cat.id, hasChildren)}
                      aria-haspopup={hasChildren ? 'menu' : undefined}
                      aria-expanded={hasChildren ? isOpen : undefined}
                      className="inline-flex items-center gap-1.5 px-3 xl:px-4 py-2.5 text-[13px] xl:text-sm font-semibold whitespace-nowrap"
                    >
                      <span>{cat.name_bn}</span>
                      {hasChildren && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 opacity-100' : 'opacity-80'
                          }`}
                        />
                      )}
                    </a>

                    {hasChildren && (
                      <div
                        role="menu"
                        aria-hidden={!isOpen}
                        onMouseEnter={clearHoverCloseTimer}
                        className={`absolute left-0 top-full min-w-[235px] max-h-[70vh] overflow-y-auto bg-white text-neutral-900 border border-neutral-200 border-t-2 border-t-red-700 shadow-xl z-50 transition-all duration-200 ease-out origin-top ${
                          isOpen
                            ? 'opacity-100 translate-y-0 visible pointer-events-auto'
                            : 'opacity-0 -translate-y-1 invisible pointer-events-none'
                        }`}
                      >
                        <a
                          role="menuitem"
                          tabIndex={isOpen ? 0 : -1}
                          href={path}
                          onClick={(e) => handleLink(e, path)}
                          className="flex items-center justify-between px-4 py-2.5 text-xs font-bold text-red-700 bg-neutral-50 border-b border-neutral-200 hover:bg-red-50 transition-colors"
                        >
                          <span>সব {cat.name_bn} সংবাদ</span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        </a>
                        <ul className="flex flex-col divide-y divide-neutral-100">
                          {children.map((child) => {
                            const isChildActive = currentPath === `/category/${child.slug}`;
                            return (
                              <li key={child.id}>
                                <a
                                  role="menuitem"
                                  tabIndex={isOpen ? 0 : -1}
                                  href={`/category/${child.slug}`}
                                  onClick={(e) => handleLink(e, `/category/${child.slug}`)}
                                  className={`flex items-center justify-between px-4 py-2.5 text-sm font-medium border-l-2 transition-colors ${
                                    isChildActive
                                      ? 'bg-red-50 border-l-red-700 text-red-700 font-semibold'
                                      : 'border-l-transparent hover:bg-red-50 hover:border-l-red-700 hover:text-red-700'
                                  }`}
                                >
                                  <span>{child.name_bn}</span>
                                  <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setAllCatsOpen((v) => !v)}
                aria-expanded={allCatsOpen}
                className="inline-flex items-center gap-1 px-3 py-2.5 text-[13px] xl:text-sm font-semibold text-neutral-200 hover:bg-neutral-800 whitespace-nowrap transition-colors"
              >
                সকল বিভাগ
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${allCatsOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {/* Right Broadcast Shortcuts: সর্বশেষ, ছবি, ভিডিও */}
            <div className="flex items-center gap-1 shrink-0 py-1">
              <a
                href="/archive"
                onClick={(e) => handleLink(e, '/archive')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap ${
                  currentPath === '/archive'
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-800 hover:bg-red-700 text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                সর্বশেষ
              </a>
              <a
                href="/photo-gallery"
                onClick={(e) => handleLink(e, '/photo-gallery')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap ${
                  currentPath === '/photo-gallery' || currentPath === '/gallery'
                    ? 'bg-white text-neutral-950'
                    : 'bg-red-700 hover:bg-red-600 text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                ছবি
              </a>
              <a
                href="/video-gallery"
                onClick={(e) => handleLink(e, '/video-gallery')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap ${
                  currentPath === '/video-gallery'
                    ? 'bg-white text-neutral-950'
                    : 'bg-red-700 hover:bg-red-600 text-white'
                }`}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                ভিডিও
              </a>
            </div>
          </div>
        </nav>

        {/* All Categories Mega Bar (Desktop) */}
        {allCatsOpen && (
          <div className="hidden lg:block border-b border-neutral-200 bg-neutral-50 py-6 shadow-md">
            <div className="ddf-container">
              <div className="grid grid-cols-5 gap-6 text-sm">
                {parentCategories.map((parent) => {
                  const children = getSubcategories(parent.id);
                  return (
                    <div key={parent.id} className="space-y-2.5 min-w-0">
                      <a
                        href={`/category/${parent.slug}`}
                        onClick={(e) => handleLink(e, `/category/${parent.slug}`)}
                        className="block pb-1.5 border-b-2 border-red-700 font-bold text-neutral-950 hover:text-red-700 transition-colors"
                      >
                        {parent.name_bn}
                      </a>
                      <ul className="space-y-1.5">
                        {children.map((child) => (
                          <li key={child.id}>
                            <a
                              href={`/category/${child.slug}`}
                              onClick={(e) => handleLink(e, `/category/${child.slug}`)}
                              className="block text-xs font-medium text-neutral-700 hover:text-red-700 transition-colors py-0.5"
                            >
                              {child.name_bn}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 pt-4 border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-600">
                <div className="flex items-center gap-5">
                  <a
                    href="/photo-gallery"
                    onClick={(e) => handleLink(e, '/photo-gallery')}
                    className="font-semibold text-neutral-900 hover:text-red-700"
                  >
                    ছবি গ্যালারি
                  </a>
                  <a
                    href="/video-gallery"
                    onClick={(e) => handleLink(e, '/video-gallery')}
                    className="font-semibold text-neutral-900 hover:text-red-700"
                  >
                    ভিডিও গ্যালারি
                  </a>
                  <a
                    href="/archive"
                    onClick={(e) => handleLink(e, '/archive')}
                    className="font-semibold text-neutral-900 hover:text-red-700"
                  >
                    তারিখভিত্তিক সংবাদ আর্কাইভ
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setAllCatsOpen(false)}
                  className="text-neutral-700 hover:text-neutral-950 font-semibold"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Expandable Search Bar */}
        {mobileSearchOpen && (
          <div className="lg:hidden border-b border-neutral-200 bg-neutral-50 py-3">
            <div className="ddf-container">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="শিরোনাম বা এলাকা লিখে খুঁজুন..."
                  className="flex-1 min-w-0 bg-white border border-neutral-300 px-3 py-2 text-sm text-neutral-950 focus:outline-none focus:border-red-700"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-700 text-white text-sm font-semibold hover:bg-red-800 whitespace-nowrap shrink-0"
                >
                  খুঁজুন
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Mobile Hamburger Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-neutral-200 bg-white max-h-[calc(100vh-6rem)] overflow-y-auto shadow-xl">
            <div className="ddf-container py-4 space-y-4">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="খবর খুঁজুন..."
                  className="flex-1 min-w-0 bg-neutral-50 border border-neutral-300 px-3 py-2 text-sm text-neutral-950 focus:outline-none focus:border-red-700"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-700 text-white text-sm font-semibold shrink-0"
                >
                  খুঁজুন
                </button>
              </form>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href="/"
                  onClick={(e) => handleLink(e, '/')}
                  className="px-3 py-2.5 text-sm font-bold text-neutral-950 bg-neutral-100 hover:bg-neutral-200 min-h-[44px] flex items-center"
                >
                  প্রচ্ছদ
                </a>
                <a
                  href="/archive"
                  onClick={(e) => handleLink(e, '/archive')}
                  className="px-3 py-2.5 text-sm font-semibold text-neutral-900 bg-neutral-50 hover:bg-neutral-100 min-h-[44px] flex items-center"
                >
                  সর্বশেষ আর্কাইভ
                </a>
                <a
                  href="/photo-gallery"
                  onClick={(e) => handleLink(e, '/photo-gallery')}
                  className="px-3 py-2.5 text-sm font-semibold text-neutral-900 bg-neutral-50 hover:bg-neutral-100 min-h-[44px] flex items-center"
                >
                  ছবি গ্যালারি
                </a>
                <a
                  href="/video-gallery"
                  onClick={(e) => handleLink(e, '/video-gallery')}
                  className="px-3 py-2.5 text-sm font-semibold text-neutral-900 bg-neutral-50 hover:bg-neutral-100 min-h-[44px] flex items-center"
                >
                  ভিডিও সংবাদ
                </a>
              </div>

              <div className="divide-y divide-neutral-200 border border-neutral-200">
                {parentCategories.map((parent) => {
                  const children = getSubcategories(parent.id);
                  const isOpen =
                    expandedMobileParent === parent.id ||
                    (parent.slug === 'jamalpur' && expandedMobileParent === null);
                  return (
                    <div key={parent.id} className="bg-white">
                      <div className="flex items-center justify-between">
                        <a
                          href={`/category/${parent.slug}`}
                          onClick={(e) => handleLink(e, `/category/${parent.slug}`)}
                          className="flex-1 px-3.5 py-3 text-sm font-bold text-neutral-950 hover:text-red-700"
                        >
                          {parent.name_bn}
                        </a>
                        {children.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedMobileParent(isOpen ? -1 : parent.id)}
                            aria-label={`${parent.name_bn} উপ-বিভাগ`}
                            className="px-3.5 py-3 text-neutral-600 hover:text-red-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                            />
                          </button>
                        )}
                      </div>
                      {isOpen && children.length > 0 && (
                        <ul className="flex flex-col divide-y divide-neutral-200/80 bg-neutral-50 border-t border-neutral-200">
                          {children.map((child) => {
                            const isChildActive = currentPath === `/category/${child.slug}`;
                            return (
                              <li key={child.id}>
                                <a
                                  href={`/category/${child.slug}`}
                                  onClick={(e) => handleLink(e, `/category/${child.slug}`)}
                                  className={`flex items-center justify-between pl-6 pr-4 py-2.5 text-sm font-medium border-l-2 transition-colors ${
                                    isChildActive
                                      ? 'bg-red-50 border-l-red-700 text-red-700 font-semibold'
                                      : 'border-l-transparent text-neutral-800 hover:bg-white hover:border-l-red-700 hover:text-red-700'
                                  }`}
                                >
                                  <span>{child.name_bn}</span>
                                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-neutral-200 pt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-neutral-700">
                <a href="/login" onClick={(e) => handleLink(e, '/login')} className="py-1 font-semibold text-red-700">
                  {dashboardLabel}
                </a>
                <a href="/reporter-registration" onClick={(e) => handleLink(e, '/reporter-registration')} className="py-1 hover:text-red-700">
                  প্রতিবেদক নিবন্ধন
                </a>
                <a href="/advertise" onClick={(e) => handleLink(e, '/advertise')} className="py-1 hover:text-red-700">
                  বিজ্ঞাপন দিন
                </a>
                <a href="/about" onClick={(e) => handleLink(e, '/about')} className="py-1 hover:text-red-700">
                  আমাদের সম্পর্কে
                </a>
                <a href="/contact" onClick={(e) => handleLink(e, '/contact')} className="py-1 hover:text-red-700">
                  যোগাযোগ
                </a>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* 4. Breaking News Ticker Bar (Admin Controlled) */}
      {breakingNews.length > 0 && activeTicker && (
        <div className="bg-neutral-100 border-b border-neutral-200">
          <div className="ddf-container flex items-center h-10 gap-2 sm:gap-3">
            <span className="bg-red-700 text-white text-xs font-bold px-2.5 sm:px-3 py-1 shrink-0 tracking-wide whitespace-nowrap">
              ব্রেকিং নিউজ
            </span>

            {/* Single-headline smooth switcher on mobile, marquee on md+ */}
            <div className="flex-1 min-w-0 overflow-hidden">
              <div className="md:hidden truncate text-xs font-semibold text-neutral-900">
                <a
                  href={
                    activeTicker.news_slug
                      ? `/news/${encodeURIComponent(activeTicker.news_slug)}`
                      : activeTicker.external_url || '#'
                  }
                  onClick={(e) => {
                    if (activeTicker.news_slug) {
                      e.preventDefault();
                      onNavigate(`/news/${encodeURIComponent(activeTicker.news_slug)}`);
                    }
                  }}
                  className="hover:text-red-700 transition-colors"
                >
                  {activeTicker.headline}
                </a>
              </div>

              <div className="hidden md:block overflow-hidden">
                <div className="ticker-track flex items-center gap-8 text-sm font-medium text-neutral-900">
                  {[...breakingNews, ...breakingNews].map((bn, idx) => (
                    <a
                      key={`${bn.id}-${idx}`}
                      href={bn.news_slug ? `/news/${encodeURIComponent(bn.news_slug)}` : bn.external_url || '#'}
                      onClick={(e) => {
                        if (bn.news_slug) {
                          e.preventDefault();
                          onNavigate(`/news/${encodeURIComponent(bn.news_slug)}`);
                        }
                      }}
                      className="whitespace-nowrap hover:text-red-700 transition-colors inline-flex items-center gap-3"
                    >
                      <span>{bn.headline}</span>
                      <span className="text-red-700 font-bold" aria-hidden="true">/</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {breakingNews.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="পূর্ববর্তী ব্রেকিং নিউজ"
                  onClick={() =>
                    setTickerIndex((prev) => (prev - 1 + breakingNews.length) % breakingNews.length)
                  }
                  className="w-7 h-7 border border-neutral-300 bg-white hover:bg-neutral-950 hover:text-white inline-flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="পরবর্তী ব্রেকিং নিউজ"
                  onClick={() => setTickerIndex((prev) => (prev + 1) % breakingNews.length)}
                  className="w-7 h-7 border border-neutral-300 bg-white hover:bg-neutral-950 hover:text-white inline-flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
