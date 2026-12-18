import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import {
  db,
  expireEndedAdvertisements,
  initializeDatabase,
  promoteScheduledNews,
} from './db.ts';
import {
  clearSessionCookie,
  hashPassword,
  issueSessionToken,
  requireAuth,
  requireRole,
  setSessionCookie,
  syncSupabaseUserToLocalDb,
  TOKEN_TTL_MS,
  verifyEnvAdminPasscode,
  verifyPassword,
  type AuthRequest,
  type UserRole,
} from './auth.ts';
import {
  generateNewsSlug,
  hashFingerprint,
  isValidSafeUrl,
  sanitizeHtmlCreative,
  sanitizePlainText,
  sanitizeRichHtml,
  validateImageMagicBytes,
} from './sanitize.ts';
import { createEphemeralSupabaseAuthClient, uploadBufferToSupabaseStorage } from './supabaseAdmin.ts';

if (fs.existsSync(path.resolve(process.cwd(), '.env'))) {
  dotenv.config({ quiet: true });
}

let initialized = false;
function ensureInitialized(): void {
  if (!initialized) {
    initializeDatabase();
    initialized = true;
  }
}

export function createApp(): express.Express {
  ensureInitialized();

  const app = express();
  const isServerless = Boolean(
    process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME'],
  );

  app.set('trust proxy', true);

  // Guard for serverless platforms that may pre-populate req.body on an ended stream
  app.use((req, _res, next) => {
    const rawReq = req as express.Request & { _body?: boolean };
    if (req.readableEnded && req.body !== undefined && rawReq._body === undefined) {
      rawReq._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '4mb' }));

  // Security headers for iframe compatibility + nosniff
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Uploads directory with strict path confinement (uses /tmp on serverless read-only fs)
  const UPLOADS_DIR = isServerless
    ? path.join(os.tmpdir(), 'ddf-news-uploads')
    : path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d', fallthrough: false }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  function getBaseUrl(req: express.Request): string {
    const configured = (process.env['APP_URL'] || '').trim().replace(/\/$/, '');
    if (configured && configured !== 'MY_APP_URL') return configured;
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    return `${proto}://${host}`;
  }

  function getAllSettingsMap(): Record<string, string> {
    const rows = db.prepare('SELECT key, value FROM site_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return map;
  }

  // ---------------------------------------------------------------------------
  // 1. AUTHENTICATION & FIRST-RUN BOOTSTRAP
  // ---------------------------------------------------------------------------

  app.get('/api/auth/status', (_req, res) => {
    const superAdminCount = (
      db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'super_admin'").get() as { c: number }
    ).c;
    const hasEnvAdminPasscode = Boolean((process.env['ADMIN_PASSCODE'] || '').trim());
    res.json({
      needsSetup: superAdminCount === 0,
      hasEnvAdminPasscode,
    });
  });

  app.post('/api/auth/bootstrap', (req, res) => {
    try {
      const existingCount = (
        db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'super_admin'").get() as { c: number }
      ).c;
      if (existingCount > 0) {
        res.status(409).json({ error: 'সুপার অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই তৈরি করা হয়েছে।' });
        return;
      }

      const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
      const fullName = sanitizePlainText(req.body?.full_name, 120) || 'প্রধান সম্পাদক';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'সঠিক ইমেইল ঠিকানা প্রদান করুন।' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' });
        return;
      }

      const passwordHash = hashPassword(password);
      const result = db
        .prepare(
          "INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, 'super_admin', 'active')",
        )
        .run(email, passwordHash, fullName);
      const userId = Number(result.lastInsertRowid);

      db.prepare(
        'INSERT INTO profiles (user_id, designation, location) VALUES (?, ?, ?)',
      ).run(userId, 'প্রধান সম্পাদক ও সুপার অ্যাডমিন', 'ঢাকা ও জামালপুর');

      db.prepare(
        'INSERT INTO reporters (user_id, name, designation, beat_location, email) VALUES (?, ?, ?, ?, ?)',
      ).run(userId, fullName, 'প্রধান সম্পাদক', 'বাংলাদেশ', email);

      const user = db
        .prepare('SELECT id, email, full_name, role, status, avatar_url FROM users WHERE id = ?')
        .get(userId) as {
          id: number;
          email: string;
          full_name: string;
          role: UserRole;
          status: string;
          avatar_url: string;
        };
      const token = issueSessionToken(user.id, user.role, user.email, user.full_name);
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user });
    } catch (err) {
      console.error('Bootstrap error:', err);
      res.status(500).json({ error: 'অ্যাকাউন্ট তৈরি করতে সমস্যা হয়েছে।' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'ইমেইল এবং পাসওয়ার্ড দিন।' });
        return;
      }

      const row = db
        .prepare('SELECT id, email, password_hash, full_name, role, status, avatar_url FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
        .get(email) as
        | {
            id: number;
            email: string;
            password_hash: string;
            full_name: string;
            role: UserRole;
            status: string;
            avatar_url: string;
          }
        | undefined;

      if (row && verifyPassword(password, row.password_hash)) {
        if (row.status !== 'active') {
          res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।' });
          return;
        }
        const token = issueSessionToken(row.id, row.role, row.email, row.full_name);
        setSessionCookie(req, res, token);
        res.json({
          token,
          user: {
            id: row.id,
            email: row.email,
            full_name: row.full_name,
            role: row.role,
            status: row.status,
            avatar_url: row.avatar_url,
          },
        });
        return;
      }

      // Optional fallback: verify credentials directly against Supabase Auth
      const supabaseClient = createEphemeralSupabaseAuthClient();
      if (supabaseClient) {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (!error && data?.user) {
          const syncedUser = await syncSupabaseUserToLocalDb(data.user);
          if (!syncedUser) {
            res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে বা অনুমোদিত নয়।' });
            return;
          }
          if (syncedUser.status !== 'active') {
            res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।' });
            return;
          }
          const token = issueSessionToken(
            syncedUser.id,
            syncedUser.role,
            syncedUser.email,
            syncedUser.full_name,
          );
          setSessionCookie(req, res, token);
          res.json({ token, user: syncedUser });
          return;
        }
      }

      res.status(401).json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'লগইন সম্পন্ন করা যায়নি।' });
    }
  });

  app.post('/api/auth/passcode-login', (req, res) => {
    try {
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      if (!verifyEnvAdminPasscode(passcode)) {
        res.status(401).json({ error: 'অ্যাডমিন পাসকোড সঠিক নয়।' });
        return;
      }

      let adminUser = db
        .prepare("SELECT id, email, full_name, role, status, avatar_url FROM users WHERE role = 'super_admin' ORDER BY id ASC LIMIT 1")
        .get() as
        | {
            id: number;
            email: string;
            full_name: string;
            role: UserRole;
            status: string;
            avatar_url: string;
          }
        | undefined;

      if (!adminUser) {
        const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
        const row = db
          .prepare(
            "INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, 'super_admin', 'active') ON CONFLICT(email) DO UPDATE SET role = 'super_admin', status = 'active' RETURNING id, email, full_name, role, status, avatar_url",
          )
          .get('editor@ddfnews.com', randomPass, 'প্রধান সম্পাদক') as
          | {
              id: number;
              email: string;
              full_name: string;
              role: UserRole;
              status: string;
              avatar_url: string;
            }
          | undefined;
        if (row) {
          const existingRep = db
            .prepare('SELECT id FROM reporters WHERE user_id = ? LIMIT 1')
            .get(row.id);
          if (!existingRep) {
            db.prepare('INSERT INTO reporters (user_id, name, designation, beat_location, email) VALUES (?, ?, ?, ?, ?)').run(
              row.id,
              row.full_name,
              'প্রধান সম্পাদক',
              'বাংলাদেশ',
              row.email,
            );
          }
          adminUser = row;
        }
      }

      if (!adminUser) {
        res.status(500).json({ error: 'অ্যাডমিন লোড করা যায়নি।' });
        return;
      }
      const token = issueSessionToken(
        adminUser.id,
        adminUser.role,
        adminUser.email,
        adminUser.full_name,
      );
      setSessionCookie(req, res, token);
      res.json({ token, user: adminUser });
    } catch (err) {
      console.error('Passcode login error:', err);
      res.status(500).json({ error: 'পাসকোড যাচাই করা যায়নি।' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const reporter = db
      .prepare('SELECT * FROM reporters WHERE user_id = ? LIMIT 1')
      .get(user.id);
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(user.id);
    const shouldRotateToken =
      !req.authToken ||
      req.authSource === 'supabase' ||
      !req.authTokenExp ||
      req.authTokenExp - Date.now() < TOKEN_TTL_MS / 2;

    const responseToken = shouldRotateToken
      ? issueSessionToken(user.id, user.role, user.email, user.full_name)
      : req.authToken!;

    if (shouldRotateToken) {
      setSessionCookie(req, res, responseToken);
    }
    res.json({ user, reporter, notifications, token: responseToken });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/notifications/read', requireAuth, (req: AuthRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 2. SECURE MEDIA UPLOAD
  // ---------------------------------------------------------------------------

  app.post('/api/upload', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'কোনো ছবি নির্বাচন করা হয়নি।' });
        return;
      }
      const ext = validateImageMagicBytes(file.buffer);
      if (!ext) {
        res.status(400).json({ error: 'শুধুমাত্র বৈধ JPG, PNG, WEBP অথবা GIF ছবি আপলোড করা যাবে।' });
        return;
      }

      const filename = `${crypto.randomUUID()}.${ext}`;
      const resolvedTarget = path.resolve(UPLOADS_DIR, filename);
      if (!resolvedTarget.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
        return;
      }

      fs.writeFileSync(resolvedTarget, file.buffer);
      const supabaseUrl = await uploadBufferToSupabaseStorage(
        filename,
        file.buffer,
        file.mimetype || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
      );
      const fileUrl = supabaseUrl || `/uploads/${filename}`;

      const mediaType = ['photo', 'video', 'logo', 'ad'].includes(req.body?.media_type)
        ? req.body.media_type
        : 'photo';
      const title = sanitizePlainText(req.body?.title, 160) || file.originalname || filename;
      const caption = sanitizePlainText(req.body?.caption, 300);

      db.prepare(
        'INSERT INTO media_gallery (title, caption, file_url, media_type, category_tag, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(title, caption, fileUrl, mediaType, sanitizePlainText(req.body?.category_tag, 80), req.user!.id);

      res.status(201).json({ url: fileUrl, filename });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'ফাইল আপলোড ব্যর্থ হয়েছে।' });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. PUBLIC PORTAL ENDPOINTS
  // ---------------------------------------------------------------------------

  app.get('/api/public/bootstrap', (_req, res) => {
    try {
      promoteScheduledNews();
      expireEndedAdvertisements();
      const settings = getAllSettingsMap();
      const categories = db
        .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY display_order ASC, id ASC')
        .all();
      const socialLinks = db
        .prepare('SELECT * FROM social_links WHERE is_active = 1 ORDER BY display_order ASC')
        .all();
      const breakingNews = db
        .prepare(
          `SELECT * FROM breaking_news
           WHERE is_active = 1
             AND (expires_at IS NULL OR expires_at = '' OR expires_at > datetime('now'))
           ORDER BY priority ASC, id DESC LIMIT 12`,
        )
        .all();
      const today = new Date().toISOString().slice(0, 10);
      const ads = db
        .prepare(
          `SELECT * FROM advertisements
           WHERE is_active = 1
             AND status = 'active'
             AND (start_date = '' OR start_date IS NULL OR start_date <= ?)
             AND (end_date = '' OR end_date IS NULL OR end_date >= ?)
           ORDER BY id DESC`,
        )
        .all(today, today);
      const reporters = db
        .prepare('SELECT id, name, designation, beat_location, avatar_url, bio FROM reporters WHERE is_active = 1')
        .all();

      res.json({
        settings,
        categories,
        socialLinks,
        breakingNews,
        ads,
        reporters,
      });
    } catch (err) {
      console.error('Public bootstrap error:', err);
      res.status(500).json({ error: 'তথ্য লোড করা যায়নি।' });
    }
  });

  app.get('/api/public/news', (req, res) => {
    try {
      promoteScheduledNews();
      const categorySlug = sanitizePlainText(req.query.category, 80);
      const location = sanitizePlainText(req.query.location, 80);
      const q = sanitizePlainText(req.query.q, 120);
      const date = sanitizePlainText(req.query.date, 20);
      const newsType = sanitizePlainText(req.query.news_type, 20);
      const featured = req.query.featured === '1';
      const important = req.query.important === '1';
      const sort = req.query.sort === 'popular' ? 'popular' : 'latest';
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 18)));
      const offset = (page - 1) * limit;

      const where: string[] = ["n.status = 'published'"];
      const params: (string | number)[] = [];

      if (categorySlug) {
        where.push('(c.slug = ? OR c.parent_id = (SELECT id FROM categories WHERE slug = ? LIMIT 1))');
        params.push(categorySlug, categorySlug);
      }
      if (location) {
        where.push('(n.location LIKE ? OR c.name_bn = ? OR c.slug = ?)');
        params.push(`%${location}%`, location, location);
      }
      if (q) {
        where.push('(n.title LIKE ? OR n.summary LIKE ? OR n.location LIKE ?)');
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        where.push("date(COALESCE(n.published_at, n.created_at)) = ?");
        params.push(date);
      }
      if (newsType && ['article', 'video', 'photo'].includes(newsType)) {
        where.push('n.news_type = ?');
        params.push(newsType);
      }
      if (featured) {
        where.push('n.is_featured = 1');
      }
      if (important) {
        where.push('n.is_important = 1');
      }

      const whereSql = where.join(' AND ');
      const orderSql =
        sort === 'popular'
          ? 'n.view_count DESC, COALESCE(n.published_at, n.created_at) DESC'
          : 'COALESCE(n.published_at, n.created_at) DESC, n.id DESC';

      const countRow = db
        .prepare(
          `SELECT COUNT(*) as total
           FROM news n
           JOIN categories c ON n.category_id = c.id
           WHERE ${whereSql}`,
        )
        .get(...params) as { total: number };

      const items = db
        .prepare(
          `SELECT n.id, n.title, n.slug, n.subtitle, n.summary, n.featured_image, n.featured_caption,
                  n.location, n.status, n.is_featured, n.is_important, n.is_breaking, n.news_type,
                  n.video_url, n.view_count, n.published_at, n.created_at,
                  c.id as category_id, c.parent_id as category_parent_id, c.name_bn as category_name, c.name_en as category_name_en, c.slug as category_slug,
                  r.name as reporter_name, r.designation as reporter_designation
           FROM news n
           JOIN categories c ON n.category_id = c.id
           LEFT JOIN reporters r ON n.reporter_id = r.id
           WHERE ${whereSql}
           ORDER BY ${orderSql}
           LIMIT ? OFFSET ?`,
        )
        .all(...params, limit, offset);

      res.json({
        items,
        total: countRow.total,
        page,
        totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
      });
    } catch (err) {
      console.error('Public news list error:', err);
      res.status(500).json({ error: 'সংবাদ তালিকা লোড করা যায়নি।' });
    }
  });

  app.get('/api/public/news/:slug', (req, res) => {
    try {
      promoteScheduledNews();
      const rawSlug = decodeURIComponent(req.params.slug || '').trim();
      const article = db
        .prepare(
          `SELECT n.*, c.name_bn as category_name, c.name_en as category_name_en, c.slug as category_slug,
                  r.name as reporter_name, r.designation as reporter_designation, r.avatar_url as reporter_avatar, r.bio as reporter_bio
           FROM news n
           JOIN categories c ON n.category_id = c.id
           LEFT JOIN reporters r ON n.reporter_id = r.id
           WHERE n.slug = ? AND n.status = 'published'
           LIMIT 1`,
        )
        .get(rawSlug) as Record<string, unknown> | undefined;

      if (!article) {
        res.status(404).json({ error: 'সংবাদটি খুঁজে পাওয়া যায়নি।' });
        return;
      }

      const newsId = Number(article['id']);
      db.prepare('UPDATE news SET view_count = view_count + 1 WHERE id = ?').run(newsId);
      db.prepare('INSERT INTO page_views (news_id, path, referrer, user_agent) VALUES (?, ?, ?, ?)').run(
        newsId,
        `/news/${rawSlug}`,
        sanitizePlainText(req.headers.referer, 300),
        sanitizePlainText(req.headers['user-agent'], 300),
      );
      article['view_count'] = Number(article['view_count'] || 0) + 1;

      const comments = db
        .prepare(
          "SELECT id, author_name, body, created_at FROM comments WHERE news_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 100",
        )
        .all(newsId);

      const related = db
        .prepare(
          `SELECT n.id, n.title, n.slug, n.summary, n.featured_image, n.location, n.published_at, n.view_count,
                  c.name_bn as category_name, c.slug as category_slug
           FROM news n
           JOIN categories c ON n.category_id = c.id
           WHERE n.status = 'published' AND n.category_id = ? AND n.id != ?
           ORDER BY COALESCE(n.published_at, n.created_at) DESC
           LIMIT 4`,
        )
        .all(Number(article['category_id']), newsId);

      const popular = db
        .prepare(
          `SELECT n.id, n.title, n.slug, n.featured_image, n.published_at, n.view_count,
                  c.name_bn as category_name, c.slug as category_slug
           FROM news n
           JOIN categories c ON n.category_id = c.id
           WHERE n.status = 'published' AND n.id != ?
           ORDER BY n.view_count DESC, COALESCE(n.published_at, n.created_at) DESC
           LIMIT 6`,
        )
        .all(newsId);

      res.json({ article, comments, related, popular });
    } catch (err) {
      console.error('Article detail error:', err);
      res.status(500).json({ error: 'সংবাদটি লোড করা যায়নি।' });
    }
  });

  app.post('/api/public/news/:id/comments', (req, res) => {
    try {
      const settings = getAllSettingsMap();
      if (settings['comments_enabled'] === 'false') {
        res.status(403).json({ error: 'মন্তব্য করার সুবিধা বর্তমানে বন্ধ রয়েছে।' });
        return;
      }

      const newsId = Number(req.params.id);
      const exists = db
        .prepare("SELECT id FROM news WHERE id = ? AND status = 'published'")
        .get(newsId);
      if (!exists) {
        res.status(404).json({ error: 'সংবাদটি পাওয়া যায়নি।' });
        return;
      }

      const authorName = sanitizePlainText(req.body?.author_name, 80);
      const authorEmail = sanitizePlainText(req.body?.author_email, 140).toLowerCase();
      const body = sanitizePlainText(req.body?.body, 1500);

      if (authorName.length < 2) {
        res.status(400).json({ error: 'আপনার নাম লিখুন।' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) {
        res.status(400).json({ error: 'সঠিক ইমেইল ঠিকানা দিন।' });
        return;
      }
      if (body.length < 4) {
        res.status(400).json({ error: 'কমপক্ষে ৪ অক্ষরের মন্তব্য লিখুন।' });
        return;
      }

      const initialStatus =
        settings['comments_require_approval'] === 'false' ? 'approved' : 'pending';

      const insert = db
        .prepare(
          'INSERT INTO comments (news_id, author_name, author_email, body, status) VALUES (?, ?, ?, ?, ?)',
        )
        .run(newsId, authorName, authorEmail, body, initialStatus);

      res.status(201).json({
        id: Number(insert.lastInsertRowid),
        status: initialStatus,
        message:
          initialStatus === 'approved'
            ? 'আপনার মন্তব্য প্রকাশিত হয়েছে।'
            : 'আপনার মন্তব্য জমা হয়েছে। সম্পাদকের অনুমোদনের পর প্রকাশিত হবে।',
      });
    } catch (err) {
      console.error('Comment submit error:', err);
      res.status(500).json({ error: 'মন্তব্য জমা দেওয়া যায়নি।' });
    }
  });

  app.post('/api/public/ads/:id/track', (req, res) => {
    const adId = Number(req.params.id);
    const event = req.body?.event === 'click' ? 'click' : 'impression';
    if (!Number.isFinite(adId)) {
      res.status(400).json({ error: 'Invalid ad ID' });
      return;
    }

    const adRow = db
      .prepare("SELECT id, position, status, is_active FROM advertisements WHERE id = ? AND is_active = 1 AND status = 'active'")
      .get(adId) as { id: number; position: string; status: string; is_active: number } | undefined;
    if (!adRow) {
      res.status(404).json({ error: 'Ad not active' });
      return;
    }

    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]
        : req.ip) || 'unknown';
    const userAgent = sanitizePlainText(req.headers['user-agent'], 200);
    const sessionToken = sanitizePlainText(req.body?.session_id, 64);
    const sessionHash = hashFingerprint(`${clientIp}|${userAgent}|${sessionToken}`);

    if (event === 'click') {
      const recentClick = db
        .prepare(
          `SELECT id FROM ad_clicks
           WHERE advertisement_id = ? AND session_hash = ?
             AND created_at >= datetime('now', '-30 minutes')
           LIMIT 1`,
        )
        .get(adId, sessionHash);
      if (!recentClick) {
        db.prepare('INSERT INTO ad_clicks (advertisement_id, position, session_hash) VALUES (?, ?, ?)').run(
          adId,
          adRow.position,
          sessionHash,
        );
        db.prepare('UPDATE advertisements SET clicks = clicks + 1 WHERE id = ?').run(adId);
      }
      res.json({ ok: true, counted: !recentClick });
      return;
    }

    const recentImpression = db
      .prepare(
        `SELECT id FROM ad_impressions
         WHERE advertisement_id = ? AND session_hash = ?
           AND created_at >= datetime('now', '-10 minutes')
         LIMIT 1`,
      )
      .get(adId, sessionHash);
    if (!recentImpression) {
      db.prepare('INSERT INTO ad_impressions (advertisement_id, position, session_hash) VALUES (?, ?, ?)').run(
        adId,
        adRow.position,
        sessionHash,
      );
      db.prepare('UPDATE advertisements SET impressions = impressions + 1 WHERE id = ?').run(adId);
    }
    res.json({ ok: true, counted: !recentImpression });
  });

  app.post('/api/public/newsletter', (req, res) => {
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'সঠিক ইমেইল ঠিকানা দিন।' });
      return;
    }
    db.prepare(
      'INSERT INTO newsletter_subscribers (email, is_active) VALUES (?, 1) ON CONFLICT(email) DO UPDATE SET is_active = 1',
    ).run(email);
    res.status(201).json({ message: 'নিউজলেটার সাবস্ক্রিপশন সফল হয়েছে।' });
  });

  app.post('/api/public/contact', (req, res) => {
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const phone = sanitizePlainText(req.body?.phone, 40);
    const subject = sanitizePlainText(req.body?.subject, 160);
    const message = sanitizePlainText(req.body?.message, 2500);

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || subject.length < 2 || message.length < 5) {
      res.status(400).json({ error: 'অনুগ্রহ করে সকল প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।' });
      return;
    }

    db.prepare(
      'INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)',
    ).run(name, email, phone, subject, message);

    res.status(201).json({ message: 'আপনার বার্তা সফলভাবে পাঠানো হয়েছে।' });
  });

  app.post('/api/public/reporter-application', (req, res) => {
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const phone = sanitizePlainText(req.body?.phone, 40);
    const location = sanitizePlainText(req.body?.location, 100);
    const experience = sanitizePlainText(req.body?.experience, 2000);

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || location.length < 2 || experience.length < 10) {
      res.status(400).json({ error: 'অনুগ্রহ করে সকল প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।' });
      return;
    }

    db.prepare(
      'INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)',
    ).run(
      name,
      email,
      phone,
      `[প্রতিবেদক আবেদন] ${location}`,
      `আগ্রহী এলাকা: ${location}\nফোন: ${phone || 'প্রদান করা হয়নি'}\n\nঅভিজ্ঞতা ও বিবরণ:\n${experience}`,
    );

    res.status(201).json({
      message: 'আপনার প্রতিবেদক আবেদনটি বার্তাকক্ষে জমা হয়েছে। অ্যাডমিন যাচাই করে অ্যাকাউন্ট অনুমোদন করবেন।',
    });
  });

  app.get('/api/public/gallery', (_req, res) => {
    const photos = db
      .prepare("SELECT * FROM media_gallery WHERE media_type = 'photo' ORDER BY created_at DESC LIMIT 60")
      .all();
    const videos = db
      .prepare(
        `SELECT n.id, n.title, n.slug, n.summary, n.featured_image, n.video_url, n.published_at,
                c.name_bn as category_name
         FROM news n
         JOIN categories c ON n.category_id = c.id
         WHERE n.status = 'published' AND n.news_type = 'video'
         ORDER BY COALESCE(n.published_at, n.created_at) DESC LIMIT 30`,
      )
      .all();
    res.json({ photos, videos });
  });

  // ---------------------------------------------------------------------------
  // 4. REPORTER & NEWSROOM SUBMISSION ENDPOINTS
  // ---------------------------------------------------------------------------

  app.get('/api/newsroom/my-submissions', requireAuth, (req: AuthRequest, res) => {
    const rows = db
      .prepare(
        `SELECT n.*, c.name_bn as category_name, c.slug as category_slug
         FROM news n
         JOIN categories c ON n.category_id = c.id
         WHERE n.author_user_id = ?
         ORDER BY n.updated_at DESC, n.id DESC
         LIMIT 100`,
      )
      .all(req.user!.id);
    res.json({ items: rows });
  });

  app.post('/api/newsroom/news', requireAuth, (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const isEditorialAdmin = ['super_admin', 'admin', 'editor'].includes(user.role);

      const title = sanitizePlainText(req.body?.title, 260);
      const subtitle = sanitizePlainText(req.body?.subtitle, 260);
      const summary = sanitizePlainText(req.body?.summary, 600);
      const contentHtml = sanitizeRichHtml(String(req.body?.content_html || ''));
      const featuredImage = sanitizePlainText(req.body?.featured_image, 500);
      const featuredCaption = sanitizePlainText(req.body?.featured_caption, 260);
      const categoryId = Number(req.body?.category_id);
      const location = sanitizePlainText(req.body?.location, 100) || 'বাংলাদেশ';
      const newsType = ['article', 'video', 'photo'].includes(req.body?.news_type)
        ? req.body.news_type
        : 'article';
      const videoUrl = sanitizePlainText(req.body?.video_url, 400);
      const galleryImages = Array.isArray(req.body?.gallery_images)
        ? req.body.gallery_images.filter((u: unknown) => typeof u === 'string' && isValidSafeUrl(u, true)).slice(0, 20)
        : [];

      if (title.length < 5) {
        res.status(400).json({ error: 'সংবাদের শিরোনাম কমপক্ষে ৫ অক্ষরের হতে হবে।' });
        return;
      }
      if (summary.length < 10) {
        res.status(400).json({ error: 'সংক্ষিপ্ত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে।' });
        return;
      }
      if (!contentHtml || contentHtml.replace(/<[^>]+>/g, '').trim().length < 15) {
        res.status(400).json({ error: 'বিস্তারিত সংবাদ লিখুন।' });
        return;
      }
      if (!Number.isFinite(categoryId)) {
        res.status(400).json({ error: 'সংবাদের বিভাগ নির্বাচন করুন।' });
        return;
      }
      const categoryExists = db
        .prepare('SELECT id FROM categories WHERE id = ? LIMIT 1')
        .get(categoryId) as { id: number } | undefined;
      if (!categoryExists) {
        res.status(400).json({ error: 'নির্বাচিত বিভাগটি পাওয়া যায়নি।' });
        return;
      }
      if (featuredImage && !isValidSafeUrl(featuredImage, true)) {
        res.status(400).json({ error: 'অবৈধ ছবির লিংক।' });
        return;
      }
      if (videoUrl && !isValidSafeUrl(videoUrl, false)) {
        res.status(400).json({ error: 'অবৈধ ভিডিও লিংক।' });
        return;
      }

      let requestedStatus = sanitizePlainText(req.body?.status, 20) || 'draft';
      if (!isEditorialAdmin) {
        requestedStatus = requestedStatus === 'pending' ? 'pending' : 'draft';
      } else if (!['draft', 'pending', 'published', 'scheduled', 'rejected'].includes(requestedStatus)) {
        requestedStatus = 'draft';
      }

      const scheduledAt =
        requestedStatus === 'scheduled' && req.body?.scheduled_at
          ? new Date(String(req.body.scheduled_at)).toISOString().replace('T', ' ').slice(0, 19)
          : null;
      const publishedAt =
        requestedStatus === 'published'
          ? new Date().toISOString().replace('T', ' ').slice(0, 19)
          : null;

      let reporterId: number | null =
        isEditorialAdmin && Number.isFinite(Number(req.body?.reporter_id)) && Number(req.body?.reporter_id) > 0
          ? Number(req.body.reporter_id)
          : null;

      if (reporterId) {
        const repExists = db
          .prepare('SELECT id FROM reporters WHERE id = ? LIMIT 1')
          .get(reporterId) as { id: number } | undefined;
        if (!repExists) {
          reporterId = null;
        }
      }

      if (!reporterId) {
        const ownReporter = db
          .prepare('SELECT id FROM reporters WHERE user_id = ? LIMIT 1')
          .get(user.id) as { id: number } | undefined;
        if (ownReporter) {
          reporterId = ownReporter.id;
        } else {
          const repInsert = db
            .prepare('INSERT INTO reporters (user_id, name, designation, beat_location, email) VALUES (?, ?, ?, ?, ?)')
            .run(user.id, user.full_name, 'প্রতিবেদক', location, user.email);
          reporterId = Number(repInsert.lastInsertRowid);
        }
      }

      const slug = generateNewsSlug(title, sanitizePlainText(req.body?.slug, 100));
      const isFeatured = isEditorialAdmin && req.body?.is_featured ? 1 : 0;
      const isImportant = isEditorialAdmin && req.body?.is_important ? 1 : 0;
      const isBreaking = isEditorialAdmin && req.body?.is_breaking ? 1 : 0;
      const seoTitle = sanitizePlainText(req.body?.seo_title, 180) || title;
      const seoDescription = sanitizePlainText(req.body?.seo_description, 320) || summary;
      const seoKeywords = sanitizePlainText(req.body?.seo_keywords, 240);

      const inserted = db
        .prepare(
          `INSERT INTO news (
            title, slug, subtitle, summary, content_html, featured_image, featured_caption,
            category_id, location, reporter_id, author_user_id, status,
            is_featured, is_important, is_breaking, news_type, video_url, gallery_images_json,
            published_at, scheduled_at, seo_title, seo_description, seo_keywords
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          title,
          slug,
          subtitle,
          summary,
          contentHtml,
          featuredImage,
          featuredCaption,
          categoryId,
          location,
          reporterId,
          user.id,
          requestedStatus,
          isFeatured,
          isImportant,
          isBreaking,
          newsType,
          videoUrl,
          JSON.stringify(galleryImages),
          publishedAt,
          scheduledAt,
          seoTitle,
          seoDescription,
          seoKeywords,
        );

      const newsId = Number(inserted.lastInsertRowid);

      if (isBreaking && requestedStatus === 'published') {
        db.prepare(
          'INSERT INTO breaking_news (headline, news_slug, is_active, priority, created_by) VALUES (?, ?, 1, 1, ?)',
        ).run(title, slug, user.id);
      }

      if (requestedStatus === 'pending' && !isEditorialAdmin) {
        const editors = db
          .prepare("SELECT id FROM users WHERE role IN ('super_admin', 'admin', 'editor') AND status = 'active'")
          .all() as Array<{ id: number }>;
        const notify = db.prepare(
          'INSERT INTO notifications (user_id, title, message, link_path) VALUES (?, ?, ?, ?)',
        );
        for (const ed of editors) {
          notify.run(
            ed.id,
            'নতুন প্রতিবেদন অনুমোদনের অপেক্ষায়',
            `${user.full_name} "${title}" প্রতিবেদনটি জমা দিয়েছেন।`,
            '/admin',
          );
        }
      }

      const created = db.prepare('SELECT * FROM news WHERE id = ?').get(newsId);
      res.status(201).json({ item: created });
    } catch (err) {
      console.error('Create news error:', err);
      res.status(500).json({ error: 'সংবাদ সংরক্ষণ করা যায়নি।' });
    }
  });

  app.put('/api/newsroom/news/:id', requireAuth, (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const newsId = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(newsId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'সংবাদটি পাওয়া যায়নি।' });
        return;
      }

      const isEditorialAdmin = ['super_admin', 'admin', 'editor'].includes(user.role);
      if (!isEditorialAdmin) {
        if (Number(existing['author_user_id']) !== user.id) {
          res.status(403).json({ error: 'অন্যের প্রতিবেদন সম্পাদনার অনুমতি নেই।' });
          return;
        }
        if (existing['status'] === 'published') {
          res.status(403).json({ error: 'প্রকাশিত সংবাদ সম্পাদনার জন্য সম্পাদকের সাথে যোগাযোগ করুন।' });
          return;
        }
      }

      const title = sanitizePlainText(req.body?.title, 260) || String(existing['title']);
      const subtitle = sanitizePlainText(req.body?.subtitle, 260);
      const summary = sanitizePlainText(req.body?.summary, 600) || String(existing['summary']);
      const contentHtml =
        typeof req.body?.content_html === 'string'
          ? sanitizeRichHtml(req.body.content_html)
          : String(existing['content_html']);
      const featuredImage =
        typeof req.body?.featured_image === 'string'
          ? sanitizePlainText(req.body.featured_image, 500)
          : String(existing['featured_image'] || '');
      const featuredCaption =
        typeof req.body?.featured_caption === 'string'
          ? sanitizePlainText(req.body.featured_caption, 260)
          : String(existing['featured_caption'] || '');
      const categoryId = Number(req.body?.category_id || existing['category_id']);
      const location = sanitizePlainText(req.body?.location, 100) || String(existing['location']);
      const newsType = ['article', 'video', 'photo'].includes(req.body?.news_type)
        ? req.body.news_type
        : String(existing['news_type']);
      const videoUrl =
        typeof req.body?.video_url === 'string'
          ? sanitizePlainText(req.body.video_url, 400)
          : String(existing['video_url'] || '');
      const galleryImagesJson = Array.isArray(req.body?.gallery_images)
        ? JSON.stringify(
            req.body.gallery_images.filter((u: unknown) => typeof u === 'string' && isValidSafeUrl(u, true)).slice(0, 20),
          )
        : String(existing['gallery_images_json'] || '[]');

      let nextStatus = sanitizePlainText(req.body?.status, 20) || String(existing['status']);
      if (!isEditorialAdmin) {
        nextStatus = nextStatus === 'pending' ? 'pending' : 'draft';
      } else if (!['draft', 'pending', 'published', 'scheduled', 'rejected'].includes(nextStatus)) {
        nextStatus = String(existing['status']);
      }

      const scheduledAt =
        nextStatus === 'scheduled' && req.body?.scheduled_at
          ? new Date(String(req.body.scheduled_at)).toISOString().replace('T', ' ').slice(0, 19)
          : (existing['scheduled_at'] as string | null);

      let publishedAt = existing['published_at'] as string | null;
      if (nextStatus === 'published' && !publishedAt) {
        publishedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
      }

      let reporterId =
        isEditorialAdmin && Number.isFinite(Number(req.body?.reporter_id)) && Number(req.body?.reporter_id) > 0
          ? Number(req.body.reporter_id)
          : (existing['reporter_id'] as number | null);
      if (reporterId) {
        const repExists = db
          .prepare('SELECT id FROM reporters WHERE id = ? LIMIT 1')
          .get(reporterId) as { id: number } | undefined;
        if (!repExists) {
          reporterId = existing['reporter_id'] as number | null;
        }
      }

      const isFeatured = isEditorialAdmin
        ? req.body?.is_featured !== undefined
          ? req.body.is_featured
            ? 1
            : 0
          : Number(existing['is_featured'])
        : Number(existing['is_featured']);
      const isImportant = isEditorialAdmin
        ? req.body?.is_important !== undefined
          ? req.body.is_important
            ? 1
            : 0
          : Number(existing['is_important'])
        : Number(existing['is_important']);
      const isBreaking = isEditorialAdmin
        ? req.body?.is_breaking !== undefined
          ? req.body.is_breaking
            ? 1
            : 0
          : Number(existing['is_breaking'])
        : Number(existing['is_breaking']);

      const seoTitle = sanitizePlainText(req.body?.seo_title, 180) || title;
      const seoDescription = sanitizePlainText(req.body?.seo_description, 320) || summary;
      const seoKeywords = sanitizePlainText(req.body?.seo_keywords, 240);

      db.prepare(
        `UPDATE news SET
          title = ?, subtitle = ?, summary = ?, content_html = ?,
          featured_image = ?, featured_caption = ?, category_id = ?, location = ?,
          reporter_id = ?, status = ?, is_featured = ?, is_important = ?, is_breaking = ?,
          news_type = ?, video_url = ?, gallery_images_json = ?,
          published_at = ?, scheduled_at = ?, seo_title = ?, seo_description = ?, seo_keywords = ?,
          updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        title,
        subtitle,
        summary,
        contentHtml,
        featuredImage,
        featuredCaption,
        categoryId,
        location,
        reporterId,
        nextStatus,
        isFeatured,
        isImportant,
        isBreaking,
        newsType,
        videoUrl,
        galleryImagesJson,
        publishedAt,
        scheduledAt,
        seoTitle,
        seoDescription,
        seoKeywords,
        newsId,
      );

      if (isEditorialAdmin && existing['author_user_id'] && existing['status'] !== nextStatus) {
        const statusBn =
          nextStatus === 'published'
            ? 'প্রকাশিত হয়েছে'
            : nextStatus === 'rejected'
              ? 'বাতিল/সংশোধনের জন্য ফেরত পাঠানো হয়েছে'
              : 'হালনাগাদ করা হয়েছে';
        db.prepare(
          'INSERT INTO notifications (user_id, title, message, link_path) VALUES (?, ?, ?, ?)',
        ).run(
          Number(existing['author_user_id']),
          `প্রতিবেদনের অবস্থা: ${statusBn}`,
          `"${title}" প্রতিবেদনটি ${statusBn}।`,
          '/reporter',
        );
      }

      const updated = db.prepare('SELECT * FROM news WHERE id = ?').get(newsId);
      res.json({ item: updated });
    } catch (err) {
      console.error('Update news error:', err);
      res.status(500).json({ error: 'সংবাদ হালনাগাদ করা যায়নি।' });
    }
  });

  app.delete('/api/newsroom/news/:id', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const newsId = Number(req.params.id);
    const existing = db.prepare('SELECT id, author_user_id, status FROM news WHERE id = ?').get(newsId) as
      | { id: number; author_user_id: number | null; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'সংবাদটি পাওয়া যায়নি।' });
      return;
    }
    const isEditorialAdmin = ['super_admin', 'admin', 'editor'].includes(user.role);
    if (!isEditorialAdmin && (existing.author_user_id !== user.id || existing.status !== 'draft')) {
      res.status(403).json({ error: 'এই সংবাদটি মুছে ফেলার অনুমতি নেই।' });
      return;
    }
    db.prepare('DELETE FROM news WHERE id = ?').run(newsId);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 5. ADMIN DASHBOARD ENDPOINTS
  // ---------------------------------------------------------------------------

  const requireEditorialAdmin = [requireAuth, requireRole(['super_admin', 'admin', 'editor'])];
  const requireSystemAdmin = [requireAuth, requireRole(['super_admin', 'admin'])];

  app.get('/api/admin/analytics', ...requireEditorialAdmin, (_req, res) => {
    promoteScheduledNews();
    expireEndedAdvertisements();
    const publishedCount = (db.prepare("SELECT COUNT(*) as c FROM news WHERE status = 'published'").get() as { c: number }).c;
    const draftCount = (db.prepare("SELECT COUNT(*) as c FROM news WHERE status = 'draft'").get() as { c: number }).c;
    const pendingCount = (db.prepare("SELECT COUNT(*) as c FROM news WHERE status = 'pending'").get() as { c: number }).c;
    const scheduledCount = (db.prepare("SELECT COUNT(*) as c FROM news WHERE status = 'scheduled'").get() as { c: number }).c;
    const totalViews = (db.prepare('SELECT COALESCE(SUM(view_count), 0) as s FROM news').get() as { s: number }).s;
    const categoriesCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
    const reportersCount = (db.prepare('SELECT COUNT(*) as c FROM reporters').get() as { c: number }).c;
    const pendingCommentsCount = (db.prepare("SELECT COUNT(*) as c FROM comments WHERE status = 'pending'").get() as { c: number }).c;
    const unreadMessagesCount = (db.prepare("SELECT COUNT(*) as c FROM contact_messages WHERE status = 'unread'").get() as { c: number }).c;
    const subscribersCount = (db.prepare('SELECT COUNT(*) as c FROM newsletter_subscribers WHERE is_active = 1').get() as { c: number }).c;
    const activeAdsCount = (db.prepare("SELECT COUNT(*) as c FROM advertisements WHERE is_active = 1 AND status = 'active'").get() as { c: number }).c;
    const totalAdImpressions = (db.prepare('SELECT COALESCE(SUM(impressions), 0) as s FROM advertisements').get() as { s: number }).s;
    const totalAdClicks = (db.prepare('SELECT COALESCE(SUM(clicks), 0) as s FROM advertisements').get() as { s: number }).s;

    const recentNews = db
      .prepare(
        `SELECT n.id, n.title, n.slug, n.status, n.view_count, n.updated_at, c.name_bn as category_name, r.name as reporter_name
         FROM news n
         JOIN categories c ON n.category_id = c.id
         LEFT JOIN reporters r ON n.reporter_id = r.id
         ORDER BY n.updated_at DESC LIMIT 8`,
      )
      .all();

    const topViewed = db
      .prepare(
        `SELECT n.id, n.title, n.slug, n.view_count, c.name_bn as category_name
         FROM news n
         JOIN categories c ON n.category_id = c.id
         WHERE n.status = 'published'
         ORDER BY n.view_count DESC LIMIT 6`,
      )
      .all();

    res.json({
      stats: {
        publishedCount,
        draftCount,
        pendingCount,
        scheduledCount,
        totalViews,
        categoriesCount,
        reportersCount,
        pendingCommentsCount,
        unreadMessagesCount,
        subscribersCount,
        activeAdsCount,
        totalAdImpressions,
        totalAdClicks,
      },
      recentNews,
      topViewed,
    });
  });

  app.get('/api/admin/news', ...requireEditorialAdmin, (req, res) => {
    promoteScheduledNews();
    const status = sanitizePlainText(req.query.status, 20);
    const q = sanitizePlainText(req.query.q, 120);
    const where: string[] = ['1=1'];
    const params: (string | number)[] = [];
    if (status && ['draft', 'pending', 'published', 'scheduled', 'rejected'].includes(status)) {
      where.push('n.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(n.title LIKE ? OR n.location LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const items = db
      .prepare(
        `SELECT n.*, c.name_bn as category_name, c.slug as category_slug, r.name as reporter_name
         FROM news n
         JOIN categories c ON n.category_id = c.id
         LEFT JOIN reporters r ON n.reporter_id = r.id
         WHERE ${where.join(' AND ')}
         ORDER BY n.updated_at DESC, n.id DESC
         LIMIT 200`,
      )
      .all(...params);
    res.json({ items });
  });

  // Categories CRUD
  app.post('/api/admin/categories', ...requireEditorialAdmin, (req, res) => {
    const nameBn = sanitizePlainText(req.body?.name_bn, 80);
    const nameEn = sanitizePlainText(req.body?.name_en, 80) || nameBn;
    const slug = sanitizePlainText(req.body?.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const description = sanitizePlainText(req.body?.description, 240);
    const parentId = Number.isFinite(Number(req.body?.parent_id)) && Number(req.body?.parent_id) > 0
      ? Number(req.body.parent_id)
      : null;
    const isRegion = req.body?.is_region ? 1 : 0;
    const displayOrder = Number(req.body?.display_order || 50);
    if (!nameBn || !slug) {
      res.status(400).json({ error: 'বিভাগের বাংলা নাম ও স্লাগ প্রয়োজন।' });
      return;
    }
    try {
      const r = db
        .prepare(
          'INSERT INTO categories (parent_id, name_bn, name_en, slug, description, is_region, display_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(parentId, nameBn, nameEn, slug, description, isRegion, displayOrder);
      res.status(201).json({ id: Number(r.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'এই স্লাগটি ইতিমধ্যেই ব্যবহৃত হয়েছে।' });
    }
  });

  app.put('/api/admin/categories/:id', ...requireEditorialAdmin, (req, res) => {
    const id = Number(req.params.id);
    const nameBn = sanitizePlainText(req.body?.name_bn, 80);
    const nameEn = sanitizePlainText(req.body?.name_en, 80);
    const description = sanitizePlainText(req.body?.description, 240);
    const isActive = req.body?.is_active === false ? 0 : 1;
    const displayOrder = Number(req.body?.display_order || 0);
    db.prepare(
      'UPDATE categories SET name_bn = ?, name_en = ?, description = ?, is_active = ?, display_order = ? WHERE id = ?',
    ).run(nameBn, nameEn, description, isActive, displayOrder, id);
    res.json({ ok: true });
  });

  app.delete('/api/admin/categories/:id', ...requireSystemAdmin, (req, res) => {
    const id = Number(req.params.id);
    const inUse = (db.prepare('SELECT COUNT(*) as c FROM news WHERE category_id = ?').get(id) as { c: number }).c;
    if (inUse > 0) {
      res.status(400).json({ error: 'এই বিভাগে সংবাদ রয়েছে, তাই মুছে ফেলা যাবে না।' });
      return;
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Breaking news CRUD
  app.get('/api/admin/breaking', ...requireEditorialAdmin, (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM breaking_news ORDER BY priority ASC, id DESC').all() });
  });

  app.post('/api/admin/breaking', ...requireEditorialAdmin, (req: AuthRequest, res) => {
    const headline = sanitizePlainText(req.body?.headline, 240);
    const newsSlug = sanitizePlainText(req.body?.news_slug, 120);
    const externalUrl = sanitizePlainText(req.body?.external_url, 300);
    const priority = Number(req.body?.priority || 1);
    if (!headline) {
      res.status(400).json({ error: 'ব্রেকিং নিউজের শিরোনাম লিখুন।' });
      return;
    }
    const r = db
      .prepare(
        'INSERT INTO breaking_news (headline, news_slug, external_url, is_active, priority, created_by) VALUES (?, ?, ?, 1, ?, ?)',
      )
      .run(headline, newsSlug, externalUrl, priority, req.user!.id);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  app.put('/api/admin/breaking/:id', ...requireEditorialAdmin, (req, res) => {
    const id = Number(req.params.id);
    const isActive = req.body?.is_active ? 1 : 0;
    const headline = sanitizePlainText(req.body?.headline, 240);
    if (headline) {
      db.prepare('UPDATE breaking_news SET headline = ?, is_active = ? WHERE id = ?').run(headline, isActive, id);
    } else {
      db.prepare('UPDATE breaking_news SET is_active = ? WHERE id = ?').run(isActive, id);
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/breaking/:id', ...requireEditorialAdmin, (req, res) => {
    db.prepare('DELETE FROM breaking_news WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Advertisers CRUD
  app.get('/api/admin/advertisers', ...requireSystemAdmin, (_req, res) => {
    const items = db
      .prepare(
        `SELECT adv.*,
                (SELECT COUNT(*) FROM advertisements a WHERE a.advertiser_id = adv.id) as campaigns_count,
                (SELECT COALESCE(SUM(a.campaign_price), 0) FROM advertisements a WHERE a.advertiser_id = adv.id) as total_spend
         FROM advertisers adv
         ORDER BY adv.id DESC`,
      )
      .all();
    res.json({ items });
  });

  app.post('/api/admin/advertisers', ...requireSystemAdmin, (req, res) => {
    const name = sanitizePlainText(req.body?.name, 140);
    const company = sanitizePlainText(req.body?.company, 160);
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const phone = sanitizePlainText(req.body?.phone, 40);
    const address = sanitizePlainText(req.body?.address, 240);
    const notes = sanitizePlainText(req.body?.notes, 500);
    if (!name) {
      res.status(400).json({ error: 'বিজ্ঞাপনদাতার নাম লিখুন।' });
      return;
    }
    const r = db
      .prepare(
        'INSERT INTO advertisers (name, company, email, phone, address, notes, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
      )
      .run(name, company, email, phone, address, notes);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  app.put('/api/admin/advertisers/:id', ...requireSystemAdmin, (req, res) => {
    const id = Number(req.params.id);
    const name = sanitizePlainText(req.body?.name, 140);
    const company = sanitizePlainText(req.body?.company, 160);
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const phone = sanitizePlainText(req.body?.phone, 40);
    const address = sanitizePlainText(req.body?.address, 240);
    const notes = sanitizePlainText(req.body?.notes, 500);
    const isActive = req.body?.is_active === false ? 0 : 1;
    db.prepare(
      "UPDATE advertisers SET name = ?, company = ?, email = ?, phone = ?, address = ?, notes = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(name, company, email, phone, address, notes, isActive, id);
    res.json({ ok: true });
  });

  app.delete('/api/admin/advertisers/:id', ...requireSystemAdmin, (req, res) => {
    db.prepare('DELETE FROM advertisers WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Advertisements CRUD & Analytics
  const VALID_AD_POSITIONS = new Set([
    'header_banner',
    'homepage_top',
    'homepage_sidebar',
    'between_sections',
    'article_top',
    'article_middle',
    'article_bottom',
    'mobile_banner',
    'footer_banner',
  ]);

  app.get('/api/admin/ads', ...requireSystemAdmin, (_req, res) => {
    expireEndedAdvertisements();
    const items = db
      .prepare(
        `SELECT a.*, COALESCE(adv.company, adv.name, a.advertiser_name) as resolved_advertiser_name
         FROM advertisements a
         LEFT JOIN advertisers adv ON a.advertiser_id = adv.id
         ORDER BY a.id DESC`,
      )
      .all();
    res.json({ items });
  });

  app.get('/api/admin/ads/analytics', ...requireSystemAdmin, (_req, res) => {
    expireEndedAdvertisements();
    const campaigns = db
      .prepare(
        `SELECT a.id, a.title, a.position, a.ad_type, a.advertiser_name, a.campaign_price,
                a.start_date, a.end_date, a.status, a.is_active, a.impressions, a.clicks,
                COALESCE(adv.company, adv.name, a.advertiser_name) as resolved_advertiser_name
         FROM advertisements a
         LEFT JOIN advertisers adv ON a.advertiser_id = adv.id
         ORDER BY a.impressions DESC, a.id DESC`,
      )
      .all() as Array<{
        id: number;
        title: string;
        position: string;
        ad_type: string;
        impressions: number;
        clicks: number;
        status: string;
        is_active: number;
        campaign_price: number;
      }>;

    const activeCampaigns = campaigns.filter((c) => c.is_active === 1 && c.status === 'active').length;
    const totalImpressions = campaigns.reduce((sum, c) => sum + Number(c.impressions || 0), 0);
    const totalClicks = campaigns.reduce((sum, c) => sum + Number(c.clicks || 0), 0);
    const ctr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

    const dailyStats = db
      .prepare(
        `SELECT d.event_date as date,
                COALESCE(imp.cnt, 0) as impressions,
                COALESCE(clk.cnt, 0) as clicks
         FROM (
           SELECT event_date FROM ad_impressions WHERE event_date >= date('now', '-30 days')
           UNION
           SELECT event_date FROM ad_clicks WHERE event_date >= date('now', '-30 days')
         ) d
         LEFT JOIN (
           SELECT event_date, COUNT(*) as cnt FROM ad_impressions GROUP BY event_date
         ) imp ON imp.event_date = d.event_date
         LEFT JOIN (
           SELECT event_date, COUNT(*) as cnt FROM ad_clicks GROUP BY event_date
         ) clk ON clk.event_date = d.event_date
         ORDER BY d.event_date DESC
         LIMIT 30`,
      )
      .all();

    const monthlyStats = db
      .prepare(
        `SELECT m.month,
                COALESCE(imp.cnt, 0) as impressions,
                COALESCE(clk.cnt, 0) as clicks
         FROM (
           SELECT substr(event_date, 1, 7) as month FROM ad_impressions
           UNION
           SELECT substr(event_date, 1, 7) as month FROM ad_clicks
         ) m
         LEFT JOIN (
           SELECT substr(event_date, 1, 7) as month, COUNT(*) as cnt FROM ad_impressions GROUP BY substr(event_date, 1, 7)
         ) imp ON imp.month = m.month
         LEFT JOIN (
           SELECT substr(event_date, 1, 7) as month, COUNT(*) as cnt FROM ad_clicks GROUP BY substr(event_date, 1, 7)
         ) clk ON clk.month = m.month
         ORDER BY m.month DESC
         LIMIT 12`,
      )
      .all();

    res.json({
      summary: {
        totalCampaigns: campaigns.length,
        activeCampaigns,
        totalImpressions,
        totalClicks,
        ctr,
      },
      campaigns,
      dailyStats,
      monthlyStats,
    });
  });

  app.post('/api/admin/ads', ...requireSystemAdmin, (req, res) => {
    const title = sanitizePlainText(req.body?.title, 160);
    const position = sanitizePlainText(req.body?.position, 40);
    const adType = ['image', 'html', 'adsense'].includes(req.body?.ad_type) ? req.body.ad_type : 'image';
    const advertiserId = Number.isFinite(Number(req.body?.advertiser_id)) && Number(req.body?.advertiser_id) > 0
      ? Number(req.body.advertiser_id)
      : null;
    let advertiserName = sanitizePlainText(req.body?.advertiser_name, 140);
    if (advertiserId && !advertiserName) {
      const adv = db.prepare('SELECT name, company FROM advertisers WHERE id = ?').get(advertiserId) as
        | { name: string; company: string }
        | undefined;
      if (adv) advertiserName = adv.company || adv.name;
    }
    const imageUrl = sanitizePlainText(req.body?.image_url, 400);
    const targetUrl = sanitizePlainText(req.body?.target_url, 400);
    const htmlCode = adType === 'html' ? sanitizeHtmlCreative(String(req.body?.html_code || '')) : '';
    const adsenseCode = typeof req.body?.adsense_code === 'string' ? req.body.adsense_code.slice(0, 4000) : '';
    const adsenseSlotId = sanitizePlainText(req.body?.adsense_slot_id, 60);
    const startDate = sanitizePlainText(req.body?.start_date, 20);
    const endDate = sanitizePlainText(req.body?.end_date, 20);
    const campaignPrice = Number.isFinite(Number(req.body?.campaign_price)) ? Math.max(0, Number(req.body.campaign_price)) : 0;

    if (!title || !VALID_AD_POSITIONS.has(position)) {
      res.status(400).json({ error: 'বিজ্ঞাপনের নাম ও সঠিক অবস্থান নির্বাচন করুন।' });
      return;
    }
    if (imageUrl && !isValidSafeUrl(imageUrl, true)) {
      res.status(400).json({ error: 'অবৈধ ব্যানার ছবির লিংক।' });
      return;
    }
    if (targetUrl && !isValidSafeUrl(targetUrl, false)) {
      res.status(400).json({ error: 'অবৈধ টার্গেট লিংক।' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const isExpired = Boolean(endDate && endDate < today);
    const status = isExpired ? 'expired' : 'active';
    const isActive = isExpired ? 0 : 1;

    const r = db
      .prepare(
        `INSERT INTO advertisements (
          advertiser_id, advertiser_name, title, position, ad_type,
          image_url, target_url, html_code, adsense_code, adsense_slot_id,
          start_date, end_date, campaign_price, status, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        advertiserId,
        advertiserName,
        title,
        position,
        adType,
        imageUrl,
        targetUrl,
        htmlCode,
        adsenseCode,
        adsenseSlotId,
        startDate,
        endDate,
        campaignPrice,
        status,
        isActive,
      );
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  app.put('/api/admin/ads/:id', ...requireSystemAdmin, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'বিজ্ঞাপনটি পাওয়া যায়নি।' });
      return;
    }

    const title = req.body?.title !== undefined ? sanitizePlainText(req.body.title, 160) : String(existing['title']);
    const position =
      req.body?.position && VALID_AD_POSITIONS.has(String(req.body.position))
        ? String(req.body.position)
        : String(existing['position']);
    const adType = ['image', 'html', 'adsense'].includes(req.body?.ad_type)
      ? req.body.ad_type
      : String(existing['ad_type']);
    const advertiserId =
      req.body?.advertiser_id !== undefined
        ? Number(req.body.advertiser_id) > 0
          ? Number(req.body.advertiser_id)
          : null
        : (existing['advertiser_id'] as number | null);
    const advertiserName =
      req.body?.advertiser_name !== undefined
        ? sanitizePlainText(req.body.advertiser_name, 140)
        : String(existing['advertiser_name'] || '');
    const imageUrl =
      req.body?.image_url !== undefined
        ? sanitizePlainText(req.body.image_url, 400)
        : String(existing['image_url'] || '');
    const targetUrl =
      req.body?.target_url !== undefined
        ? sanitizePlainText(req.body.target_url, 400)
        : String(existing['target_url'] || '');
    const htmlCode =
      req.body?.html_code !== undefined
        ? sanitizeHtmlCreative(String(req.body.html_code || ''))
        : String(existing['html_code'] || '');
    const adsenseSlotId =
      req.body?.adsense_slot_id !== undefined
        ? sanitizePlainText(req.body.adsense_slot_id, 60)
        : String(existing['adsense_slot_id'] || '');
    const startDate =
      req.body?.start_date !== undefined
        ? sanitizePlainText(req.body.start_date, 20)
        : String(existing['start_date'] || '');
    const endDate =
      req.body?.end_date !== undefined
        ? sanitizePlainText(req.body.end_date, 20)
        : String(existing['end_date'] || '');
    const campaignPrice =
      req.body?.campaign_price !== undefined && Number.isFinite(Number(req.body.campaign_price))
        ? Math.max(0, Number(req.body.campaign_price))
        : Number(existing['campaign_price'] || 0);

    let nextStatus = String(existing['status'] || 'active');
    if (['active', 'paused', 'expired', 'disabled'].includes(req.body?.status)) {
      nextStatus = req.body.status;
    } else if (req.body?.is_active !== undefined) {
      nextStatus = req.body.is_active ? 'active' : 'paused';
    }
    const today = new Date().toISOString().slice(0, 10);
    if (endDate && endDate < today && nextStatus === 'active') {
      nextStatus = 'expired';
    }
    const isActive = nextStatus === 'active' ? 1 : 0;

    db.prepare(
      `UPDATE advertisements SET
        advertiser_id = ?, advertiser_name = ?, title = ?, position = ?, ad_type = ?,
        image_url = ?, target_url = ?, html_code = ?, adsense_slot_id = ?,
        start_date = ?, end_date = ?, campaign_price = ?, status = ?, is_active = ?,
        updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      advertiserId,
      advertiserName,
      title,
      position,
      adType,
      imageUrl,
      targetUrl,
      htmlCode,
      adsenseSlotId,
      startDate,
      endDate,
      campaignPrice,
      nextStatus,
      isActive,
      id,
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/ads/:id', ...requireSystemAdmin, (req, res) => {
    db.prepare('DELETE FROM advertisements WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Reporters CRUD
  app.get('/api/admin/reporters', ...requireEditorialAdmin, (_req, res) => {
    const items = db
      .prepare(
        `SELECT r.*, u.email as user_email, u.role as user_role, u.status as user_status,
                (SELECT COUNT(*) FROM news n WHERE n.reporter_id = r.id) as articles_count
         FROM reporters r
         LEFT JOIN users u ON r.user_id = u.id
         ORDER BY r.id DESC`,
      )
      .all();
    res.json({ items });
  });

  app.put('/api/admin/reporters/:id', ...requireSystemAdmin, (req, res) => {
    const id = Number(req.params.id);
    const name = sanitizePlainText(req.body?.name, 120);
    const designation = sanitizePlainText(req.body?.designation, 120);
    const beatLocation = sanitizePlainText(req.body?.beat_location, 120);
    const phone = sanitizePlainText(req.body?.phone, 40);
    const bio = sanitizePlainText(req.body?.bio, 400);
    const isActive = req.body?.is_active === false ? 0 : 1;
    db.prepare(
      'UPDATE reporters SET name = ?, designation = ?, beat_location = ?, phone = ?, bio = ?, is_active = ? WHERE id = ?',
    ).run(name, designation, beatLocation, phone, bio, isActive, id);
    res.json({ ok: true });
  });

  // Comments Moderation
  app.get('/api/admin/comments', ...requireEditorialAdmin, (_req, res) => {
    const items = db
      .prepare(
        `SELECT cm.*, n.title as news_title, n.slug as news_slug
         FROM comments cm
         JOIN news n ON cm.news_id = n.id
         ORDER BY cm.created_at DESC LIMIT 200`,
      )
      .all();
    res.json({ items });
  });

  app.put('/api/admin/comments/:id', ...requireEditorialAdmin, (req, res) => {
    const status = ['approved', 'rejected', 'pending'].includes(req.body?.status)
      ? req.body.status
      : 'approved';
    db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    res.json({ ok: true });
  });

  app.delete('/api/admin/comments/:id', ...requireEditorialAdmin, (req, res) => {
    db.prepare('DELETE FROM comments WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Media Gallery
  app.get('/api/admin/media', ...requireEditorialAdmin, (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM media_gallery ORDER BY created_at DESC LIMIT 200').all() });
  });

  app.delete('/api/admin/media/:id', ...requireEditorialAdmin, (req, res) => {
    db.prepare('DELETE FROM media_gallery WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Users & Reporters Management
  app.get('/api/admin/users', ...requireSystemAdmin, (_req, res) => {
    const users = db
      .prepare('SELECT id, email, full_name, role, status, avatar_url, created_at FROM users ORDER BY id ASC')
      .all();
    const reporters = db.prepare('SELECT * FROM reporters ORDER BY id DESC').all();
    res.json({ users, reporters });
  });

  app.post('/api/admin/users', ...requireSystemAdmin, (req: AuthRequest, res) => {
    try {
      const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
      const fullName = sanitizePlainText(req.body?.full_name, 120);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = ['super_admin', 'admin', 'editor', 'reporter'].includes(req.body?.role)
        ? (req.body.role as UserRole)
        : 'reporter';
      const designation = sanitizePlainText(req.body?.designation, 120) || 'নিজস্ব প্রতিবেদক';
      const beatLocation = sanitizePlainText(req.body?.beat_location, 120) || 'বাংলাদেশ';
      const phone = sanitizePlainText(req.body?.phone, 40);

      if (role === 'super_admin' && req.user!.role !== 'super_admin') {
        res.status(403).json({ error: 'কেবলমাত্র সুপার অ্যাডমিন নতুন সুপার অ্যাডমিন তৈরি করতে পারেন।' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || password.length < 8) {
        res.status(400).json({ error: 'সঠিক নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।' });
        return;
      }

      const passwordHash = hashPassword(password);
      const inserted = db
        .prepare(
          "INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, ?, 'active')",
        )
        .run(email, passwordHash, fullName, role);
      const userId = Number(inserted.lastInsertRowid);

      db.prepare('INSERT INTO profiles (user_id, phone, location, designation) VALUES (?, ?, ?, ?)').run(
        userId,
        phone,
        beatLocation,
        designation,
      );
      db.prepare(
        'INSERT INTO reporters (user_id, name, designation, beat_location, email, phone) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(userId, fullName, designation, beatLocation, email, phone);

      res.status(201).json({ id: userId });
    } catch {
      res.status(409).json({ error: 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট তৈরি করা আছে।' });
    }
  });

  app.put('/api/admin/users/:id', ...requireSystemAdmin, (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const role = ['super_admin', 'admin', 'editor', 'reporter'].includes(req.body?.role)
      ? req.body.role
      : undefined;
    const status = ['active', 'suspended'].includes(req.body?.status) ? req.body.status : undefined;

    if (id === req.user!.id && status === 'suspended') {
      res.status(400).json({ error: 'নিজের অ্যাকাউন্ট স্থগিত করা যাবে না।' });
      return;
    }
    if (role === 'super_admin' && req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'কেবলমাত্র সুপার অ্যাডমিন অন্য কাউকে সুপার অ্যাডমিন করতে পারেন।' });
      return;
    }
    if (role) {
      db.prepare("UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?").run(role, id);
    }
    if (status) {
      db.prepare("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
    }
    res.json({ ok: true });
  });

  // Site Settings & Social Links
  app.put('/api/admin/settings', ...requireSystemAdmin, (req, res) => {
    const settings = req.body?.settings as Record<string, unknown> | undefined;
    if (settings && typeof settings === 'object') {
      const upsert = db.prepare(
        "INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
      );
      const htmlKeys = new Set([
        'about_html',
        'privacy_html',
        'terms_html',
        'editorial_policy_html',
        'advertise_html',
      ]);
      for (const [k, v] of Object.entries(settings)) {
        if (typeof v !== 'string') continue;
        const safeVal = htmlKeys.has(k) ? sanitizeRichHtml(v) : sanitizePlainText(v, 1000);
        upsert.run(sanitizePlainText(k, 80), safeVal);
      }
    }

    const socialLinks = req.body?.socialLinks as
      | Array<{ id: number; url: string; is_active: boolean | number }>
      | undefined;
    if (Array.isArray(socialLinks)) {
      const updateSocial = db.prepare('UPDATE social_links SET url = ?, is_active = ? WHERE id = ?');
      for (const s of socialLinks) {
        if (!s.url || isValidSafeUrl(s.url, false)) {
          updateSocial.run(sanitizePlainText(s.url, 300), s.is_active ? 1 : 0, Number(s.id));
        }
      }
    }

    res.json({ settings: getAllSettingsMap() });
  });

  app.get('/api/admin/inbox', ...requireSystemAdmin, (_req, res) => {
    const messages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200').all();
    const subscribers = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC LIMIT 500').all();
    res.json({ messages, subscribers });
  });

  app.put('/api/admin/messages/:id', ...requireSystemAdmin, (req, res) => {
    const status = ['unread', 'read', 'replied'].includes(req.body?.status) ? req.body.status : 'read';
    db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 6. SEO: DYNAMIC SITEMAP.XML & ROBOTS.TXT
  // ---------------------------------------------------------------------------

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /reporter\nDisallow: /login\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    promoteScheduledNews();
    const baseUrl = getBaseUrl(req);
    const categories = db.prepare('SELECT slug FROM categories WHERE is_active = 1').all() as Array<{ slug: string }>;
    const articles = db
      .prepare(
        "SELECT slug, updated_at, published_at FROM news WHERE status = 'published' ORDER BY published_at DESC LIMIT 1000",
      )
      .all() as Array<{ slug: string; updated_at: string; published_at: string }>;

    const staticPaths = [
      '',
      '/about',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/editorial-policy',
      '/advertise',
      '/gallery',
      '/photo-gallery',
      '/video-gallery',
      '/archive',
      '/reporter-registration',
    ];
    const urls: string[] = [];

    for (const p of staticPaths) {
      urls.push(`<url><loc>${baseUrl}${p}</loc><changefreq>daily</changefreq><priority>${p === '' ? '1.0' : '0.6'}</priority></url>`);
    }
    for (const c of categories) {
      urls.push(`<url><loc>${baseUrl}/category/${encodeURIComponent(c.slug)}</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`);
    }
    for (const a of articles) {
      const lastmod = (a.updated_at || a.published_at || new Date().toISOString()).slice(0, 10);
      urls.push(`<url><loc>${baseUrl}/news/${encodeURIComponent(a.slug)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`);
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // Always return JSON for unknown /api/* routes instead of plain text/HTML 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API এন্ডপয়েন্ট পাওয়া যায়নি।' });
  });

  // Global JSON error handler so malformed JSON / multer / runtime errors never emit HTML 500
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled Express error:', err);
    if (res.headersSent) return;
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'অবৈধ JSON রিকোয়েস্ট।' });
      return;
    }
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    res.status(status).json({ error: 'সার্ভারে একটি ত্রুটি ঘটেছে।' });
  });

  return app;
}
