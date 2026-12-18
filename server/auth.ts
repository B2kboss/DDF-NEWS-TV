import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';

export type UserRole = 'super_admin' | 'admin' | 'editor' | 'reporter';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  status: string;
  avatar_url: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
  authToken?: string;
  authTokenExp?: number;
  authSource?: 'bearer' | 'cookie' | 'supabase';
}

export const SESSION_COOKIE_NAME = 'ddf_session';

const isServerless = Boolean(
  process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME'],
);

const VALID_ROLES = new Set<UserRole>(['super_admin', 'admin', 'editor', 'reporter']);
let cachedDbFallbackSecret: string | null = null;
let ephemeralFallbackSecret: string | null = null;
let warnedMissingServerlessSecret = false;

export const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const CLOCK_SKEW_MS = 60 * 1000; // 60s skew leeway

/**
 * Resolves the HMAC session signing secret consistently across requests and server restarts.
 * Priority:
 *  1. AUTH_SECRET env var
 *  2. HMAC-derived from ADMIN_PASSCODE env var
 *  3. HMAC-derived from SUPABASE_SERVICE_ROLE_KEY env var (shared across Vercel/serverless instances)
 *  4. Persisted random 32-byte secret in SQLite server_secrets table
 *  5. Process-local in-memory crypto.randomBytes(32) fallback
 */
