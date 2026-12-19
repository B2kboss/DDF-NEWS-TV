import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser, UserRole } from './auth.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';
import { OFFICIAL_CATEGORY_TAXONOMY } from './taxonomy.ts';

function requireClient(): SupabaseClient {
  const client = getSupabaseAdmin();
  if (!client) {
    throw new Error('Supabase admin client is not configured.');
  }
  return client;
}

function boolToInt(val: unknown): number {
  return val === true || val === 'true' || val === 1 || val === '1' ? 1 : 0;
}

function safeLikeTerm(raw: string): string {
  // Strip PostgREST filter syntax delimiters and wildcards from user search input
  return raw.replace(/[,()%*\\]/g, ' ').trim();
}

function flattenNewsRow(row: Record<string, unknown>): Record<string, unknown> {
  const cat = (row['categories'] || null) as Record<string, unknown> | null;
  const rep = (row['reporters'] || null) as Record<string, unknown> | null;
  const galleryRaw = row['gallery_images'];
  const galleryJson = Array.isArray(galleryRaw)
    ? JSON.stringify(galleryRaw)
    : typeof galleryRaw === 'string'
      ? galleryRaw
      : '[]';

  const { categories: _c, reporters: _r, gallery_images: _g, ...rest } = row;
  return {
    ...rest,
    is_featured: boolToInt(rest['is_featured']),
    is_important: boolToInt(rest['is_important']),
    is_breaking: boolToInt(rest['is_breaking']),
    view_count: Number(rest['view_count'] || 0),
    gallery_images_json: galleryJson,
    category_id: Number(rest['category_id'] || cat?.['id'] || 0),
    category_parent_id: cat?.['parent_id'] ?? null,
    category_name: String(cat?.['name_bn'] || ''),
    category_name_en: String(cat?.['name_en'] || ''),
    category_slug: String(cat?.['slug'] || ''),
    reporter_name: rep?.['name'] ?? null,
    reporter_designation: rep?.['designation'] ?? null,
    reporter_avatar: rep?.['avatar_url'] ?? '',
    reporter_bio: rep?.['bio'] ?? '',
  };
}

function normalizeCategory(row: Record<string, unknown>): Record<string, unknown> {
  const slug = String(row['slug'] || row['id'] || '').trim();
  const fallbackName = String(
    row['name_bn'] || row['name'] || row['title'] || row['name_en'] || slug || 'বিভাগ',
  ).trim();
  const isActiveRaw = row['is_active'];
  const isActive =
    isActiveRaw === undefined || isActiveRaw === null ? 1 : boolToInt(isActiveRaw);
  const parentIdRaw = row['parent_id'];
  const parentId =
    parentIdRaw === undefined || parentIdRaw === null || parentIdRaw === ''
      ? null
      : Number(parentIdRaw);
  return {
    ...row,
    name_bn: fallbackName,
    name_en: String(row['name_en'] || fallbackName),
    slug,
    parent_id: Number.isFinite(parentId) && parentId && parentId > 0 ? parentId : null,
    is_region: boolToInt(row['is_region']),
    is_active: isActive,
    display_order: Number(row['display_order'] ?? row['sort_order'] ?? 0),
    description: row['description'] || '',
  };
}

const VALID_REPORTER_STATUSES = new Set(['pending', 'active', 'suspended', 'reported', 'rejected']);

function normalizeReporter(row: Record<string, unknown>): Record<string, unknown> {
  const isActive = boolToInt(row['is_active']);
  const rawStatus = typeof row['status'] === 'string' ? row['status'].trim().toLowerCase() : '';
  const status = VALID_REPORTER_STATUSES.has(rawStatus)
    ? rawStatus
    : isActive === 1
      ? 'active'
      : 'suspended';
  return {
    ...row,
    is_active: isActive,
    status,
    status_reason: row['status_reason'] || '',
    status_updated_at: row['status_updated_at'] || '',
    avatar_url: row['avatar_url'] || '',
    bio: row['bio'] || '',
    email: row['email'] || '',
    phone: row['phone'] || '',
  };
}

function normalizeBreaking(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    is_active: boolToInt(row['is_active']),
    news_slug: row['news_slug'] || '',
    external_url: row['external_url'] || '',
    priority: Number(row['priority'] || 1),
  };
}

function normalizeAd(row: Record<string, unknown>): Record<string, unknown> {
  const adv = (row['advertisers'] || null) as Record<string, unknown> | null;
  const { advertisers: _adv, ...rest } = row;
  return {
    ...rest,
    is_active: boolToInt(rest['is_active']),
    impressions: Number(rest['impressions'] || 0),
    clicks: Number(rest['clicks'] || 0),
    campaign_price: Number(rest['campaign_price'] || 0),
    image_url: rest['image_url'] || '',
    target_url: rest['target_url'] || '',
    html_code: rest['html_code'] || '',
    adsense_code: rest['adsense_code'] || '',
    adsense_slot_id: rest['adsense_slot_id'] || '',
    start_date: rest['start_date'] || '',
    end_date: rest['end_date'] || '',
    resolved_advertiser_name: String(adv?.['company'] || adv?.['name'] || rest['advertiser_name'] || ''),
  };
}

function normalizeSocial(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    is_active: boolToInt(row['is_active']),
    display_order: Number(row['display_order'] || 0),
  };
}

function normalizeNotification(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    is_read: boolToInt(row['is_read']),
    link_path: row['link_path'] || '',
  };
}

const NEWS_SELECT_WITH_JOINS = `
  id, title, slug, subtitle, summary, content_html, featured_image, featured_caption,
  category_id, location, reporter_id, author_user_id, status,
  is_featured, is_important, is_breaking, news_type, video_url, gallery_images,
  view_count, published_at, scheduled_at, seo_title, seo_description, seo_keywords,
  created_at, updated_at,
  categories(id, parent_id, name_bn, name_en, slug),
  reporters(id, name, designation, avatar_url, bio)
`;

const PUBLIC_NEWS_LIST_SELECT = `
  id, title, slug, subtitle, summary, featured_image, featured_caption,
  category_id, location, reporter_id, author_user_id, status,
  is_featured, is_important, is_breaking, news_type, video_url, gallery_images,
  view_count, published_at, scheduled_at, created_at, updated_at,
  categories(id, parent_id, name_bn, name_en, slug),
  reporters(id, name, designation, avatar_url, bio)
`;

export async function getSupabaseSettingsMap(): Promise<Record<string, string>> {
  const sb = requireClient();
  const { data, error } = await sb.from('site_settings').select('key, value');
  if (error) throw error;
  const map: Record<string, string> = {};
  for (const row of data || []) {
    map[String(row.key)] = String(row.value ?? '');
  }
  return map;
}

export async function promoteSupabaseScheduledNews(): Promise<void> {
  const sb = requireClient();
  const nowIso = new Date().toISOString();
  await sb
    .from('news')
    .update({ status: 'published', published_at: nowIso, updated_at: nowIso })
    .eq('status', 'scheduled')
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', nowIso);
}

export async function expireSupabaseEndedAds(): Promise<void> {
  const sb = requireClient();
  const today = new Date().toISOString().slice(0, 10);
  await sb
    .from('advertisements')
    .update({ status: 'expired', is_active: false, updated_at: new Date().toISOString() })
    .not('end_date', 'is', null)
    .lt('end_date', today)
    .neq('status', 'expired');
}

export async function findSupabaseUserByEmail(email: string): Promise<{
  id: string;
  auth_uid: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  status: string;
  avatar_url: string;
} | null> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('users')
    .select('id, auth_uid, email, full_name, role, status, avatar_url')
    .ilike('email', email.trim())
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    auth_uid: data.auth_uid ? String(data.auth_uid) : null,
    email: String(data.email),
    full_name: String(data.full_name),
    role: data.role as UserRole,
    status: String(data.status),
    avatar_url: String(data.avatar_url || ''),
  };
}

export async function ensureSupabaseUserRow(user: AuthUser): Promise<string | null> {
  const sb = requireClient();
  const existing = await findSupabaseUserByEmail(user.email);
  if (existing) return existing.id;

  const { data, error } = await sb
    .from('users')
    .insert({
      email: user.email.trim().toLowerCase(),
      full_name: user.full_name || user.email.split('@')[0] || 'প্রতিবেদক',
      role: user.role,
      status: user.status === 'suspended' ? 'suspended' : 'active',
      avatar_url: user.avatar_url || '',
    })
    .select('id')
    .single();
  if (error || !data) return null;
  return String(data.id);
}

