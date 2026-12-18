import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { db } from './db.ts';
import { getSupabaseAdmin, getSupabaseAuthVerifier } from './supabaseAdmin.ts';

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

function isJwtLike(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

function readJwtExpiryMs(jwt: string): number {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3 || !parts[1]) return 0;
    const parsed = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    const rawExp = Number(parsed.exp);
    if (!Number.isFinite(rawExp) || rawExp <= 0) return 0;
    return rawExp < 1e12 ? rawExp * 1000 : rawExp;
  } catch {
    return 0;
  }
}

function parseSupabaseSessionCookieValue(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  if (isJwtLike(trimmed)) return trimmed;

  const tryParseJson = (text: string): string => {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (typeof parsed === 'string' && isJwtLike(parsed)) {
        return parsed.trim();
      }
      if (Array.isArray(parsed) && typeof parsed[0] === 'string' && isJwtLike(parsed[0])) {
        return parsed[0].trim();
      }
      if (
        parsed &&
        typeof parsed === 'object' &&
        'access_token' in parsed &&
        typeof (parsed as { access_token?: unknown }).access_token === 'string'
      ) {
        const candidate = (parsed as { access_token: string }).access_token.trim();
        if (isJwtLike(candidate)) return candidate;
      }
    } catch {
      // ignore invalid JSON cookie payload
    }
    return '';
  };

  if (trimmed.startsWith('base64-')) {
    try {
      const decoded = Buffer.from(trimmed.slice('base64-'.length), 'base64url').toString('utf8');
      const token = tryParseJson(decoded);
      if (token) return token;
    } catch {
      // fall through
    }
    try {
      const decoded = Buffer.from(trimmed.slice('base64-'.length), 'base64').toString('utf8');
      const token = tryParseJson(decoded);
      if (token) return token;
    } catch {
      // fall through
    }
  }

  return tryParseJson(trimmed);
}

/**
 * Extracts a Supabase access token JWT from standard Supabase cookies:
 * - ddf_session (when holding a 3-part Supabase JWT)
 * - sb-access-token
 * - sb-<project-ref>-auth-token (single or chunked .0, .1, ... cookies)
 */
function extractSupabaseTokenFromCookies(cookies: Record<string, string>): string {
  const directCandidates = [cookies[SESSION_COOKIE_NAME], cookies['sb-access-token']];
  for (const candidate of directCandidates) {
    if (!candidate) continue;
    const extracted = parseSupabaseSessionCookieValue(candidate);
    if (extracted) return extracted;
  }

  // Group chunked cookies like sb-xyz-auth-token.0, sb-xyz-auth-token.1
  const singleKeys: string[] = [];
  const chunkGroups = new Map<string, Array<{ index: number; value: string }>>();

  for (const [key, value] of Object.entries(cookies)) {
    if (!value) continue;
    const chunkMatch = key.match(/^(sb-.+-auth-token)\.(\d+)$/);
    if (chunkMatch && chunkMatch[1] && chunkMatch[2]) {
      const baseKey = chunkMatch[1];
      const idx = Number(chunkMatch[2]);
      const list = chunkGroups.get(baseKey) || [];
      list.push({ index: idx, value });
      chunkGroups.set(baseKey, list);
    } else if (/^sb-.+-auth-token$/.test(key)) {
      singleKeys.push(key);
    }
  }

  for (const key of singleKeys) {
    const extracted = parseSupabaseSessionCookieValue(cookies[key] || '');
    if (extracted) return extracted;
  }

  for (const parts of chunkGroups.values()) {
    parts.sort((a, b) => a.index - b.index);
    const combined = parts.map((p) => p.value).join('');
    const extracted = parseSupabaseSessionCookieValue(combined);
    if (extracted) return extracted;
  }

  return '';
}

