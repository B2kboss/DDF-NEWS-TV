import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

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
}

const isServerless = Boolean(
  process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME'],
);

const VALID_ROLES = new Set<UserRole>(['super_admin', 'admin', 'editor', 'reporter']);
let ephemeralFallbackSecret: string | null = null;

// Per security rules: read process.env lazily with an in-memory randomBytes fallback (never hardcoded secret)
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
  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralFallbackSecret;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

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

export function verifySessionToken(
  token: string,
): { sub: number; role: UserRole; email?: string; full_name?: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: number;
      role: UserRole;
      email?: string;
      full_name?: string;
      exp: number;
    };
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now() || !VALID_ROLES.has(parsed.role)) {
      return null;
    }
    return {
      sub: parsed.sub,
      role: parsed.role,
      email: parsed.email,
      full_name: parsed.full_name,
    };
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুমোদিত সেশন প্রয়োজন।' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে বা অবৈধ টোকেন।' });
    return;
  }
  let user = db
    .prepare('SELECT id, email, full_name, role, status, avatar_url FROM users WHERE id = ?')
    .get(decoded.sub) as AuthUser | undefined;

  if (!user && decoded.email) {
    user = db
      .prepare('SELECT id, email, full_name, role, status, avatar_url FROM users WHERE email = ?')
      .get(decoded.email) as AuthUser | undefined;
  }

  // On ephemeral serverless containers (e.g. Vercel /tmp SQLite cold starts),
  // recreate the verified user row if the HMAC-signed session token is valid.
  if (!user && isServerless && decoded.email) {
    const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
    const fullName = decoded.full_name || 'প্রধান সম্পাদক';
    const insert = db
      .prepare(
        "INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, ?, 'active') ON CONFLICT(email) DO UPDATE SET role = excluded.role RETURNING id, email, full_name, role, status, avatar_url",
      )
      .get(decoded.email, randomPass, fullName, decoded.role) as AuthUser | undefined;
    user = insert;
  }

  if (!user || user.status !== 'active') {
    res.status(401).json({ error: 'ব্যবহারকারী সক্রিয় নন।' });
    return;
  }
  req.user = user;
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