export async function ensureSupabaseReporterForUser(
  user: AuthUser,
  supabaseUserId: string | null,
  location: string,
): Promise<number | null> {
  const sb = requireClient();
  if (supabaseUserId) {
    const { data: existing } = await sb
      .from('reporters')
      .select('id')
      .eq('user_id', supabaseUserId)
      .maybeSingle();
    if (existing?.id) return Number(existing.id);
  }
  const { data: byEmail } = await sb
    .from('reporters')
    .select('id')
    .ilike('email', user.email.trim())
    .maybeSingle();
  if (byEmail?.id) return Number(byEmail.id);

  const { data: created, error } = await sb
    .from('reporters')
    .insert({
      user_id: supabaseUserId,
      name: user.full_name || 'প্রতিবেদক',
      designation: user.role === 'super_admin' ? 'প্রধান সম্পাদক' : 'প্রতিবেদক',
      beat_location: location || 'বাংলাদেশ',
      email: user.email.toLowerCase(),
      avatar_url: user.avatar_url || '',
      is_active: true,
    })
    .select('id')
    .single();
  if (error || !created) return null;
  return Number(created.id);
}

export async function getUserExtrasFromSupabase(user: AuthUser): Promise<{
  reporter: Record<string, unknown> | null;
  notifications: Array<Record<string, unknown>>;
}> {
  const sb = requireClient();
  const sbUser = await findSupabaseUserByEmail(user.email);
  let reporter: Record<string, unknown> | null = null;
  let notifications: Array<Record<string, unknown>> = [];

  if (sbUser) {
    const { data: rep } = await sb
      .from('reporters')
      .select('*')
      .eq('user_id', sbUser.id)
      .maybeSingle();
    if (rep) reporter = normalizeReporter(rep as Record<string, unknown>);

    const { data: notifs } = await sb
      .from('notifications')
      .select('*')
      .eq('user_id', sbUser.id)
      .order('created_at', { ascending: false })
      .limit(20);
    notifications = (notifs || []).map((n) => normalizeNotification(n as Record<string, unknown>));
  } else {
    const { data: rep } = await sb
      .from('reporters')
      .select('*')
      .ilike('email', user.email.trim())
      .maybeSingle();
    if (rep) reporter = normalizeReporter(rep as Record<string, unknown>);
  }

  return { reporter, notifications };
}

export async function markNotificationsReadInSupabase(userEmail: string): Promise<void> {
  const sb = requireClient();
  const sbUser = await findSupabaseUserByEmail(userEmail);
  if (!sbUser) return;
  await sb.from('notifications').update({ is_read: true }).eq('user_id', sbUser.id);
}

export async function createMediaInSupabase(input: {
  title: string;
  caption: string;
  file_url: string;
  media_type: 'photo' | 'video' | 'logo' | 'ad';
  category_tag: string;
  user: AuthUser;
}): Promise<void> {
  const sb = requireClient();
  const sbUserId = await ensureSupabaseUserRow(input.user);
  await sb.from('media_gallery').insert({
    title: input.title,
    caption: input.caption,
    file_url: input.file_url,
    media_type: input.media_type,
    category_tag: input.category_tag,
    uploaded_by: sbUserId,
  });
}

let seedingCategoriesPromise: Promise<Array<Record<string, unknown>>> | null = null;

async function seedSupabaseCategoriesIfEmpty(
  sb: SupabaseClient,
): Promise<Array<Record<string, unknown>>> {
  if (seedingCategoriesPromise) {
    return seedingCategoriesPromise;
  }

  seedingCategoriesPromise = (async () => {
    try {
      const { count, error: countError } = await sb
        .from('categories')
        .select('id', { count: 'exact', head: true });
      if (countError) {
        console.warn('Supabase categories count check failed:', countError.message);
        return [];
      }
      if (Number(count || 0) > 0) {
        return [];
      }

      const parentPayload = OFFICIAL_CATEGORY_TAXONOMY.map((p) => ({
        parent_id: null,
        name_bn: p.name_bn,
        name_en: p.name_en,
        slug: p.slug,
        description: p.description,
        is_region: Boolean(p.is_region),
        display_order: p.order,
        is_active: true,
      }));

      const { error: parentError } = await sb
        .from('categories')
        .upsert(parentPayload, { onConflict: 'slug' });
      if (parentError) {
        console.warn('Supabase parent categories auto-seed failed:', parentError.message);
        return [];
      }

      const { data: parentRows, error: parentFetchErr } = await sb
        .from('categories')
        .select('id, slug')
        .in(
          'slug',
          OFFICIAL_CATEGORY_TAXONOMY.map((p) => p.slug),
        );
      if (parentFetchErr || !parentRows) {
        console.warn('Supabase parent categories fetch failed:', parentFetchErr?.message);
        return [];
      }

      const parentIdBySlug = new Map<string, number>();
      for (const row of parentRows) {
        parentIdBySlug.set(String(row.slug), Number(row.id));
      }

      let orderCounter = 10;
      const childPayload: Array<Record<string, unknown>> = [];
      for (const parent of OFFICIAL_CATEGORY_TAXONOMY) {
        const parentId = parentIdBySlug.get(parent.slug);
        if (!parentId) continue;
        for (const child of parent.children) {
          childPayload.push({
            parent_id: parentId,
            name_bn: child.name_bn,
            name_en: child.name_en,
            slug: child.slug,
            description: child.description,
            is_region: Boolean(child.is_region),
            display_order: orderCounter++,
            is_active: true,
          });
        }
      }

      if (childPayload.length > 0) {
        const { error: childError } = await sb
          .from('categories')
          .upsert(childPayload, { onConflict: 'slug' });
        if (childError) {
          console.warn('Supabase child categories auto-seed failed:', childError.message);
        }
      }

      const { data: seededRows, error: seededErr } = await sb
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('id', { ascending: true });
      if (seededErr) {
        console.warn('Supabase seeded categories re-fetch failed:', seededErr.message);
        return [];
      }
      return (seededRows || []) as Array<Record<string, unknown>>;
    } catch (err) {
      console.warn('Supabase categories auto-seed error:', err);
      return [];
    } finally {
      seedingCategoriesPromise = null;
    }
  })();

  return seedingCategoriesPromise;
}

