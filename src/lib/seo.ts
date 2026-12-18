import { useEffect } from 'react';

interface SEOOptions {
  title: string;
  description: string;
  keywords?: string;
  image?: string;
  type?: 'website' | 'article';
  canonicalPath?: string;
  googleVerification?: string;
  publishedTime?: string;
  modifiedTime?: string;
  author?: string;
  section?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function useDocumentSEO({
  title,
  description,
  keywords,
  image,
  type = 'website',
  canonicalPath,
  googleVerification,
  publishedTime,
  modifiedTime,
  author,
  section,
  noindex = false,
  jsonLd,
}: SEOOptions): void {
  useEffect(() => {
    document.title = title;
    const origin = window.location.origin;
    const path = canonicalPath ?? window.location.pathname;
    const canonicalUrl = `${origin}${path}`;
    const resolvedImage = image
      ? image.startsWith('http')
        ? image
        : `${origin}${image}`
      : `${origin}/src/assets/images/ddf_editorial_backdrop_1797520731550.jpg`;

    setMetaTag('name', 'description', description);
    if (keywords) {
      setMetaTag('name', 'keywords', keywords);
    }
    setMetaTag('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:type', type);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:image', resolvedImage);
    setMetaTag('property', 'og:site_name', 'DDF NEWS');
    setMetaTag('property', 'og:locale', 'bn_BD');
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', description);
    setMetaTag('name', 'twitter:image', resolvedImage);

    if (type === 'article') {
      if (publishedTime) setMetaTag('property', 'article:published_time', publishedTime);
      if (modifiedTime) setMetaTag('property', 'article:modified_time', modifiedTime);
      if (author) setMetaTag('property', 'article:author', author);
      if (section) setMetaTag('property', 'article:section', section);
    }

    if (googleVerification) {
      setMetaTag('name', 'google-site-verification', googleVerification);
    }

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;

    const existingScript = document.getElementById('ddf-jsonld');
    if (existingScript) {
      existingScript.remove();
    }
    if (jsonLd) {
      const script = document.createElement('script');
      script.id = 'ddf-jsonld';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(jsonLd);
      document.head.appendChild(script);
    }
  }, [
    title,
    description,
    keywords,
    image,
    type,
    canonicalPath,
    googleVerification,
    publishedTime,
    modifiedTime,
    author,
    section,
    noindex,
    jsonLd,
  ]);
}