function getSigningSecret(): string {
  const envAuthSecret = (process.env['AUTH_SECRET'] || '').trim();
  if (envAuthSecret) return envAuthSecret;

  const envAdminPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
  if (envAdminPasscode) {
    return crypto
      .createHmac('sha256', 'ddf-news-session-key')
      .update(envAdminPasscode)
      .digest('hex');
  }

  const envSupabaseServiceKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
  if (envSupabaseServiceKey) {
    return crypto
      .createHmac('sha256', 'ddf-news-session-key')
      .update(envSupabaseServiceKey)
      .digest('hex');
  }

  if (isServerless && !warnedMissingServerlessSecret) {
    warnedMissingServerlessSecret = true;
    console.warn(
      '[DDF NEWS] AUTH_SECRET is not configured. Set AUTH_SECRET (or SUPABASE_SERVICE_ROLE_KEY) in environment variables for cross-instance serverless session verification.',
    );
  }

  if (cachedDbFallbackSecret) return cachedDbFallbackSecret;

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS server_secrets (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const existing = db
      .prepare("SELECT value FROM server_secrets WHERE key = 'session_signing_secret' LIMIT 1")
      .get() as { value: string } | undefined;
    if (existing?.value) {
      cachedDbFallbackSecret = existing.value;
      return existing.value;
    }

    const generated = crypto.randomBytes(32).toString('hex');
    db.prepare(
      "INSERT OR IGNORE INTO server_secrets (key, value) VALUES ('session_signing_secret', ?)",
    ).run(generated);

    const stored = db
      .prepare("SELECT value FROM server_secrets WHERE key = 'session_signing_secret' LIMIT 1")
      .get() as { value: string } | undefined;
    if (stored?.value) {
      cachedDbFallbackSecret = stored.value;
      return stored.value;
    }
  } catch {
    // Fall back to process-local in-memory CSPRNG secret if database is unavailable
  }

  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralFallbackSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyEnvAdminPasscode(input: string): boolean {
  const configured = (process.env['ADMIN_PASSCODE'] || '').trim();
  if (!configured) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function issueSessionToken(
  userId: number,
  role: UserRole,
  email?: string,
  fullName?: string,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      role,
      email: email || '',
      full_name: fullName || '',
      exp: Date.now() + TOKEN_TTL_MS,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export interface DecodedSessionToken {
  sub: number;
  role: UserRole;
  email?: string;
  full_name?: string;
  exp: number;
}

type VerifyTokenResult =
  | { ok: true; data: DecodedSessionToken }
  | { ok: false; reason: 'expired' | 'invalid' };

function verifySessionTokenDetailed(token: string): VerifyTokenResult {
  if (!token || typeof token !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  const cleaned = token.trim();
  const parts = cleaned.split('.');
  if (parts.length !== 2) {
    return { ok: false, reason: 'invalid' };
  }
  const [payload, sig] = parts;
  if (!payload || !sig) {
    return { ok: false, reason: 'invalid' };
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'invalid' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
      role?: unknown;
      email?: unknown;
      full_name?: unknown;
      exp?: unknown;
    };
    const sub = Number(parsed.sub);
    const rawExp = Number(parsed.exp);
    const expMs = Number.isFinite(rawExp) && rawExp > 0
      ? rawExp < 1e12
        ? rawExp * 1000
        : rawExp
      : NaN;
    const role = typeof parsed.role === 'string' ? (parsed.role as UserRole) : null;

    if (!Number.isInteger(sub) || sub <= 0 || !role || !VALID_ROLES.has(role) || !Number.isFinite(expMs)) {
      return { ok: false, reason: 'invalid' };
    }
    if (expMs + CLOCK_SKEW_MS < Date.now()) {
      return { ok: false, reason: 'expired' };
    }
    return {
      ok: true,
      data: {
        sub,
        role,
        email: typeof parsed.email === 'string' ? parsed.email : undefined,
        full_name: typeof parsed.full_name === 'string' ? parsed.full_name : undefined,
        exp: expMs,
      },
    };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export function verifySessionToken(token: string): DecodedSessionToken | null {
  const result = verifySessionTokenDetailed(token);
  return result.ok ? result.data : null;
}

function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader || typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return '';
  let raw = match[1].trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  return raw;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(TOKEN_TTL_MS / 1000);
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly`;
  const cookieValue = isHttpsRequest(req)
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
  res.append('Set-Cookie', cookieValue);
}

export function clearSessionCookie(req: Request, res: Response): void {
  const base = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly`;
  const cookieValue = isHttpsRequest(req)
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
  res.append('Set-Cookie', cookieValue);
}

function isCookieCsrfSafe(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    return true;
  }
  const requestedWith = String(req.headers['x-requested-with'] || '').toLowerCase();
  if (requestedWith === 'xmlhttprequest') {
    return true;
  }
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (!expectedHost) return false;

  const origin = String(req.headers.origin || '').trim();
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  const referer = String(req.headers.referer || '').trim();
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

function resolveOrProvisionUser(decoded: {
  sub: number;
  role: UserRole;
  email?: string;
  full_name?: string;
}): AuthUser | undefined {
  let user: AuthUser | undefined;

  // Prefer lookup by email first to avoid auto-increment ID collisions across serverless instances
  if (decoded.email) {
    user = db
      .prepare('SELECT id, email, full_name, role, status, avatar_url FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
      .get(decoded.email) as AuthUser | undefined;
  }

  if (!user && (!decoded.email || !isServerless)) {
    user = db
      .prepare('SELECT id, email, full_name, role, status, avatar_url FROM users WHERE id = ?')
      .get(decoded.sub) as AuthUser | undefined;
  }

  // On ephemeral serverless containers (e.g. Vercel /tmp SQLite cold starts),
  // recreate the verified user row if the HMAC-signed session token is valid.
  if (!user && isServerless && decoded.email) {
    const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
    const fullName = decoded.full_name || 'প্রধান সম্পাদক';
    user = db
      .prepare(
        "INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, ?, 'active') ON CONFLICT(email) DO UPDATE SET role = excluded.role RETURNING id, email, full_name, role, status, avatar_url",
      )
      .get(decoded.email.toLowerCase(), randomPass, fullName, decoded.role) as AuthUser | undefined;
  }

  return user;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[SESSION_COOKIE_NAME] || '').trim();

  if (!bearerToken && !cookieToken) {
    res.status(401).json({ error: 'অনুমোদিত সেশন প্রয়োজন।' });
    return;
  }

  let decoded: DecodedSessionToken | null = null;
  let failureReason: 'expired' | 'invalid' = 'invalid';
  let activeToken = '';
  let authSource: 'bearer' | 'cookie' | 'supabase' = 'bearer';

  if (bearerToken) {
    const bearerResult = verifySessionTokenDetailed(bearerToken);
    if (bearerResult.ok) {
      decoded = bearerResult.data;
      activeToken = bearerToken;
      authSource = 'bearer';
    } else {
      failureReason = bearerResult.reason;
    }
  }

  if (!decoded && cookieToken) {
    const cookieResult = verifySessionTokenDetailed(cookieToken);
    if (cookieResult.ok) {
      if (!isCookieCsrfSafe(req)) {
        res.status(403).json({ error: 'অনুরোধের উৎস যাচাই করা যায়নি।' });
        return;
      }
      decoded = cookieResult.data;
      activeToken = cookieToken;
      authSource = 'cookie';
    } else if (!bearerToken) {
      failureReason = cookieResult.reason;
    }
  }

  // Optional Supabase Auth JWT verification when Bearer token is a 3-part JWT and Supabase Admin is configured
  if (!decoded && bearerToken && bearerToken.split('.').length === 3) {
    const supabaseAdmin = getSupabaseAdmin();
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin.auth.getUser(bearerToken);
        if (!error && data?.user?.email) {
          const sbEmail = data.user.email.toLowerCase();
          const dbUser = db
            .prepare(
              'SELECT id, email, full_name, role, status, avatar_url FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
            )
            .get(sbEmail) as AuthUser | undefined;
          if (dbUser) {
            decoded = {
              sub: dbUser.id,
              role: dbUser.role,
              email: dbUser.email,
              full_name: dbUser.full_name,
              exp: 0,
            };
            authSource = 'supabase';
          }
        }
      } catch {
        // Ignore Supabase fallback failure and return 401 below
      }
    }
  }

  if (!decoded) {
    res.status(401).json({
      error:
        failureReason === 'expired'
          ? 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
          : 'অবৈধ অথেনটিকেশন টোকেন। অনুগ্রহ করে পুনরায় লগইন করুন।',
    });
    return;
  }

  const user = resolveOrProvisionUser(decoded);
  if (!user || user.status !== 'active') {
    res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
    return;
  }

  if (authSource === 'cookie' && isServerless) {
    res.setHeader('Cache-Control', 'no-store');
  }

  req.user = user;
  req.authToken = activeToken || undefined;
  req.authTokenExp = decoded.exp || undefined;
  req.authSource = authSource;
  next();
}

export function requireRole(roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'লগইন প্রয়োজন।' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'এই কাজটি করার অনুমতি আপনার নেই।' });
      return;
    }
    next();
  };
}