export async function getPublicBootstrapFromSupabase(): Promise<Record<string, unknown>> {
  const sb = requireClient();
  await Promise.all([
    promoteSupabaseScheduledNews().catch((err) => {
      console.warn('Supabase promoteScheduledNews skipped:', err?.message || err);
    }),
    expireSupabaseEndedAds().catch((err) => {
      console.warn('Supabase expireSupabaseEndedAds skipped:', err?.message || err);
    }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const [settings, catInitialRes, socialRes, breakingRes, adsRes, repRes] = await Promise.all([
    getSupabaseSettingsMap().catch((err) => {
      console.warn('Supabase site_settings query failed:', err?.message || err);
      return {} as Record<string, string>;
    }),
    sb
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('id', { ascending: true }),
    sb
      .from('social_links')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    sb
      .from('breaking_news')
      .select('*')
      .eq('is_active', true)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('priority', { ascending: true })
      .order('id', { ascending: false })
      .limit(12),
    sb
      .from('advertisements')
      .select('*')
      .eq('is_active', true)
      .eq('status', 'active')
      .order('id', { ascending: false }),
    sb
      .from('reporters')
      .select('id, name, designation, beat_location, avatar_url, bio')
      .eq('is_active', true),
  ]);

  let categoryRows = (catInitialRes.data || []) as Array<Record<string, unknown>>;
  if (catInitialRes.error) {
    console.warn('Supabase categories filtered query failed, retrying without optional filters:', {
      code: catInitialRes.error.code,
      message: catInitialRes.error.message,
    });
    const fallbackCatRes = await sb.from('categories').select('*').order('id', { ascending: true });
    if (fallbackCatRes.error) {
      console.error('Supabase categories fallback query failed:', {
        code: fallbackCatRes.error.code,
        message: fallbackCatRes.error.message,
      });
    } else {
      categoryRows = ((fallbackCatRes.data || []) as Array<Record<string, unknown>>).filter((c) => {
        const active = c['is_active'];
        return (
          active === undefined ||
          active === null ||
          (active !== false && active !== 0 && active !== 'false' && active !== '0')
        );
      });
    }
  } else if (categoryRows.length === 0) {
    const seededRows = await seedSupabaseCategoriesIfEmpty(sb);
    if (seededRows.length > 0) {
      categoryRows = seededRows;
    } else {
      // Fallback in case rows exist with NULL is_active
      const anyCatRes = await sb.from('categories').select('*').order('display_order', { ascending: true }).order('id', { ascending: true });
      if (!anyCatRes.error && anyCatRes.data && anyCatRes.data.length > 0) {
        categoryRows = (anyCatRes.data as Array<Record<string, unknown>>).filter((c) => {
          const active = c['is_active'];
          return (
            active === undefined ||
            active === null ||
            (active !== false && active !== 0 && active !== 'false' && active !== '0')
          );
        });
      }
    }
  }

  if (socialRes.error) {
    console.warn('Supabase social_links query failed:', socialRes.error.message);
  }
  if (breakingRes.error) {
    console.warn('Supabase breaking_news query failed:', breakingRes.error.message);
  }
  if (adsRes.error) {
    console.warn('Supabase advertisements query failed:', adsRes.error.message);
  }
  if (repRes.error) {
    console.warn('Supabase reporters query failed:', repRes.error.message);
  }

  const activeAds = (adsRes.data || [])
    .filter((a) => {
      const start = a.start_date ? String(a.start_date).slice(0, 10) : '';
      const end = a.end_date ? String(a.end_date).slice(0, 10) : '';
      if (start && start > today) return false;
      if (end && end < today) return false;
      return true;
    })
    .map((a) => normalizeAd(a as Record<string, unknown>));

  return {
    settings,
    categories: categoryRows.map((c) => normalizeCategory(c as Record<string, unknown>)),
    socialLinks: (socialRes.data || []).map((s) => normalizeSocial(s as Record<string, unknown>)),
    breakingNews: (breakingRes.data || []).map((b) => normalizeBreaking(b as Record<string, unknown>)),
    ads: activeAds,
    reporters: (repRes.data || []).map((r) => normalizeReporter(r as Record<string, unknown>)),
  };
}

export async function listPublicNewsFromSupabase(params: {
  categorySlug: string;
  location: string;
  q: string;
  date: string;
  newsType: string;
  featured: boolean;
  important: boolean;
  sort: 'popular' | 'latest';
  page: number;
  limit: number;
}): Promise<{ items: Array<Record<string, unknown>>; total: number; page: number; totalPages: number }> {
  const sb = requireClient();
  await promoteSupabaseScheduledNews().catch((err) => {
    console.warn('Supabase promoteSupabaseScheduledNews skipped in listPublicNews:', err?.message || err);
  });

  const safePage = Number.isFinite(params.page) && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeLimit =
    Number.isFinite(params.limit) && params.limit >= 1 ? Math.min(50, Math.floor(params.limit)) : 18;

  let categoryIds: number[] | null = null;
  if (params.categorySlug) {
    const { data: cat, error: catErr } = await sb
      .from('categories')
      .select('id')
      .eq('slug', params.categorySlug)
      .maybeSingle();
    if (catErr) {
      console.error('Supabase category slug lookup failed:', {
        slug: params.categorySlug,
        code: catErr.code,
        message: catErr.message,
      });
    }
    if (!cat?.id) {
      return { items: [], total: 0, page: safePage, totalPages: 1 };
    }
    const { data: children, error: childErr } = await sb
      .from('categories')
      .select('id')
      .eq('parent_id', cat.id);
    if (childErr) {
      console.warn('Supabase child categories lookup failed:', childErr.message);
    }
    categoryIds = [Number(cat.id), ...(children || []).map((c) => Number(c.id))];
  }

  const from = (safePage - 1) * safeLimit;
  const to = from + safeLimit - 1;

  const buildQuery = (selectClause: string) => {
    let query = sb
      .from('news')
      .select(selectClause, { count: 'exact' })
      .eq('status', 'published');

    if (categoryIds) {
      query = query.in('category_id', categoryIds);
    }
    if (params.location) {
      const term = safeLikeTerm(params.location);
      if (term) {
        query = query.ilike('location', `%${term}%`);
      }
    }
    if (params.q) {
      const term = safeLikeTerm(params.q);
      if (term) {
        const quoted = term.replace(/["\\]/g, ' ');
        query = query.or(`title.ilike.%${quoted}%,summary.ilike.%${quoted}%,location.ilike.%${quoted}%`);
      }
    }
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      query = query
        .gte('published_at', `${params.date}T00:00:00.000Z`)
        .lte('published_at', `${params.date}T23:59:59.999Z`);
    }
    if (params.newsType && ['article', 'video', 'photo'].includes(params.newsType)) {
      query = query.eq('news_type', params.newsType);
    }
    if (params.featured) {
      query = query.eq('is_featured', true);
    }
    if (params.important) {
      query = query.eq('is_important', true);
    }

    if (params.sort === 'popular') {
      query = query
        .order('view_count', { ascending: false })
        .order('published_at', { ascending: false, nullsFirst: false });
    } else {
      query = query
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false });
    }

    return query.range(from, to);
  };

  let { data, count, error } = await buildQuery(PUBLIC_NEWS_LIST_SELECT);

  // Fallback: if embedded PostgREST joins (categories/reporters FK or reporter permissions) fail,
  // retry with a flat news select and hydrate category/reporter metadata separately.
  if (error) {
    console.error('Supabase public news joined query failed:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    const flatRes = await buildQuery('*');
    if (flatRes.error) {
      console.error('Supabase public news flat fallback query failed:', {
        code: flatRes.error.code,
        message: flatRes.error.message,
        details: flatRes.error.details,
        hint: flatRes.error.hint,
      });
      throw flatRes.error;
    }

    const rawRows = (flatRes.data || []) as unknown as Array<Record<string, unknown>>;
    const catIds = Array.from(
      new Set(rawRows.map((r) => Number(r['category_id'])).filter((id) => Number.isFinite(id) && id > 0)),
    );
    const repIds = Array.from(
      new Set(rawRows.map((r) => Number(r['reporter_id'])).filter((id) => Number.isFinite(id) && id > 0)),
    );

    const [catMapRes, repMapRes] = await Promise.all([
      catIds.length > 0
        ? sb.from('categories').select('id, parent_id, name_bn, name_en, slug').in('id', catIds)
        : Promise.resolve({ data: [], error: null }),
      repIds.length > 0
        ? sb.from('reporters').select('id, name, designation, avatar_url, bio').in('id', repIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const catById = new Map<number, Record<string, unknown>>();
    if (!catMapRes.error && catMapRes.data) {
      for (const c of catMapRes.data as Array<Record<string, unknown>>) {
        catById.set(Number(c['id']), c);
      }
    }
    const repById = new Map<number, Record<string, unknown>>();
    if (!repMapRes.error && repMapRes.data) {
      for (const r of repMapRes.data as Array<Record<string, unknown>>) {
        repById.set(Number(r['id']), r);
      }
    }

    const total = Number(flatRes.count || 0);
    return {
      items: rawRows.map((row) =>
        flattenNewsRow({
          ...row,
          categories: catById.get(Number(row['category_id'])) || null,
          reporters: repById.get(Number(row['reporter_id'])) || null,
        }),
      ),
      total,
      page: safePage,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  const total = Number(count || 0);
  return {
    items: (data || []).map((row) => flattenNewsRow(row as unknown as Record<string, unknown>)),
    total,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

export async function getArticleDetailFromSupabase(
  slug: string,
  referrer: string,
  userAgent: string,
): Promise<{
  article: Record<string, unknown>;
  comments: Array<Record<string, unknown>>;
  related: Array<Record<string, unknown>>;
  popular: Array<Record<string, unknown>>;
} | null> {
  const sb = requireClient();
  await promoteSupabaseScheduledNews();

  const { data: row, error } = await sb
    .from('news')
    .select(NEWS_SELECT_WITH_JOINS)
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (error || !row) return null;

  const article = flattenNewsRow(row as unknown as Record<string, unknown>);
  const newsId = Number(article['id']);
  const nextViewCount = Number(article['view_count'] || 0) + 1;

  await Promise.all([
    sb.from('news').update({ view_count: nextViewCount }).eq('id', newsId),
    sb.from('page_views').insert({
      news_id: newsId,
      path: `/news/${slug}`,
      referrer,
      user_agent: userAgent,
    }),
  ]);
  article['view_count'] = nextViewCount;

  const [commentsRes, relatedRes, popularRes] = await Promise.all([
    sb
      .from('comments')
      .select('id, author_name, body, created_at')
      .eq('news_id', newsId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(100),
    sb
      .from('news')
      .select(PUBLIC_NEWS_LIST_SELECT)
      .eq('status', 'published')
      .eq('category_id', Number(article['category_id']))
      .neq('id', newsId)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(4),
    sb
      .from('news')
      .select(PUBLIC_NEWS_LIST_SELECT)
      .eq('status', 'published')
      .neq('id', newsId)
      .order('view_count', { ascending: false })
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(6),
  ]);

  return {
    article,
    comments: (commentsRes.data || []) as Array<Record<string, unknown>>,
    related: (relatedRes.data || []).map((r) => flattenNewsRow(r as unknown as Record<string, unknown>)),
    popular: (popularRes.data || []).map((r) => flattenNewsRow(r as unknown as Record<string, unknown>)),
  };
}

export async function createCommentInSupabase(input: {
  newsId: number;
  authorName: string;
  authorEmail: string;
  body: string;
}): Promise<{ ok: true; id: number; status: string } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const settings = await getSupabaseSettingsMap();
  if (settings['comments_enabled'] === 'false') {
    return { ok: false, statusCode: 403, error: 'মন্তব্য করার সুবিধা বর্তমানে বন্ধ রয়েছে।' };
  }
  const { data: exists } = await sb
    .from('news')
    .select('id')
    .eq('id', input.newsId)
    .eq('status', 'published')
    .maybeSingle();
  if (!exists) {
    return { ok: false, statusCode: 404, error: 'সংবাদটি পাওয়া যায়নি।' };
  }
  const initialStatus = settings['comments_require_approval'] === 'false' ? 'approved' : 'pending';
  const { data, error } = await sb
    .from('comments')
    .insert({
      news_id: input.newsId,
      author_name: input.authorName,
      author_email: input.authorEmail,
      body: input.body,
      status: initialStatus,
    })
    .select('id')
    .single();
  if (error || !data) {
    throw error || new Error('Failed to create comment');
  }
  return { ok: true, id: Number(data.id), status: initialStatus };
}

export async function trackAdEventInSupabase(
  adId: number,
  event: 'click' | 'impression',
  sessionHash: string,
): Promise<{ found: boolean; counted: boolean }> {
  const sb = requireClient();
  const { data: adRow } = await sb
    .from('advertisements')
    .select('id, position, impressions, clicks, is_active, status')
    .eq('id', adId)
    .eq('is_active', true)
    .eq('status', 'active')
    .maybeSingle();
  if (!adRow) return { found: false, counted: false };

  const table = event === 'click' ? 'ad_clicks' : 'ad_impressions';
  const windowMs = event === 'click' ? 30 * 60 * 1000 : 10 * 60 * 1000;
  const sinceIso = new Date(Date.now() - windowMs).toISOString();

  const { data: recent } = await sb
    .from(table)
    .select('id')
    .eq('advertisement_id', adId)
    .eq('session_hash', sessionHash)
    .gte('created_at', sinceIso)
    .limit(1)
    .maybeSingle();

  if (recent) return { found: true, counted: false };

  await sb.from(table).insert({
    advertisement_id: adId,
    position: String(adRow.position),
    session_hash: sessionHash,
  });

  if (event === 'click') {
    await sb
      .from('advertisements')
      .update({ clicks: Number(adRow.clicks || 0) + 1 })
      .eq('id', adId);
  } else {
    await sb
      .from('advertisements')
      .update({ impressions: Number(adRow.impressions || 0) + 1 })
      .eq('id', adId);
  }
  return { found: true, counted: true };
}

export async function subscribeNewsletterInSupabase(email: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from('newsletter_subscribers')
    .upsert({ email, is_active: true }, { onConflict: 'email' });
  if (error) throw error;
}

export async function createContactMessageInSupabase(input: {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('contact_messages').insert(input);
  if (error) throw error;
}

export async function getGalleryFromSupabase(): Promise<{
  photos: Array<Record<string, unknown>>;
  videos: Array<Record<string, unknown>>;
}> {
  const sb = requireClient();
  const [photosRes, videosRes] = await Promise.all([
    sb
      .from('media_gallery')
      .select('*')
      .eq('media_type', 'photo')
      .order('created_at', { ascending: false })
      .limit(60),
    sb
      .from('news')
      .select(PUBLIC_NEWS_LIST_SELECT)
      .eq('status', 'published')
      .eq('news_type', 'video')
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(30),
  ]);
  return {
    photos: (photosRes.data || []) as Array<Record<string, unknown>>,
    videos: (videosRes.data || []).map((v) => flattenNewsRow(v as unknown as Record<string, unknown>)),
  };
}

export async function listMySubmissionsFromSupabase(user: AuthUser): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const sbUser = await findSupabaseUserByEmail(user.email);
  if (!sbUser) return [];
  const { data, error } = await sb
    .from('news')
    .select(NEWS_SELECT_WITH_JOINS)
    .eq('author_user_id', sbUser.id)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []).map((row) => flattenNewsRow(row as unknown as Record<string, unknown>));
}

export async function createNewsInSupabase(input: {
  title: string;
  slug: string;
  subtitle: string;
  summary: string;
  contentHtml: string;
  featuredImage: string;
  featuredCaption: string;
  categoryId: number;
  location: string;
  requestedReporterId: number | null;
  status: string;
  isFeatured: boolean;
  isImportant: boolean;
  isBreaking: boolean;
  newsType: 'article' | 'video' | 'photo';
  videoUrl: string;
  galleryImages: string[];
  publishedAt: string | null;
  scheduledAt: string | null;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  user: AuthUser;
  isEditorialAdmin: boolean;
}): Promise<{ ok: true; item: Record<string, unknown> } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { data: catExists } = await sb
    .from('categories')
    .select('id')
    .eq('id', input.categoryId)
    .maybeSingle();
  if (!catExists) {
    return { ok: false, statusCode: 400, error: 'নির্বাচিত বিভাগটি পাওয়া যায়নি।' };
  }

  const sbUserId = await ensureSupabaseUserRow(input.user);
  let reporterId = input.requestedReporterId;
  if (reporterId) {
    const { data: rep } = await sb.from('reporters').select('id').eq('id', reporterId).maybeSingle();
    if (!rep) reporterId = null;
  }
  if (!reporterId) {
    reporterId = await ensureSupabaseReporterForUser(input.user, sbUserId, input.location);
  }

  const { data: inserted, error } = await sb
    .from('news')
    .insert({
      title: input.title,
      slug: input.slug,
      subtitle: input.subtitle,
      summary: input.summary,
      content_html: input.contentHtml,
      featured_image: input.featuredImage,
      featured_caption: input.featuredCaption,
      category_id: input.categoryId,
      location: input.location,
      reporter_id: reporterId,
      author_user_id: sbUserId,
      status: input.status,
      is_featured: input.isFeatured,
      is_important: input.isImportant,
      is_breaking: input.isBreaking,
      news_type: input.newsType,
      video_url: input.videoUrl,
      gallery_images: input.galleryImages,
      published_at: input.publishedAt,
      scheduled_at: input.scheduledAt,
      seo_title: input.seoTitle,
      seo_description: input.seoDescription,
      seo_keywords: input.seoKeywords,
    })
    .select(NEWS_SELECT_WITH_JOINS)
    .single();
  if (error || !inserted) throw error || new Error('Failed to insert article');

  if (input.isBreaking && input.status === 'published') {
    await sb.from('breaking_news').insert({
      headline: input.title,
      news_slug: input.slug,
      is_active: true,
      priority: 1,
      created_by: sbUserId,
    });
  }

  if (input.status === 'pending' && !input.isEditorialAdmin) {
    const { data: editors } = await sb
      .from('users')
      .select('id')
      .in('role', ['super_admin', 'admin', 'editor'])
      .eq('status', 'active');
    if (editors && editors.length > 0) {
      await sb.from('notifications').insert(
        editors.map((ed) => ({
          user_id: ed.id,
          title: 'নতুন প্রতিবেদন অনুমোদনের অপেক্ষায়',
          message: `${input.user.full_name} "${input.title}" প্রতিবেদনটি জমা দিয়েছেন।`,
          link_path: '/admin',
        })),
      );
    }
  }

  return { ok: true, item: flattenNewsRow(inserted as unknown as Record<string, unknown>) };
}

export async function updateNewsInSupabase(
  newsId: number,
  body: Record<string, unknown>,
  sanitized: {
    title?: string;
    subtitle?: string;
    summary?: string;
    contentHtml?: string;
    featuredImage?: string;
    featuredCaption?: string;
    categoryId?: number;
    location?: string;
    newsType?: string;
    videoUrl?: string;
    galleryImages?: string[];
    requestedStatus?: string;
    scheduledAtRaw?: string;
    reporterId?: number | null;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string;
  },
  user: AuthUser,
  isEditorialAdmin: boolean,
): Promise<{ ok: true; item: Record<string, unknown> } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { data: existing, error: fetchErr } = await sb
    .from('news')
    .select('*')
    .eq('id', newsId)
    .maybeSingle();
  if (fetchErr || !existing) {
    return { ok: false, statusCode: 404, error: 'সংবাদটি পাওয়া যায়নি।' };
  }

  const sbUser = await findSupabaseUserByEmail(user.email);
  if (!isEditorialAdmin) {
    if (!sbUser || existing.author_user_id !== sbUser.id) {
      return { ok: false, statusCode: 403, error: 'অন্যের প্রতিবেদন সম্পাদনার অনুমতি নেই।' };
    }
    if (existing.status === 'published') {
      return { ok: false, statusCode: 403, error: 'প্রকাশিত সংবাদ সম্পাদনার জন্য সম্পাদকের সাথে যোগাযোগ করুন।' };
    }
  }

  let nextStatus = sanitized.requestedStatus || String(existing.status);
  if (!isEditorialAdmin) {
    nextStatus = nextStatus === 'pending' ? 'pending' : 'draft';
  } else if (!['draft', 'pending', 'published', 'scheduled', 'rejected'].includes(nextStatus)) {
    nextStatus = String(existing.status);
  }

  const scheduledAt =
    nextStatus === 'scheduled' && sanitized.scheduledAtRaw
      ? new Date(sanitized.scheduledAtRaw).toISOString()
      : existing.scheduled_at;
  const publishedAt =
    nextStatus === 'published' && !existing.published_at
      ? new Date().toISOString()
      : existing.published_at;

  let reporterId = existing.reporter_id as number | null;
  if (isEditorialAdmin && sanitized.reporterId) {
    const { data: rep } = await sb.from('reporters').select('id').eq('id', sanitized.reporterId).maybeSingle();
    if (rep) reporterId = Number(rep.id);
  }

  const isFeatured = isEditorialAdmin
    ? body['is_featured'] !== undefined
      ? Boolean(body['is_featured'])
      : Boolean(existing.is_featured)
    : Boolean(existing.is_featured);
  const isImportant = isEditorialAdmin
    ? body['is_important'] !== undefined
      ? Boolean(body['is_important'])
      : Boolean(existing.is_important)
    : Boolean(existing.is_important);
  const isBreaking = isEditorialAdmin
    ? body['is_breaking'] !== undefined
      ? Boolean(body['is_breaking'])
      : Boolean(existing.is_breaking)
    : Boolean(existing.is_breaking);

  const title = sanitized.title || String(existing.title);
  const summary = sanitized.summary || String(existing.summary);

  const { data: updated, error } = await sb
    .from('news')
    .update({
      title,
      subtitle: sanitized.subtitle !== undefined ? sanitized.subtitle : existing.subtitle,
      summary,
      content_html: sanitized.contentHtml !== undefined ? sanitized.contentHtml : existing.content_html,
      featured_image: sanitized.featuredImage !== undefined ? sanitized.featuredImage : existing.featured_image,
      featured_caption: sanitized.featuredCaption !== undefined ? sanitized.featuredCaption : existing.featured_caption,
      category_id: sanitized.categoryId || existing.category_id,
      location: sanitized.location || existing.location,
      reporter_id: reporterId,
      status: nextStatus,
      is_featured: isFeatured,
      is_important: isImportant,
      is_breaking: isBreaking,
      news_type: sanitized.newsType || existing.news_type,
      video_url: sanitized.videoUrl !== undefined ? sanitized.videoUrl : existing.video_url,
      gallery_images: sanitized.galleryImages !== undefined ? sanitized.galleryImages : existing.gallery_images,
      published_at: publishedAt,
      scheduled_at: scheduledAt,
      seo_title: sanitized.seoTitle || title,
      seo_description: sanitized.seoDescription || summary,
      seo_keywords: sanitized.seoKeywords !== undefined ? sanitized.seoKeywords : existing.seo_keywords,
      updated_at: new Date().toISOString(),
    })
    .eq('id', newsId)
    .select(NEWS_SELECT_WITH_JOINS)
    .single();
  if (error || !updated) throw error || new Error('Failed to update article');

  if (isEditorialAdmin && existing.author_user_id && existing.status !== nextStatus) {
    const statusBn =
      nextStatus === 'published'
        ? 'প্রকাশিত হয়েছে'
        : nextStatus === 'rejected'
          ? 'বাতিল/সংশোধনের জন্য ফেরত পাঠানো হয়েছে'
          : 'হালনাগাদ করা হয়েছে';
    await sb.from('notifications').insert({
      user_id: existing.author_user_id,
      title: `প্রতিবেদনের অবস্থা: ${statusBn}`,
      message: `"${title}" প্রতিবেদনটি ${statusBn}।`,
      link_path: '/reporter',
    });
  }

  return { ok: true, item: flattenNewsRow(updated as unknown as Record<string, unknown>) };
}

export async function deleteNewsInSupabase(
  newsId: number,
  user: AuthUser,
  isEditorialAdmin: boolean,
): Promise<{ ok: true; deletedId: number; changes: number } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { data: existing } = await sb
    .from('news')
    .select('id, slug, author_user_id, status')
    .eq('id', newsId)
    .maybeSingle();
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'সংবাদটি পাওয়া যায়নি।' };
  }

  if (!isEditorialAdmin) {
    const sbUser = await findSupabaseUserByEmail(user.email);
    if (!sbUser || existing.author_user_id !== sbUser.id || existing.status !== 'draft') {
      return { ok: false, statusCode: 403, error: 'এই সংবাদটি মুছে ফেলার অনুমতি নেই।' };
    }
  }

  const { error } = await sb.from('news').delete().eq('id', newsId);
  if (error) throw error;

  if (existing.slug) {
    await sb.from('breaking_news').delete().eq('news_slug', String(existing.slug));
  }
  return { ok: true, deletedId: newsId, changes: 1 };
}

export async function getAdminAnalyticsFromSupabase(): Promise<Record<string, unknown>> {
  const sb = requireClient();
  await Promise.all([promoteSupabaseScheduledNews(), expireSupabaseEndedAds()]);

  const [
    newsRes,
    catsCountRes,
    repsCountRes,
    pendingCommentsRes,
    unreadMsgRes,
    subsRes,
    adsRes,
    recentRes,
    topRes,
  ] = await Promise.all([
    sb.from('news').select('status, view_count'),
    sb.from('categories').select('id', { count: 'exact', head: true }),
    sb.from('reporters').select('id', { count: 'exact', head: true }),
    sb.from('comments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    sb.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'unread'),
    sb.from('newsletter_subscribers').select('id', { count: 'exact', head: true }).eq('is_active', true),
    sb.from('advertisements').select('is_active, status, impressions, clicks'),
    sb
      .from('news')
      .select('id, title, slug, status, view_count, updated_at, categories(name_bn), reporters(name)')
      .order('updated_at', { ascending: false })
      .limit(8),
    sb
      .from('news')
      .select('id, title, slug, view_count, categories(name_bn)')
      .eq('status', 'published')
      .order('view_count', { ascending: false })
      .limit(6),
  ]);

  let publishedCount = 0;
  let draftCount = 0;
  let pendingCount = 0;
  let scheduledCount = 0;
  let totalViews = 0;
  for (const n of newsRes.data || []) {
    if (n.status === 'published') publishedCount++;
    if (n.status === 'draft') draftCount++;
    if (n.status === 'pending') pendingCount++;
    if (n.status === 'scheduled') scheduledCount++;
    totalViews += Number(n.view_count || 0);
  }

  let activeAdsCount = 0;
  let totalAdImpressions = 0;
  let totalAdClicks = 0;
  for (const a of adsRes.data || []) {
    if (a.is_active && a.status === 'active') activeAdsCount++;
    totalAdImpressions += Number(a.impressions || 0);
    totalAdClicks += Number(a.clicks || 0);
  }

  return {
    stats: {
      publishedCount,
      draftCount,
      pendingCount,
      scheduledCount,
      totalViews,
      categoriesCount: Number(catsCountRes.count || 0),
      reportersCount: Number(repsCountRes.count || 0),
      pendingCommentsCount: Number(pendingCommentsRes.count || 0),
      unreadMessagesCount: Number(unreadMsgRes.count || 0),
      subscribersCount: Number(subsRes.count || 0),
      activeAdsCount,
      totalAdImpressions,
      totalAdClicks,
    },
    recentNews: (recentRes.data || []).map((r) => {
      const cat = (r.categories || null) as unknown as { name_bn?: string } | null;
      const rep = (r.reporters || null) as unknown as { name?: string } | null;
      return {
        id: r.id,
        title: r.title,
        slug: r.slug,
        status: r.status,
        view_count: Number(r.view_count || 0),
        updated_at: r.updated_at,
        category_name: cat?.name_bn || '',
        reporter_name: rep?.name || null,
      };
    }),
    topViewed: (topRes.data || []).map((r) => {
      const cat = (r.categories || null) as unknown as { name_bn?: string } | null;
      return {
        id: r.id,
        title: r.title,
        slug: r.slug,
        view_count: Number(r.view_count || 0),
        category_name: cat?.name_bn || '',
      };
    }),
  };
}

export async function listAdminNewsFromSupabase(params: {
  status: string;
  q: string;
}): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  await promoteSupabaseScheduledNews().catch((err) => {
    console.warn('Supabase promoteSupabaseScheduledNews skipped in listAdminNews:', err?.message || err);
  });

  const buildQuery = (selectClause: string) => {
    let query = sb
      .from('news')
      .select(selectClause)
      .order('updated_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(200);

    if (params.status && ['draft', 'pending', 'published', 'scheduled', 'rejected'].includes(params.status)) {
      query = query.eq('status', params.status);
    }
    if (params.q) {
      const term = safeLikeTerm(params.q);
      if (term) {
        const quoted = term.replace(/["\\]/g, ' ');
        query = query.or(`title.ilike.%${quoted}%,location.ilike.%${quoted}%`);
      }
    }
    return query;
  };

  const { data, error } = await buildQuery(NEWS_SELECT_WITH_JOINS);
  if (!error) {
    return (data || []).map((row) => flattenNewsRow(row as unknown as Record<string, unknown>));
  }

  console.error('Supabase admin news joined query failed:', {
    code: error.code,
    message: error.message,
    details: error.details,
  });

  const flatRes = await buildQuery('*');
  if (flatRes.error) {
    console.error('Supabase admin news flat fallback query failed:', {
      code: flatRes.error.code,
      message: flatRes.error.message,
      details: flatRes.error.details,
    });
    throw flatRes.error;
  }

  const rawRows = (flatRes.data || []) as unknown as Array<Record<string, unknown>>;
  const catIds = Array.from(
    new Set(rawRows.map((r) => Number(r['category_id'])).filter((id) => Number.isFinite(id) && id > 0)),
  );
  const repIds = Array.from(
    new Set(rawRows.map((r) => Number(r['reporter_id'])).filter((id) => Number.isFinite(id) && id > 0)),
  );
  const [catMapRes, repMapRes] = await Promise.all([
    catIds.length > 0
      ? sb.from('categories').select('id, parent_id, name_bn, name_en, slug').in('id', catIds)
      : Promise.resolve({ data: [], error: null }),
    repIds.length > 0
      ? sb.from('reporters').select('id, name, designation, avatar_url, bio').in('id', repIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const catById = new Map<number, Record<string, unknown>>();
  if (!catMapRes.error && catMapRes.data) {
    for (const c of catMapRes.data as Array<Record<string, unknown>>) {
      catById.set(Number(c['id']), c);
    }
  }
  const repById = new Map<number, Record<string, unknown>>();
  if (!repMapRes.error && repMapRes.data) {
    for (const r of repMapRes.data as Array<Record<string, unknown>>) {
      repById.set(Number(r['id']), r);
    }
  }
  return rawRows.map((r) =>
    flattenNewsRow({
      ...r,
      categories: catById.get(Number(r['category_id'])) || null,
      reporters: repById.get(Number(r['reporter_id'])) || null,
    }),
  );
}

export async function createCategoryInSupabase(input: {
  parent_id: number | null;
  name_bn: string;
  name_en: string;
  slug: string;
  description: string;
  is_region: boolean;
  display_order: number;
}): Promise<{ ok: true; id: number } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('categories')
    .insert({ ...input, is_active: true })
    .select('id')
    .single();
  if (error) {
    return { ok: false, statusCode: 409, error: 'এই স্লাগটি ইতিমধ্যেই ব্যবহৃত হয়েছে।' };
  }
  return { ok: true, id: Number(data.id) };
}

export async function updateCategoryInSupabase(
  id: number,
  input: { name_bn: string; name_en: string; description: string; is_active: boolean; display_order: number },
): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('categories').update(input).eq('id', id);
  if (error) throw error;
}

export async function deleteCategoryInSupabase(
  id: number,
): Promise<{ ok: true } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { count } = await sb
    .from('news')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id);
  if (Number(count || 0) > 0) {
    return { ok: false, statusCode: 400, error: 'এই বিভাগে সংবাদ রয়েছে, তাই মুছে ফেলা যাবে না।' };
  }
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) throw error;
  return { ok: true };
}

export async function listBreakingFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('breaking_news')
    .select('*')
    .order('priority', { ascending: true })
    .order('id', { ascending: false });
  if (error) throw error;
  return (data || []).map((r) => normalizeBreaking(r as Record<string, unknown>));
}

export async function createBreakingInSupabase(input: {
  headline: string;
  news_slug: string;
  external_url: string;
  priority: number;
  user: AuthUser;
}): Promise<number> {
  const sb = requireClient();
  const sbUserId = await ensureSupabaseUserRow(input.user);
  const { data, error } = await sb
    .from('breaking_news')
    .insert({
      headline: input.headline,
      news_slug: input.news_slug,
      external_url: input.external_url,
      is_active: true,
      priority: input.priority,
      created_by: sbUserId,
    })
    .select('id')
    .single();
  if (error || !data) throw error || new Error('Failed to insert breaking news');
  return Number(data.id);
}

export async function updateBreakingInSupabase(
  id: number,
  isActive: boolean,
  headline?: string,
): Promise<void> {
  const sb = requireClient();
  const payload: Record<string, unknown> = { is_active: isActive };
  if (headline) payload['headline'] = headline;
  const { error } = await sb.from('breaking_news').update(payload).eq('id', id);
  if (error) throw error;
}

export async function deleteBreakingInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('breaking_news').delete().eq('id', id);
  if (error) throw error;
}

export async function listAdvertisersFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const [advRes, adsRes] = await Promise.all([
    sb.from('advertisers').select('*').order('id', { ascending: false }),
    sb.from('advertisements').select('advertiser_id, campaign_price'),
  ]);
  if (advRes.error) throw advRes.error;
  const statsMap = new Map<number, { count: number; total: number }>();
  for (const ad of adsRes.data || []) {
    if (!ad.advertiser_id) continue;
    const aid = Number(ad.advertiser_id);
    const cur = statsMap.get(aid) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(ad.campaign_price || 0);
    statsMap.set(aid, cur);
  }
  return (advRes.data || []).map((adv) => {
    const s = statsMap.get(Number(adv.id)) || { count: 0, total: 0 };
    return {
      ...adv,
      is_active: boolToInt(adv.is_active),
      campaigns_count: s.count,
      total_spend: s.total,
    };
  });
}

export async function createAdvertiserInSupabase(input: Record<string, unknown>): Promise<number> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('advertisers')
    .insert({ ...input, is_active: true })
    .select('id')
    .single();
  if (error || !data) throw error || new Error('Failed to create advertiser');
  return Number(data.id);
}

export async function updateAdvertiserInSupabase(id: number, input: Record<string, unknown>): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from('advertisers')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteAdvertiserInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('advertisers').delete().eq('id', id);
  if (error) throw error;
}

