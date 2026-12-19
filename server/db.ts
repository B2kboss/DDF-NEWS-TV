import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { OFFICIAL_CATEGORY_TAXONOMY } from './taxonomy.ts';

const isServerless = Boolean(
  process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME'],
);
const DATA_DIR = isServerless
  ? path.join(os.tmpdir(), 'ddf-news-data')
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'ddf_news.db');
export const db = new DatabaseSync(DB_PATH);

try {
  db.exec('PRAGMA journal_mode = WAL;');
} catch {
  // Fallback to default journal mode if WAL is unsupported in serverless /tmp
}
db.exec('PRAGMA foreign_keys = ON;');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'reporter' CHECK (role IN ('super_admin', 'admin', 'editor', 'reporter')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      avatar_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      bio TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      location TEXT DEFAULT 'বাংলাদেশ',
      designation TEXT DEFAULT 'নিজস্ব প্রতিবেদক',
      social_facebook TEXT DEFAULT '',
      social_twitter TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name_bn TEXT NOT NULL,
      name_en TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      is_region INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reporters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      designation TEXT NOT NULL DEFAULT 'নিজস্ব প্রতিবেদক',
      beat_location TEXT NOT NULL DEFAULT 'বাংলাদেশ',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'suspended', 'reported', 'rejected')),
      status_reason TEXT DEFAULT '',
      status_updated_at TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      subtitle TEXT DEFAULT '',
      summary TEXT NOT NULL,
      content_html TEXT NOT NULL,
      featured_image TEXT DEFAULT '',
      featured_caption TEXT DEFAULT '',
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      location TEXT NOT NULL DEFAULT 'বাংলাদেশ',
      reporter_id INTEGER REFERENCES reporters(id) ON DELETE SET NULL,
      author_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'published', 'scheduled', 'rejected')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_important INTEGER NOT NULL DEFAULT 0,
      is_breaking INTEGER NOT NULL DEFAULT 0,
      news_type TEXT NOT NULL DEFAULT 'article' CHECK (news_type IN ('article', 'video', 'photo')),
      video_url TEXT DEFAULT '',
      gallery_images_json TEXT NOT NULL DEFAULT '[]',
      view_count INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      scheduled_at TEXT,
      seo_title TEXT DEFAULT '',
      seo_description TEXT DEFAULT '',
      seo_keywords TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_news_status_published ON news(status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_news_category ON news(category_id);
    CREATE INDEX IF NOT EXISTS idx_news_location ON news(location);
    CREATE INDEX IF NOT EXISTS idx_news_slug ON news(slug);
    CREATE INDEX IF NOT EXISTS idx_news_view_count ON news(view_count DESC);

    CREATE TABLE IF NOT EXISTS breaking_news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headline TEXT NOT NULL,
      news_slug TEXT DEFAULT '',
      external_url TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      priority INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advertisers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      company TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advertisements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advertiser_id INTEGER REFERENCES advertisers(id) ON DELETE SET NULL,
      advertiser_name TEXT DEFAULT '',
      title TEXT NOT NULL,
      position TEXT NOT NULL CHECK (position IN (
        'header_banner', 'homepage_top', 'homepage_sidebar', 'between_sections',
        'article_top', 'article_middle', 'article_bottom', 'mobile_banner', 'footer_banner'
      )),
      ad_type TEXT NOT NULL DEFAULT 'image' CHECK (ad_type IN ('image', 'html', 'adsense')),
      image_url TEXT DEFAULT '',
      target_url TEXT DEFAULT '',
      html_code TEXT DEFAULT '',
      adsense_code TEXT DEFAULT '',
      adsense_slot_id TEXT DEFAULT '',
      start_date TEXT DEFAULT '',
      end_date TEXT DEFAULT '',
      campaign_price REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'expired', 'disabled')),
      is_active INTEGER NOT NULL DEFAULT 1,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_impressions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advertisement_id INTEGER NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
      position TEXT NOT NULL,
      session_hash TEXT NOT NULL,
      event_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ad_impressions_ad_date ON ad_impressions(advertisement_id, event_date);
    CREATE INDEX IF NOT EXISTS idx_ad_impressions_dedup ON ad_impressions(advertisement_id, session_hash, created_at);

    CREATE TABLE IF NOT EXISTS ad_clicks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advertisement_id INTEGER NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
      position TEXT NOT NULL,
      session_hash TEXT NOT NULL,
      event_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ad_clicks_ad_date ON ad_clicks(advertisement_id, event_date);
    CREATE INDEX IF NOT EXISTS idx_ad_clicks_dedup ON ad_clicks(advertisement_id, session_hash, created_at);

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      news_id INTEGER NOT NULL REFERENCES news(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      author_email TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_comments_news_status ON comments(news_id, status);

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      news_id INTEGER REFERENCES news(id) ON DELETE CASCADE,
      path TEXT NOT NULL,
      referrer TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      viewed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS social_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS media_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      caption TEXT DEFAULT '',
      file_url TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'photo' CHECK (media_type IN ('photo', 'video', 'logo', 'ad')),
      category_tag TEXT DEFAULT '',
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link_path TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      subscribed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'replied')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS server_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migration for existing databases lacking parent_id on categories
  const catCols = db.prepare('PRAGMA table_info(categories)').all() as Array<{ name: string }>;
  if (!catCols.some((col) => col.name === 'parent_id')) {
    db.exec('ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;');
  }

  // Safe migration for existing databases lacking moderation status columns on reporters
  const repCols = db.prepare('PRAGMA table_info(reporters)').all() as Array<{ name: string }>;
  if (!repCols.some((col) => col.name === 'status')) {
    db.exec("ALTER TABLE reporters ADD COLUMN status TEXT NOT NULL DEFAULT 'active';");
    db.exec("UPDATE reporters SET status = CASE WHEN is_active = 0 THEN 'suspended' ELSE 'active' END;");
  }
  if (!repCols.some((col) => col.name === 'status_reason')) {
    db.exec("ALTER TABLE reporters ADD COLUMN status_reason TEXT DEFAULT '';");
  }
  if (!repCols.some((col) => col.name === 'status_updated_at')) {
    db.exec("ALTER TABLE reporters ADD COLUMN status_updated_at TEXT DEFAULT '';");
  }

  // Safe non-destructive migration for existing advertisements table lacking new positions/columns
  const adsTableMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'advertisements'")
    .get() as { sql: string } | undefined;
  if (adsTableMeta && (!adsTableMeta.sql.includes('between_sections') || !adsTableMeta.sql.includes('campaign_price'))) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      ALTER TABLE advertisements RENAME TO advertisements_legacy;
      CREATE TABLE advertisements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        advertiser_id INTEGER REFERENCES advertisers(id) ON DELETE SET NULL,
        advertiser_name TEXT DEFAULT '',
        title TEXT NOT NULL,
        position TEXT NOT NULL CHECK (position IN (
          'header_banner', 'homepage_top', 'homepage_sidebar', 'between_sections',
          'article_top', 'article_middle', 'article_bottom', 'mobile_banner', 'footer_banner'
        )),
        ad_type TEXT NOT NULL DEFAULT 'image' CHECK (ad_type IN ('image', 'html', 'adsense')),
        image_url TEXT DEFAULT '',
        target_url TEXT DEFAULT '',
        html_code TEXT DEFAULT '',
        adsense_code TEXT DEFAULT '',
        adsense_slot_id TEXT DEFAULT '',
        start_date TEXT DEFAULT '',
        end_date TEXT DEFAULT '',
        campaign_price REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'expired', 'disabled')),
        is_active INTEGER NOT NULL DEFAULT 1,
        impressions INTEGER NOT NULL DEFAULT 0,
        clicks INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO advertisements (
        id, title, position, ad_type, image_url, target_url, adsense_code,
        start_date, end_date, status, is_active, impressions, clicks, created_at
      )
      SELECT
        id, title, position, ad_type, image_url, target_url, adsense_code,
        start_date, end_date,
        CASE WHEN is_active = 1 THEN 'active' ELSE 'disabled' END,
        is_active, impressions, clicks, created_at
      FROM advertisements_legacy;
      DROP TABLE advertisements_legacy;
      PRAGMA foreign_keys = ON;
    `);
  }

  seedStructuralDefaults();
}

function seedStructuralDefaults(): void {
  const taxonomy = OFFICIAL_CATEGORY_TAXONOMY;

  const upsertCat = db.prepare(
    `INSERT INTO categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(slug) DO UPDATE SET
       parent_id = excluded.parent_id,
       name_bn = excluded.name_bn,
       name_en = excluded.name_en,
       description = excluded.description,
       is_region = excluded.is_region,
       display_order = excluded.display_order,
       is_active = 1`,
  );

  const validSlugs = new Set<string>();
  let orderCounter = 10;

  for (const parent of taxonomy) {
    validSlugs.add(parent.slug);
    upsertCat.run(null, parent.name_bn, parent.name_en, parent.slug, parent.description, parent.is_region, parent.order);
    const parentRow = db.prepare('SELECT id FROM categories WHERE slug = ?').get(parent.slug) as { id: number };
    for (const child of parent.children) {
      validSlugs.add(child.slug);
      upsertCat.run(parentRow.id, child.name_bn, child.name_en, child.slug, child.description, child.is_region, orderCounter++);
    }
  }

  // Deactivate legacy default slugs only if they are outside the official taxonomy and have no articles
  const legacyRows = db.prepare('SELECT id, slug FROM categories').all() as Array<{ id: number; slug: string }>;
  for (const row of legacyRows) {
    if (!validSlugs.has(row.slug)) {
      const used = (db.prepare('SELECT COUNT(*) as c FROM news WHERE category_id = ?').get(row.id) as { c: number }).c;
      if (used === 0) {
        db.prepare('DELETE FROM categories WHERE id = ?').run(row.id);
      }
    }
  }

  const defaultSettings: Record<string, string> = {
    site_name: 'DDF NEWS',
    tagline: 'সত্যের সন্ধানে নির্ভীক ডিজিটাল সংবাদ মাধ্যম',
    logo_url: '/assets/aistudio/image_95f26446.png',
    contact_email: 'ddfnewstv@gmail.com',
    contact_phone: '+880 1700-000000',
    office_address: 'দেওয়ানগঞ্জ বাজার, জামালপুর ও ঢাকা ব্যুরো অফিস, বাংলাদেশ',
    editor_name: 'প্রধান সম্পাদক, DDF NEWS',
    publisher_name: 'DDF NEWS মিডিয়া নেটওয়ার্ক',
    google_verification_code: '',
    adsense_client_id: '',
    adsense_header_unit: '',
    adsense_homepage_unit: '',
    adsense_sidebar_unit: '',
    adsense_in_article_unit: '',
    adsense_mobile_unit: '',
    adsense_footer_unit: '',
    comments_enabled: 'true',
    comments_require_approval: 'true',
    seo_default_title: 'DDF NEWS – বাংলাদেশের নির্ভরযোগ্য ডিজিটাল সংবাদ মাধ্যম',
    seo_default_description: 'দেওয়ানগঞ্জ, জামালপুর, ইসলামপুর, মেলান্দহ সহ সমগ্র বাংলাদেশ ও আন্তর্জাতিক সর্বশেষ সংবাদ পড়ুন DDF NEWS-এ।',
    about_html:
      '<h2>আমাদের সম্পর্কে</h2><p><strong>DDF NEWS</strong> বাংলাদেশের একটি আধুনিক, নিরপেক্ষ ও পেশাদার ডিজিটাল সংবাদ মাধ্যম। দেওয়ানগঞ্জ, জামালপুর, ইসলামপুর ও মেলান্দহসহ সমগ্র বাংলাদেশের তৃণমূল থেকে জাতীয় এবং আন্তর্জাতিক অঙ্গনের নির্ভুল ও দ্রুততম সংবাদ পরিবেশনে আমরা প্রতিশ্রুতিবদ্ধ।</p><p>আমাদের লক্ষ্য হলো বস্তুনিষ্ঠ সাংবাদিকতার মাধ্যমে পাঠকের কাছে যাচাইকৃত তথ্য পৌঁছে দেওয়া এবং জনস্বার্থ সংশ্লিষ্ট বিষয়গুলো দায়িত্বশীলভাবে তুলে ধরা।</p>',
    privacy_html:
      '<h2>গোপনীয়তা নীতি (Privacy Policy)</h2><p>DDF NEWS পাঠকদের ব্যক্তিগত তথ্যের গোপনীয়তা রক্ষায় সর্বোচ্চ গুরুত্ব দেয়। নিউজলেটার সাবস্ক্রিপশন, মন্তব্য বা যোগাযোগ ফর্মের মাধ্যমে সংগৃহীত নাম ও ইমেইল কেবলমাত্র সংবাদ সেবা প্রদানের উদ্দেশ্যে ব্যবহৃত হয় এবং কোনো তৃতীয় পক্ষের কাছে বিক্রি বা হস্তান্তর করা হয় না।</p>',
    terms_html:
      '<h2>ব্যবহারের শর্তাবলী (Terms and Conditions)</h2><p>DDF NEWS-এ প্রকাশিত সকল সংবাদ, ছবি, ভিডিও ও প্রতিবেদন কপিরাইট আইনের আওতাভুক্ত। পূর্বানুমতি ব্যতীত বাণিজ্যিক উদ্দেশ্যে কোনো কনটেন্ট পুনঃপ্রকাশ করা যাবে না। পাঠক মন্তব্যে শালীনতা ও আইনানুগ ভাষা বজায় রাখা বাধ্যতামূলক।</p>',
    editorial_policy_html:
      '<h2>সম্পাদকীয় নীতিমালা (Editorial Policy)</h2><p>DDF NEWS সত্যতা, নিরপেক্ষতা, ভারসাম্য এবং সূত্রের যাচাইকরণ—এই চার স্তম্ভের ওপর ভিত্তি করে সংবাদ প্রকাশ করে। কোনো সংবাদের তথ্যগত ত্রুটি নজরে এলে তা দ্রুত সংশোধন ও স্পষ্টীকরণ প্রকাশ করা আমাদের সম্পাদকীয় অঙ্গীকার।</p>',
    advertise_html:
      '<h2>বিজ্ঞাপন দিন (Advertise With Us)</h2><p>দেওয়ানগঞ্জ, জামালপুর ও সমগ্র বাংলাদেশের পাঠকদের কাছে আপনার ব্র্যান্ড, প্রতিষ্ঠান বা পণ্য পৌঁছে দিতে DDF NEWS-এ বিজ্ঞাপন দিন। হেডার ব্যানার, হোমপেজ টপ, সাইডবার এবং আর্টিকেল পেজের প্রিমিয়াম স্লটসমূহ আমাদের বিজ্ঞাপন ব্যবস্থাপনার মাধ্যমে সরাসরি পরিচালিত হয়।</p>',
  };

  const upsertSetting = db.prepare(
    'INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)',
  );
  for (const [key, value] of Object.entries(defaultSettings)) {
    upsertSetting.run(key, value);
  }

  // Ensure initial placeholder defaults are upgraded to user's official logo & contact info
  db.prepare(
    "UPDATE site_settings SET value = '/assets/aistudio/image_95f26446.png' WHERE key = 'logo_url' AND value = ''",
  ).run();
  db.prepare(
    "UPDATE site_settings SET value = 'ddfnewstv@gmail.com' WHERE key = 'contact_email' AND value = 'newsroom@ddfnews.com'",
  ).run();

  const socialCount = (db.prepare('SELECT COUNT(*) as c FROM social_links').get() as { c: number }).c;
  if (socialCount === 0) {
    const socials = [
      { platform: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/DDFNEWS/', order: 1 },
      { platform: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@ddfnewstv', order: 2 },
      { platform: 'twitter', label: 'X (Twitter)', url: 'https://x.com', order: 3 },
      { platform: 'instagram', label: 'Instagram', url: 'https://instagram.com', order: 4 },
      { platform: 'whatsapp', label: 'WhatsApp', url: 'https://whatsapp.com', order: 5 },
    ];
    const insertSocial = db.prepare(
      'INSERT INTO social_links (platform, label, url, is_active, display_order) VALUES (?, ?, ?, 1, ?)',
    );
    for (const s of socials) {
      insertSocial.run(s.platform, s.label, s.url, s.order);
    }
  } else {
    db.prepare(
      "UPDATE social_links SET url = 'https://www.facebook.com/DDFNEWS/' WHERE platform = 'facebook' AND url = 'https://facebook.com'",
    ).run();
    db.prepare(
      "UPDATE social_links SET url = 'https://www.youtube.com/@ddfnewstv' WHERE platform = 'youtube' AND url = 'https://youtube.com'",
    ).run();
  }
}

export function promoteScheduledNews(): void {
  db.prepare(`
    UPDATE news
    SET status = 'published',
        published_at = COALESCE(published_at, scheduled_at, datetime('now')),
        updated_at = datetime('now')
    WHERE status = 'scheduled'
      AND scheduled_at IS NOT NULL
      AND scheduled_at <= datetime('now')
  `).run();
}

export function expireEndedAdvertisements(): void {
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`
    UPDATE advertisements
    SET status = 'expired',
        is_active = 0,
        updated_at = datetime('now')
    WHERE end_date IS NOT NULL
      AND end_date != ''
      AND end_date < ?
      AND status != 'expired'
  `).run(today);
}
