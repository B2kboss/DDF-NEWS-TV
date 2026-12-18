import crypto from 'node:crypto';
import xssDefault from 'xss';

const xssLib = xssDefault as unknown as typeof import('xss');
const { FilterXSS, escapeAttrValue, safeAttrValue } = xssLib;

function isSafeScheme(url: string, allowMailto: boolean): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//')) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (allowMailto && /^mailto:/i.test(trimmed)) return true;
  return false;
}

const richHtmlSanitizer = new FilterXSS({
  whiteList: {
    h1: [],
    h2: [],
    h3: [],
    h4: [],
    p: [],
    br: [],
    hr: [],
    strong: [],
    b: [],
    em: [],
    i: [],
    u: [],
    s: [],
    blockquote: [],
    ul: [],
    ol: [],
    li: [],
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    figure: [],
    figcaption: [],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed'],
  onTagAttr(tag, name, value) {
    if (tag === 'a') {
      if (name === 'href') {
        return isSafeScheme(value, true) ? `href="${escapeAttrValue(value.trim())}"` : '';
      }
      if (name === 'target') {
        return value === '_blank' ? 'target="_blank"' : 'target="_self"';
      }
      if (name === 'rel') {
        return 'rel="noopener noreferrer"';
      }
    }
    if (tag === 'img' && name === 'src') {
      return isSafeScheme(value, false) ? `src="${escapeAttrValue(value.trim())}"` : '';
    }
    return undefined;
  },
});

const creativeHtmlSanitizer = new FilterXSS({
  whiteList: {
    div: ['class', 'style'],
    span: ['class', 'style'],
    p: ['class', 'style'],
    h1: ['class', 'style'],
    h2: ['class', 'style'],
    h3: ['class', 'style'],
    h4: ['class', 'style'],
    strong: [],
    b: [],
    em: [],
    i: [],
    br: [],
    small: [],
    figure: [],
    figcaption: [],
    picture: [],
    source: ['srcset', 'media', 'type'],
    a: ['href', 'target', 'rel', 'class', 'style'],
    img: ['src', 'alt', 'title', 'width', 'height', 'class', 'style'],
  },
  css: {
    whiteList: {
      background: true,
      'background-color': true,
      color: true,
      padding: true,
      margin: true,
      'margin-top': true,
      'margin-bottom': true,
      'text-align': true,
      'font-size': true,
      'font-weight': true,
      'font-family': true,
      opacity: true,
      display: true,
      'border-radius': true,
      border: true,
      'line-height': true,
      width: true,
      'max-width': true,
      height: true,
    },
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed'],
  onTagAttr(tag, name, value, isWhiteAttr) {
    if (!isWhiteAttr) return undefined;
    if (name === 'href' || name === 'src') {
      return isSafeScheme(value, false) ? `${name}="${escapeAttrValue(value.trim())}"` : '';
    }
    if (tag === 'a' && (name === 'target' || name === 'rel')) {
      return '';
    }
    return undefined;
  },
  safeAttrValue(tag, name, value, cssFilter) {
    if (name === 'href' || name === 'src') {
      return isSafeScheme(value, false) ? escapeAttrValue(value.trim()) : '';
    }
    return safeAttrValue(tag, name, value, cssFilter);
  },
});

export function sanitizeRichHtml(dirty: string): string {
  const cleaned = richHtmlSanitizer.process(dirty || '');
  return cleaned.replace(/<a\b(?![^>]*\brel=)([^>]*)>/gi, '<a$1 rel="noopener noreferrer">');
}

export function sanitizeHtmlCreative(dirty: string): string {
  const cleaned = creativeHtmlSanitizer.process(dirty || '');
  return cleaned.replace(/<a\b([^>]*)>/gi, '<a$1 target="_blank" rel="noopener noreferrer sponsored">');
}

export function sanitizePlainText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

export function hashFingerprint(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

export function isValidSafeUrl(url: string, allowRelativeUpload = false): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (
    allowRelativeUpload &&
    (trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed.startsWith('/assets/'))
  ) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function generateNewsSlug(title: string, customSlug?: string): string {
  const source = (customSlug || title || '').trim().toLowerCase();
  const cleaned = source
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
  const suffix = crypto.randomBytes(3).toString('hex');
  return cleaned ? `${cleaned}-${suffix}` : `news-${Date.now()}-${suffix}`;
}

export function validateImageMagicBytes(buf: Buffer): 'jpg' | 'png' | 'webp' | 'gif' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38
  ) {
    return 'gif';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}