export async function listAdsFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  await expireSupabaseEndedAds();
  const { data, error } = await sb
    .from('advertisements')
    .select('*, advertisers(name, company)')
    .order('id', { ascending: false });
  if (error) throw error;
  return (data || []).map((r) => normalizeAd(r as unknown as Record<string, unknown>));
}

export async function getAdsAnalyticsFromSupabase(): Promise<Record<string, unknown>> {
  const sb = requireClient();
  const campaigns = await listAdsFromSupabase();
  const activeCampaigns = campaigns.filter((c) => c['is_active'] === 1 && c['status'] === 'active').length;
  const totalImpressions = campaigns.reduce((sum, c) => sum + Number(c['impressions'] || 0), 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + Number(c['clicks'] || 0), 0);
  const ctr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
  const [impRes, clkRes] = await Promise.all([
    sb.from('ad_impressions').select('event_date').gte('event_date', thirtyDaysAgo),
    sb.from('ad_clicks').select('event_date').gte('event_date', thirtyDaysAgo),
  ]);

  const dailyMap = new Map<string, { impressions: number; clicks: number }>();
  const monthlyMap = new Map<string, { impressions: number; clicks: number }>();
  for (const r of impRes.data || []) {
    const d = String(r.event_date).slice(0, 10);
    const m = d.slice(0, 7);
    const dv = dailyMap.get(d) || { impressions: 0, clicks: 0 };
    dv.impressions += 1;
    dailyMap.set(d, dv);
    const mv = monthlyMap.get(m) || { impressions: 0, clicks: 0 };
    mv.impressions += 1;
    monthlyMap.set(m, mv);
  }
  for (const r of clkRes.data || []) {
    const d = String(r.event_date).slice(0, 10);
    const m = d.slice(0, 7);
    const dv = dailyMap.get(d) || { impressions: 0, clicks: 0 };
    dv.clicks += 1;
    dailyMap.set(d, dv);
    const mv = monthlyMap.get(m) || { impressions: 0, clicks: 0 };
    mv.clicks += 1;
    monthlyMap.set(m, mv);
  }

  return {
    summary: { totalCampaigns: campaigns.length, activeCampaigns, totalImpressions, totalClicks, ctr },
    campaigns,
    dailyStats: Array.from(dailyMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 30)
      .map(([date, v]) => ({ date, ...v })),
    monthlyStats: Array.from(monthlyMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 12)
      .map(([month, v]) => ({ month, ...v })),
  };
}

