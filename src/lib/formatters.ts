const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BN_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export function formatBanglaDateHeader(date = new Date()): string {
  const weekday = BN_WEEKDAYS[date.getDay()];
  const day = toBengaliDigits(date.getDate());
  const month = BN_MONTHS[date.getMonth()];
  const year = toBengaliDigits(date.getFullYear());
  return `${weekday}, ${day} ${month} ${year}`;
}

export function formatBanglaDateTime(isoOrSql?: string | null): string {
  if (!isoOrSql) return '';
  const normalized = isoOrSql.includes('T') ? isoOrSql : isoOrSql.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(isoOrSql);
  const day = toBengaliDigits(d.getDate());
  const month = BN_MONTHS[d.getMonth()];
  const year = toBengaliDigits(d.getFullYear());
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'অপরাহ্ণ' : 'পূর্বাহ্ণ';
  const h12 = hours % 12 || 12;
  return `${day} ${month} ${year}, ${toBengaliDigits(h12)}:${toBengaliDigits(minutes)} ${period}`;
}

export function formatRelativeBangla(isoOrSql?: string | null): string {
  if (!isoOrSql) return '';
  const normalized = isoOrSql.includes('T') ? isoOrSql : isoOrSql.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${toBengaliDigits(diffMin)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBengaliDigits(diffHr)} ঘণ্টা আগে`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays <= 7) return `${toBengaliDigits(diffDays)} দিন আগে`;
  return formatBanglaDateTime(isoOrSql);
}

export function extractYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.replace('/', '');
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function parseGalleryImages(jsonStr?: string): string[] {
  if (!jsonStr) return [];
  try {
    const arr = JSON.parse(jsonStr);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function estimateReadingTimeBn(html?: string): string {
  if (!html) return '১ মিনিট পাঠ';
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const words = plain ? plain.split(' ').length : 0;
  const minutes = Math.max(1, Math.ceil(words / 180));
  return `${toBengaliDigits(minutes)} মিনিট পাঠ`;
}

export function getParentCategories<T extends { id: number; parent_id: number | null }>(
  categories: T[],
): T[] {
  const ids = new Set(categories.map((c) => c.id));
  return categories.filter((c) => !c.parent_id || !ids.has(c.parent_id));
}
