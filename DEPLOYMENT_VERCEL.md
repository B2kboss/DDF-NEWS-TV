# DDF NEWS – Deployment Guide (Vercel & Supabase / Node.js)

## 1. Environment Variables
Configure the following variables in your hosting environment (Vercel Project Settings -> Environment Variables or AI Studio Secrets):

- `APP_URL`: Your production domain (e.g., `https://ddfnews.com`). Used for canonical URLs, Open Graph tags, `sitemap.xml`, and `robots.txt`.
- `AUTH_SECRET` *(Recommended for Vercel)*: A random 32+ character secret used to sign and verify session tokens consistently across serverless function invocations.
- `ADMIN_PASSCODE` *(Optional)*: Server-side Super Admin passcode override. If left unset, the first-run setup screen at `/admin` allows you to securely claim the initial Super Admin account.
- `SUPABASE_URL` *(Optional)*: Your Supabase Project URL (`https://<ref>.supabase.co`).
- `SUPABASE_ANON_KEY` *(Optional)*: Your Supabase anonymous/public key.
- `SUPABASE_SERVICE_ROLE_KEY` *(Optional, server-only)*: Never prefix with `VITE_` or expose to the browser.

## 2. Supabase Database Setup (When Deploying with Supabase)
1. Create a dedicated Supabase project for DDF NEWS at [supabase.com](https://supabase.com) (never reuse an unrelated legacy database).
2. Open the **SQL Editor** and execute `supabase/schema.sql` (or `supabase/migrations/001_ddf_news_complete.sql` if upgrading an existing DDF NEWS database).
3. Execute `supabase/rls_policies.sql` to enable Row Level Security across all tables and the `news-media` Storage bucket.
4. In **Authentication -> Providers**, ensure Email/Password authentication is enabled and create your initial Super Admin record in `public.users` with `role = 'super_admin'`.

## 3. Deploying on Vercel
1. Connect your GitHub repository to Vercel.
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Start Command (for Node server mode): `npm start`
5. Add your environment variables (`APP_URL`, `AUTH_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
6. Deploy and verify `/sitemap.xml`, `/robots.txt`, `/admin`, and `/reporter`.

## 4. Google Indexing & AdSense
1. Open `/admin` -> **Site & SEO Settings**.
2. Upload your official **DDF NEWS** logo image.
3. Paste your Google Search Console verification token to automatically inject the `google-site-verification` meta tag.
4. Submit `https://your-domain.com/sitemap.xml` in Google Search Console.
5. Configure your Google AdSense Publisher ID and ad slot codes in `/admin` -> **Advertisements**.