export async function createAdInSupabase(input: Record<string, unknown>): Promise<number> {
  const sb = requireClient();
  const payload = { ...input };
  if (!payload['start_date']) payload['start_date'] = null;
  if (!payload['end_date']) payload['end_date'] = null;
  const { data, error } = await sb.from('advertisements').insert(payload).select('id').single();
  if (error || !data) throw error || new Error('Failed to create ad');
  return Number(data.id);
}

export async function updateAdInSupabase(
  id: number,
  payload: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const { data: existing } = await sb.from('advertisements').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'বিজ্ঞাপনটি পাওয়া যায়নি।' };
  }
  const merged: Record<string, unknown> = {
    ...payload,
    updated_at: new Date().toISOString(),
  };
  if (merged['start_date'] === '') merged['start_date'] = null;
  if (merged['end_date'] === '') merged['end_date'] = null;
  const effectiveEndDate =
    merged['end_date'] !== undefined ? merged['end_date'] : (existing as Record<string, unknown>)['end_date'];
  if (typeof effectiveEndDate === 'string' && effectiveEndDate && effectiveEndDate < new Date().toISOString().slice(0, 10)) {
    merged['status'] = 'expired';
    merged['is_active'] = false;
  }
  const { error } = await sb.from('advertisements').update(merged).eq('id', id);
  if (error) throw error;
  return { ok: true };
}