function extractHeaderToken(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const bearerExtracted = extractBearerToken(trimmed);
  if (bearerExtracted) return bearerExtracted;
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeRole(raw: unknown): UserRole | null {
  if (typeof raw !== 'string') return null;
  const candidate = raw.trim() as UserRole;
  return VALID_ROLES.has(candidate) ? candidate : null;
}

/**
 * Resolves a verified Supabase Auth user against SQLite (and optionally Supabase public.users
 * when SUPABASE_SERVICE_ROLE_KEY is configured). Newly created Supabase users are safely
 * provisioned into SQLite with lowest-privilege role 'reporter' unless an authoritative
 * role is present in Supabase public.users or app_metadata.role.
 * Never trusts user-editable user_metadata.role.
 */
export async function syncSupabaseUserToLocalDb(sbUser: SupabaseUser): Promise<AuthUser | null> {
  const email = (sbUser.email || '').trim().toLowerCase();
  if (!email) return null;

  let authoritativeRole: UserRole | null = normalizeRole(
    (sbUser.app_metadata as Record<string, unknown> | undefined)?.['role'],
  );
  let authoritativeStatus: 'active' | 'suspended' | null = null;
  let remoteFullName = '';
  let remoteAvatarUrl = '';

  const supabaseAdmin = getSupabaseAdmin();
  if (supabaseAdmin) {
    try {
      let query = await supabaseAdmin
        .from('users')
        .select('role, status, full_name, avatar_url')
        .eq('auth_uid', sbUser.id)
        .maybeSingle();

      if (!query.data) {
        query = await supabaseAdmin
          .from('users')
          .select('role, status, full_name, avatar_url')
          .eq('id', sbUser.id)
          .maybeSingle();
      }

      if (!query.data) {
        query = await supabaseAdmin
          .from('users')
          .select('role, status, full_name, avatar_url')
          .ilike('email', email)
          .maybeSingle();
      }

      if (query.data) {
        const remote = query.data as {
          role?: unknown;
          status?: unknown;
          full_name?: unknown;
          avatar_url?: unknown;
        };
        const remoteRole = normalizeRole(remote.role);
        if (remoteRole) authoritativeRole = remoteRole;
        if (remote.status === 'suspended' || remote.status === 'active') {
          authoritativeStatus = remote.status;
        }
        if (typeof remote.full_name === 'string') remoteFullName = remote.full_name.trim();
        if (typeof remote.avatar_url === 'string') remoteAvatarUrl = remote.avatar_url.trim();
      }
    } catch {
      // Optional public.users lookup failed — proceed safely with verified Auth user
    }
  }

  if (authoritativeStatus === 'suspended') {
    return null;
  }

  let localUser = db
    .prepare(
      'SELECT id, email, full_name, role, status, avatar_url FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
    )
    .get(email) as AuthUser | undefined;

  if (localUser) {
    const nextRole = authoritativeRole || localUser.role;
    const nextStatus = authoritativeStatus || localUser.status;
    const nextFullName = remoteFullName || localUser.full_name;
    const nextAvatarUrl = remoteAvatarUrl || localUser.avatar_url || '';
    if (
      nextRole !== localUser.role ||
      nextStatus !== localUser.status ||
      nextFullName !== localUser.full_name ||
      nextAvatarUrl !== (localUser.avatar_url || '')
    ) {
      db.prepare(
        "UPDATE users SET role = ?, status = ?, full_name = ?, avatar_url = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(nextRole, nextStatus, nextFullName, nextAvatarUrl, localUser.id);
      localUser = {
        ...localUser,
        role: nextRole,
        status: nextStatus,
        full_name: nextFullName,
        avatar_url: nextAvatarUrl,
      };
    }
    return localUser;
  }

  const meta = (sbUser.user_metadata || {}) as Record<string, unknown>;
  const fullName =
    remoteFullName ||
    (typeof meta['full_name'] === 'string' ? meta['full_name'].trim() : '') ||
    (typeof meta['name'] === 'string' ? meta['name'].trim() : '') ||
    email.split('@')[0] ||
    'প্রতিবেদক';
  const avatarUrl =
    remoteAvatarUrl ||
    (typeof meta['avatar_url'] === 'string' ? meta['avatar_url'].trim() : '') ||
    '';
  const initialRole: UserRole = authoritativeRole || 'reporter';
  const designation = initialRole === 'super_admin'
    ? 'প্রধান সম্পাদক ও সুপার অ্যাডমিন'
    : initialRole === 'admin'
      ? 'অ্যাডমিন'
      : initialRole === 'editor'
        ? 'সম্পাদক'
        : 'নিজস্ব প্রতিবেদক';

  const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
  localUser = db
    .prepare(
      `INSERT INTO users (email, password_hash, full_name, role, status, avatar_url)
       VALUES (?, ?, ?, ?, 'active', ?)
       ON CONFLICT(email) DO UPDATE SET updated_at = datetime('now')
       RETURNING id, email, full_name, role, status, avatar_url`,
    )
    .get(email, randomPass, fullName, initialRole, avatarUrl) as AuthUser | undefined;

  if (localUser) {
    const existingProfile = db
      .prepare('SELECT id FROM profiles WHERE user_id = ? LIMIT 1')
      .get(localUser.id);
    if (!existingProfile) {
      db.prepare('INSERT INTO profiles (user_id, designation, location) VALUES (?, ?, ?)').run(
        localUser.id,
        designation,
        'বাংলাদেশ',
      );
    }
    const existingReporter = db
      .prepare('SELECT id FROM reporters WHERE user_id = ? LIMIT 1')
      .get(localUser.id);
    if (!existingReporter) {
      db.prepare(
        'INSERT INTO reporters (user_id, name, designation, beat_location, email, avatar_url) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(localUser.id, localUser.full_name, designation, 'বাংলাদেশ', localUser.email, avatarUrl);
    }
  }

  return localUser || null;
}

async function verifySupabaseJwt(
  jwt: string,
): Promise<{ ok: true; user: AuthUser; exp: number } | { ok: false; reason: 'expired' | 'invalid' | 'suspended' }> {
  if (!isJwtLike(jwt)) {
    return { ok: false, reason: 'invalid' };
  }
  const verifier = getSupabaseAuthVerifier();
  if (!verifier) {
    return { ok: false, reason: 'invalid' };
  }
  try {
    const { data, error } = await verifier.auth.getUser(jwt);
    if (error || !data?.user) {
      const msg = String(error?.message || '').toLowerCase();
      return { ok: false, reason: msg.includes('expired') ? 'expired' : 'invalid' };
    }
    const syncedUser = await syncSupabaseUserToLocalDb(data.user);
    if (!syncedUser || syncedUser.status !== 'active') {
      return { ok: false, reason: 'suspended' };
    }
    return { ok: true, user: syncedUser, exp: readJwtExpiryMs(jwt) };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const customHeaderToken = extractHeaderToken(
    req.headers['x-supabase-auth'] || req.headers['x-access-token'],
  );
  const headerToken = bearerToken || customHeaderToken;
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[SESSION_COOKIE_NAME] || '').trim();
  const cookieSupabaseToken = extractSupabaseTokenFromCookies(cookies);

  if (!headerToken && !cookieToken && !cookieSupabaseToken) {
    res.status(401).json({ error: 'অনুমোদিত সেশন প্রয়োজন।' });
    return;
  }

  let failureReason: 'expired' | 'invalid' | 'suspended' = 'invalid';

  // 1. Try app HMAC token from header (Authorization: Bearer or custom header)
  if (headerToken && !isJwtLike(headerToken)) {
    const headerResult = verifySessionTokenDetailed(headerToken);
    if (headerResult.ok) {
      const user = resolveOrProvisionUser(headerResult.data);
      if (!user || user.status !== 'active') {
        res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
        return;
      }
      req.user = user;
      req.authToken = headerToken;
      req.authTokenExp = headerResult.data.exp;
      req.authSource = 'bearer';
      next();
      return;
    }
    failureReason = headerResult.reason;
  }

  // 2. Try Supabase JWT from header
  if (headerToken && isJwtLike(headerToken)) {
    const sbResult = await verifySupabaseJwt(headerToken);
    if (sbResult.ok) {
      req.user = sbResult.user;
      req.authToken = headerToken;
      req.authTokenExp = sbResult.exp || undefined;
      req.authSource = 'supabase';
      next();
      return;
    }
    if (sbResult.reason === 'suspended') {
      res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
      return;
    }
    failureReason = sbResult.reason;
  }

  // 3. Fallback to app HMAC token in ddf_session cookie (with CSRF check)
  if (cookieToken && !isJwtLike(cookieToken)) {
    const cookieResult = verifySessionTokenDetailed(cookieToken);
    if (cookieResult.ok) {
      if (!isCookieCsrfSafe(req)) {
        res.status(403).json({ error: 'অনুরোধের উৎস যাচাই করা যায়নি।' });
        return;
      }
      const user = resolveOrProvisionUser(cookieResult.data);
      if (!user || user.status !== 'active') {
        res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
        return;
      }
      if (isServerless) {
        res.setHeader('Cache-Control', 'no-store');
      }
      req.user = user;
      req.authToken = cookieToken;
      req.authTokenExp = cookieResult.data.exp;
      req.authSource = 'cookie';
      next();
      return;
    }
    if (!headerToken) {
      failureReason = cookieResult.reason;
    }
  }

  // 4. Fallback to Supabase JWT in ddf_session / sb-access-token / sb-*-auth-token cookies (with CSRF check)
  if (cookieSupabaseToken && cookieSupabaseToken !== headerToken) {
    const sbCookieResult = await verifySupabaseJwt(cookieSupabaseToken);
    if (sbCookieResult.ok) {
      if (!isCookieCsrfSafe(req)) {
        res.status(403).json({ error: 'অনুরোধের উৎস যাচাই করা যায়নি।' });
        return;
      }
      if (isServerless) {
        res.setHeader('Cache-Control', 'no-store');
      }
      req.user = sbCookieResult.user;
      req.authToken = cookieSupabaseToken;
      req.authTokenExp = sbCookieResult.exp || undefined;
      req.authSource = 'supabase';
      next();
      return;
    }
    if (sbCookieResult.reason === 'suspended') {
      res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
      return;
    }
    if (!headerToken && !cookieToken) {
      failureReason = sbCookieResult.reason;
    }
  }

  res.status(401).json({
    error:
      failureReason === 'expired'
        ? 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
        : 'অবৈধ অথেনটিকেশন টোকেন। অনুগ্রহ করে পুনরায় লগইন করুন।',
  });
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
