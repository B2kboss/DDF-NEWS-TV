import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminKey = '';
let cachedAuthClient: SupabaseClient | null = null;
let cachedAuthKey = '';

function getServerSupabaseUrl(): string {
  return (process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'] || '')
    .trim()
    .replace(/\/+$/, '');
}

function getServerServiceRoleKey(): string {
  return (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
}

function getServerPublicAuthApiKey(): string {
  return (
    process.env['SUPABASE_ANON_KEY'] ||
    process.env['VITE_SUPABASE_ANON_KEY'] ||
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    ''
  ).trim();
}

function getServerAuthApiKey(): string {
  return (
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    process.env['SUPABASE_ANON_KEY'] ||
    process.env['VITE_SUPABASE_ANON_KEY'] ||
    ''
  ).trim();
}

export function isServerSupabaseConfigured(): boolean {
  return Boolean(getServerSupabaseUrl() && getServerServiceRoleKey());
}

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(getServerSupabaseUrl() && getServerPublicAuthApiKey());
}

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import this module from client-side code under src/.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = getServerSupabaseUrl();
  const serviceKey = getServerServiceRoleKey();
  if (!url || !serviceKey) {
    return null;
  }
  const cacheKey = `${url}|${serviceKey}`;
  if (cachedAdminClient && cachedAdminKey === cacheKey) {
    return cachedAdminClient;
  }
  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedAdminKey = cacheKey;
  return cachedAdminClient;
}

/**
 * Server-side Supabase client used to verify incoming user access tokens via auth.getUser(jwt).
 * Works with SUPABASE_SERVICE_ROLE_KEY or falls back to SUPABASE_ANON_KEY / VITE_SUPABASE_ANON_KEY.
 */
export function getSupabaseAuthVerifier(): SupabaseClient | null {
  const url = getServerSupabaseUrl();
  const apiKey = getServerAuthApiKey();
  if (!url || !apiKey) {
    return null;
  }
  const cacheKey = `${url}|${apiKey}`;
  if (cachedAuthClient && cachedAuthKey === cacheKey) {
    return cachedAuthClient;
  }
  cachedAuthClient = createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedAuthKey = cacheKey;
  return cachedAuthClient;
}

/**
 * Creates a one-shot non-persisting Supabase client for password verification during login
 * so concurrent logins never share auth state. Prefers anon key over service-role key.
 */
export function createEphemeralSupabaseAuthClient(): SupabaseClient | null {
  const url = getServerSupabaseUrl();
  const apiKey = getServerPublicAuthApiKey();
  if (!url || !apiKey) {
    return null;
  }
  return createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function uploadBufferToSupabaseStorage(
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<string | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  try {
    const { error } = await client.storage
      .from('news-media')
      .upload(filename, buffer, { contentType, upsert: false });
    if (error) {
      console.warn('Supabase storage upload skipped:', error.message);
      return null;
    }
    const { data } = client.storage.from('news-media').getPublicUrl(filename);
    return data?.publicUrl || null;
  } catch (err) {
    console.warn('Supabase storage error:', err);
    return null;
  }
}