export async function deleteAdInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('advertisements').delete().eq('id', id);
  if (error) throw error;
}

export async function listReportersFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const [repRes, newsRes] = await Promise.all([
    sb.from('reporters').select('*, users(email, role, status)').order('id', { ascending: false }),
    sb.from('news').select('reporter_id'),
  ]);

  const counts = new Map<number, number>();
  if (!newsRes.error) {
    for (const n of newsRes.data || []) {
      if (!n.reporter_id) continue;
      const rid = Number(n.reporter_id);
      counts.set(rid, (counts.get(rid) || 0) + 1);
    }
  } else {
    console.warn('Supabase news count lookup skipped in listReporters:', newsRes.error.message);
  }

  if (!repRes.error) {
    return (repRes.data || []).map((r) => {
      const u = (r.users || null) as unknown as { email?: string; role?: string; status?: string } | null;
      const { users: _u, ...rest } = r as Record<string, unknown>;
      return {
        ...normalizeReporter(rest),
        user_email: u?.email || (typeof rest['email'] === 'string' ? rest['email'] : null),
        user_role: u?.role || null,
        user_status: u?.status || null,
        articles_count: counts.get(Number(rest['id'])) || 0,
      };
    });
  }

  console.warn('Supabase reporters joined query failed, falling back to flat query:', {
    code: repRes.error.code,
    message: repRes.error.message,
  });

  const flatRes = await sb.from('reporters').select('*').order('id', { ascending: false });
  if (flatRes.error) {
    console.error('Supabase reporters flat fallback query failed:', {
      code: flatRes.error.code,
      message: flatRes.error.message,
      details: flatRes.error.details,
    });
    throw flatRes.error;
  }

  const rawRows = (flatRes.data || []) as Array<Record<string, unknown>>;
  const userIds = Array.from(
    new Set(
      rawRows
        .map((r) => (r['user_id'] ? String(r['user_id']) : ''))
        .filter((uid) => Boolean(uid)),
    ),
  );

  const userById = new Map<string, { email?: string; role?: string; status?: string }>();
  if (userIds.length > 0) {
    const usersRes = await sb.from('users').select('id, email, role, status').in('id', userIds);
    if (!usersRes.error && usersRes.data) {
      for (const u of usersRes.data as Array<{ id: string; email?: string; role?: string; status?: string }>) {
        userById.set(String(u.id), u);
      }
    }
  }

  return rawRows.map((rest) => {
    const u = rest['user_id'] ? userById.get(String(rest['user_id'])) || null : null;
    return {
      ...normalizeReporter(rest),
      user_email: u?.email || (typeof rest['email'] === 'string' ? rest['email'] : null),
      user_role: u?.role || null,
      user_status: u?.status || null,
      articles_count: counts.get(Number(rest['id'])) || 0,
    };
  });
}

