import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null | undefined;

export function isServerSupabaseConfigured(): boolean {
  const url = (process.env['SUPABASE_URL'] || '').trim();
  const serviceKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
  return Boolean(url && serviceKey);
}

/**
 * Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import this module from client-side code under src/.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (cachedAdminClient !== undefined) return cachedAdminClient;
  const url = (process.env['SUPABASE_URL'] || '').trim();
  const serviceKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
  if (!url || !serviceKey) {
    cachedAdminClient = null;
    return null;
  }
  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAdminClient;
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
