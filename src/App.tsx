import { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext.tsx';
import { PortalProvider } from './context/PortalContext.tsx';
import { SiteHeader } from './components/SiteHeader.tsx';
import { SiteFooter } from './components/SiteFooter.tsx';
import { NewsroomAuthGate } from './components/NewsroomAuthGate.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ArticleDetailPage } from './pages/ArticleDetailPage.tsx';
import { CategoryArchivePage } from './pages/CategoryArchivePage.tsx';
import { InstitutionalPages } from './pages/InstitutionalPages.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { ReporterRegistrationPage } from './pages/ReporterRegistrationPage.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { ReporterDashboard } from './pages/ReporterDashboard.tsx';

function PortalRouter() {
  const [locationState, setLocationState] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const onPop = () => {
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url.pathname + url.search);
    setLocationState({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0 });
  };

  const { pathname, search } = locationState;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <NewsroomAuthGate area="admin" onNavigate={navigate}>
        <AdminDashboard onNavigate={navigate} />
      </NewsroomAuthGate>
    );
  }

  if (pathname === '/reporter' || pathname.startsWith('/reporter/')) {
    return (
      <NewsroomAuthGate area="reporter" onNavigate={navigate}>
        <ReporterDashboard onNavigate={navigate} />
      </NewsroomAuthGate>
    );
  }

  let pageNode: React.ReactNode;

  if (pathname === '/' || pathname === '') {
    pageNode = <HomePage onNavigate={navigate} />;
  } else if (pathname.startsWith('/news/')) {
    const slug = pathname.slice('/news/'.length);
    pageNode = <ArticleDetailPage slug={slug} onNavigate={navigate} />;
  } else if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.slice('/category/'.length));
    pageNode = <CategoryArchivePage mode="category" categorySlug={slug} onNavigate={navigate} />;
  } else if (pathname === '/search') {
    const q = new URLSearchParams(search).get('q') || '';
    pageNode = <CategoryArchivePage mode="search" initialQuery={q} onNavigate={navigate} />;
  } else if (pathname === '/archive') {
    pageNode = <CategoryArchivePage mode="archive" onNavigate={navigate} />;
  } else if (pathname === '/gallery') {
    pageNode = <CategoryArchivePage mode="gallery" onNavigate={navigate} />;
  } else if (pathname === '/photo-gallery') {
    pageNode = <CategoryArchivePage mode="photo-gallery" onNavigate={navigate} />;
  } else if (pathname === '/video-gallery') {
    pageNode = <CategoryArchivePage mode="video-gallery" onNavigate={navigate} />;
  } else if (pathname === '/login') {
    pageNode = <LoginPage onNavigate={navigate} />;
  } else if (pathname === '/reporter-registration') {
    pageNode = <ReporterRegistrationPage onNavigate={navigate} />;
  } else if (pathname === '/about') {
    pageNode = <InstitutionalPages page="about" onNavigate={navigate} />;
  } else if (pathname === '/contact') {
    pageNode = <InstitutionalPages page="contact" onNavigate={navigate} />;
  } else if (pathname === '/privacy-policy') {
    pageNode = <InstitutionalPages page="privacy" onNavigate={navigate} />;
  } else if (pathname === '/terms') {
    pageNode = <InstitutionalPages page="terms" onNavigate={navigate} />;
  } else if (pathname === '/editorial-policy') {
    pageNode = <InstitutionalPages page="editorial" onNavigate={navigate} />;
  } else if (pathname === '/advertise') {
    pageNode = <InstitutionalPages page="advertise" onNavigate={navigate} />;
  } else {
    pageNode = <HomePage onNavigate={navigate} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      <SiteHeader currentPath={pathname} onNavigate={navigate} />
      <div className="flex-1 min-w-0">{pageNode}</div>
      <SiteFooter onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PortalProvider>
        <PortalRouter />
      </PortalProvider>
    </AuthProvider>
  );
}