export async function updateReporterInSupabase(id: number, input: Record<string, unknown>): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('reporters').update(input).eq('id', id);
  if (!error) return;
  const errMsg = String(error.message || '').toLowerCase();
  if (
    (errMsg.includes('status') || errMsg.includes('status_reason') || errMsg.includes('status_updated_at')) &&
    (errMsg.includes('column') || errMsg.includes('schema cache'))
  ) {
    const { status: _s, status_reason: _sr, status_updated_at: _su, ...fallbackPayload } = input;
    if (Object.keys(fallbackPayload).length === 0) {
      throw new Error(
        'public.reporters টেবিলে status কলামটি নেই। প্রথমে Migration 003 SQL স্ক্রিপ্টটি Supabase SQL Editor-এ রান করুন।',
      );
    }
    const { error: retryErr } = await sb.from('reporters').update(fallbackPayload).eq('id', id);
    if (retryErr) throw retryErr;
    return;
  }
  throw error;
}

export async function deleteReporterInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('reporters').delete().eq('id', id);
  if (error) throw error;
}

export async function listCommentsFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('comments')
    .select('*, news(title, slug)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []).map((cm) => {
    const n = (cm.news || null) as unknown as { title?: string; slug?: string } | null;
    const { news: _n, ...rest } = cm as Record<string, unknown>;
    return {
      ...rest,
      news_title: n?.title || '',
      news_slug: n?.slug || '',
    };
  });
}

export async function updateCommentInSupabase(id: number, status: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('comments').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function deleteCommentInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('comments').delete().eq('id', id);
  if (error) throw error;
}

export async function listMediaFromSupabase(): Promise<Array<Record<string, unknown>>> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('media_gallery')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []) as Array<Record<string, unknown>>;
}

export async function deleteMediaInSupabase(id: number): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('media_gallery').delete().eq('id', id);
  if (error) throw error;
}

export async function listUsersAndReportersFromSupabase(): Promise<{
  users: Array<Record<string, unknown>>;
  reporters: Array<Record<string, unknown>>;
}> {
  const sb = requireClient();
  const [usersRes, repsRes] = await Promise.all([
    sb.from('users').select('id, email, full_name, role, status, avatar_url, created_at').order('created_at', { ascending: true }),
    sb.from('reporters').select('*').order('id', { ascending: false }),
  ]);
  if (usersRes.error) {
    console.error('Supabase list users failed:', {
      code: usersRes.error.code,
      message: usersRes.error.message,
      details: usersRes.error.details,
    });
    throw usersRes.error;
  }
  if (repsRes.error) {
    console.warn('Supabase list reporters failed:', {
      code: repsRes.error.code,
      message: repsRes.error.message,
    });
  }
  return {
    users: (usersRes.data || []) as Array<Record<string, unknown>>,
    reporters: (repsRes.data || []).map((r) => normalizeReporter(r as Record<string, unknown>)),
  };
}

export async function createUserInSupabase(input: {
  email: string;
  full_name: string;
  password: string;
  role: UserRole;
  designation: string;
  beat_location: string;
  phone: string;
}): Promise<{ ok: true; id: string } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const normalizedEmail = input.email.trim().toLowerCase();
  const { data: authData, error: authErr } = await sb.auth.admin.createUser({
    email: normalizedEmail,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: input.full_name,
      designation: input.designation,
      beat_location: input.beat_location,
      phone: input.phone,
    },
    app_metadata: { role: input.role },
  });
  if (authErr || !authData?.user) {
    const msg = String(authErr?.message || '').toLowerCase();
    console.error('Supabase auth.admin.createUser failed:', {
      status: authErr?.status,
      code: authErr?.code,
      message: authErr?.message,
    });
    if (msg.includes('already') || msg.includes('exists') || msg.includes('duplicate')) {
      return { ok: false, statusCode: 409, error: 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট তৈরি করা আছে।' };
    }
    if (msg.includes('password')) {
      return { ok: false, statusCode: 400, error: 'পাসওয়ার্ডটি গ্রহণযোগ্য নয়। আরও শক্তিশালী পাসওয়ার্ড দিন।' };
    }
    return {
      ok: false,
      statusCode: 500,
      error: 'Supabase Auth-এ ব্যবহারকারী তৈরি করা যায়নি। SUPABASE_SERVICE_ROLE_KEY যাচাই করুন।',
    };
  }

  const { data: userRow, error: userErr } = await sb
    .from('users')
    .upsert(
      {
        auth_uid: authData.user.id,
        email: normalizedEmail,
        full_name: input.full_name,
        role: input.role,
        status: 'active',
      },
      { onConflict: 'email' },
    )
    .select('id')
    .single();
  if (userErr || !userRow) {
    console.error('Supabase public.users upsert failed:', {
      code: userErr?.code,
      message: userErr?.message,
      details: userErr?.details,
    });
    // Avoid leaving an orphaned auth.users record that causes 409 on retry
    await sb.auth.admin.deleteUser(authData.user.id).catch(() => {});
    const code = String(userErr?.code || '');
    if (code === '42P01') {
      return {
        ok: false,
        statusCode: 500,
        error: 'Supabase-এ public.users টেবিলটি নেই। প্রথমে সম্পূর্ণ SQL স্কিমা মাইগ্রেশন রান করুন।',
      };
    }
    if (code === '42501') {
      return {
        ok: false,
        statusCode: 500,
        error: 'public.users টেবিলে পারমিশন নেই। service_role GRANT ও RLS স্ক্রিপ্ট রান করুন।',
      };
    }
    return { ok: false, statusCode: 500, error: 'ব্যবহারকারী প্রোফাইল সংরক্ষণ করা যায়নি।' };
  }

  const userId = String(userRow.id);
  let { data: existingRep } = await sb
    .from('reporters')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (!existingRep?.id) {
    const byEmail = await sb
      .from('reporters')
      .select('id')
      .ilike('email', normalizedEmail)
      .maybeSingle();
    existingRep = byEmail.data;
  }

  const ops: Array<PromiseLike<unknown>> = [
    sb.from('profiles').upsert(
      {
        user_id: userId,
        phone: input.phone,
        location: input.beat_location,
        designation: input.designation,
      },
      { onConflict: 'user_id' },
    ),
  ];
  if (existingRep?.id) {
    ops.push(
      sb
        .from('reporters')
        .update({
          user_id: userId,
          name: input.full_name,
          designation: input.designation,
          beat_location: input.beat_location,
          phone: input.phone,
          is_active: true,
        })
        .eq('id', existingRep.id),
    );
  } else {
    ops.push(
      sb.from('reporters').insert({
        user_id: userId,
        name: input.full_name,
        designation: input.designation,
        beat_location: input.beat_location,
        email: normalizedEmail,
        phone: input.phone,
        is_active: true,
      }),
    );
  }
  await Promise.all(ops);
  return { ok: true, id: userId };
}

export async function findSupabaseUserById(id: string): Promise<{
  id: string;
  auth_uid: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  status: string;
} | null> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('users')
    .select('id, auth_uid, email, full_name, role, status')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    auth_uid: data.auth_uid ? String(data.auth_uid) : null,
    email: String(data.email),
    full_name: String(data.full_name),
    role: data.role as UserRole,
    status: String(data.status),
  };
}

export async function updateUserInSupabase(
  id: string,
  updates: { role?: UserRole; status?: 'active' | 'suspended' },
): Promise<{ email: string; authSynced: boolean }> {
  const sb = requireClient();
  const existing = await findSupabaseUserById(id);
  if (!existing) {
    throw new Error('USER_NOT_FOUND');
  }

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.role) payload['role'] = updates.role;
  if (updates.status) payload['status'] = updates.status;

  const { error } = await sb.from('users').update(payload).eq('id', id);
  if (error) throw error;

  if (updates.status) {
    await sb
      .from('reporters')
      .update({ is_active: updates.status === 'active' })
      .eq('user_id', id);
  }

  let authSynced = false;
  if (existing.auth_uid && (updates.role || updates.status)) {
    const authPayload: Record<string, unknown> = {};
    if (updates.role) {
      authPayload['app_metadata'] = { role: updates.role };
    }
    if (updates.status === 'suspended') {
      // Ban user in Supabase Auth (~100 years) to immediately block sign-in/refresh
      authPayload['ban_duration'] = '876000h';
    } else if (updates.status === 'active') {
      authPayload['ban_duration'] = 'none';
    }
    const { error: authErr } = await sb.auth.admin.updateUserById(existing.auth_uid, authPayload);
    if (authErr) {
      console.warn('Supabase Auth updateUserById warning:', authErr.message);
    } else {
      authSynced = true;
    }
  }

  return { email: existing.email, authSynced };
}

export async function deleteUserInSupabase(
  id: string,
): Promise<{ ok: true; deletedEmail: string; authDeleted: boolean } | { ok: false; statusCode: number; error: string }> {
  const sb = requireClient();
  const existing = await findSupabaseUserById(id);
  if (!existing) {
    return { ok: false, statusCode: 404, error: 'ব্যবহারকারী খুঁজে পাওয়া যায়নি।' };
  }

  let authDeleted = false;
  if (existing.auth_uid) {
    const { error: authDelErr } = await sb.auth.admin.deleteUser(existing.auth_uid);
    if (authDelErr) {
      const msg = String(authDelErr.message || '').toLowerCase();
      const status = Number((authDelErr as { status?: number }).status || 0);
      // Tolerate already-removed Auth users so orphaned profile rows can still be cleaned up
      if (status !== 404 && !msg.includes('not found')) {
        console.error('Supabase Auth deleteUser failed:', authDelErr.message);
        return {
          ok: false,
          statusCode: 500,
          error: 'Supabase Auth থেকে ব্যবহারকারী মুছে ফেলা যায়নি।',
        };
      }
    } else {
      authDeleted = true;
    }
  }

  // Remove linked reporter record (published news articles remain preserved via ON DELETE SET NULL)
  await sb.from('reporters').delete().eq('user_id', id);

  const { error: delErr } = await sb.from('users').delete().eq('id', id);
  if (delErr) {
    console.error('Supabase users table delete failed:', delErr.message);
    return { ok: false, statusCode: 500, error: 'ব্যবহারকারীর প্রোফাইল মুছে ফেলা যায়নি।' };
  }

  return { ok: true, deletedEmail: existing.email, authDeleted };
}

export async function upsertSupabaseSettings(
  settingsEntries: Array<{ key: string; value: string }>,
  socialLinks: Array<{ id: number; url: string; is_active: boolean }>,
): Promise<Record<string, string>> {
  const sb = requireClient();
  if (settingsEntries.length > 0) {
    const nowIso = new Date().toISOString();
    let { error } = await sb
      .from('site_settings')
      .upsert(
        settingsEntries.map((e) => ({ key: e.key, value: e.value, updated_at: nowIso })),
        { onConflict: 'key' },
      );
    if (error && String(error.message || '').toLowerCase().includes('updated_at')) {
      const retry = await sb
        .from('site_settings')
        .upsert(
          settingsEntries.map((e) => ({ key: e.key, value: e.value })),
          { onConflict: 'key' },
        );
      error = retry.error;
    }
    if (error) {
      console.error('Supabase site_settings upsert failed:', {
        code: error.code,
        message: error.message,
        details: error.details,
      });
      throw error;
    }
  }
  for (const s of socialLinks) {
    const { error: socialErr } = await sb
      .from('social_links')
      .update({ url: s.url, is_active: s.is_active })
      .eq('id', s.id);
    if (socialErr) {
      console.warn('Supabase social_links update skipped:', socialErr.message);
    }
  }
  return getSupabaseSettingsMap();
}

export async function getInboxFromSupabase(): Promise<{
  messages: Array<Record<string, unknown>>;
  subscribers: Array<Record<string, unknown>>;
}> {
  const sb = requireClient();
  const [msgRes, subRes] = await Promise.all([
    sb.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('newsletter_subscribers').select('*').order('subscribed_at', { ascending: false }).limit(500),
  ]);
  return {
    messages: (msgRes.data || []) as Array<Record<string, unknown>>,
    subscribers: (subRes.data || []).map((s) => ({ ...s, is_active: boolToInt(s.is_active) })),
  };
}

export async function updateMessageStatusInSupabase(id: number, status: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from('contact_messages').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function getSitemapDataFromSupabase(): Promise<{
  categories: Array<{ slug: string }>;
  articles: Array<{ slug: string; updated_at: string; published_at: string }>;
}> {
  const sb = requireClient();
  await promoteSupabaseScheduledNews();
  const [catRes, artRes] = await Promise.all([
    sb.from('categories').select('slug').eq('is_active', true),
    sb
      .from('news')
      .select('slug, updated_at, published_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(1000),
  ]);
  return {
    categories: (catRes.data || []) as Array<{ slug: string }>,
    articles: (artRes.data || []) as Array<{ slug: string; updated_at: string; published_at: string }>,
  };
}
