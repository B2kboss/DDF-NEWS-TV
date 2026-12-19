-- DDF NEWS – Migration 003: Reporter Status Lifecycle & Auth Signup Trigger
-- Safe to run multiple times in Supabase SQL Editor.

-- 1. Add status moderation columns to public.reporters if missing
ALTER TABLE public.reporters
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE public.reporters
  ADD COLUMN IF NOT EXISTS status_reason TEXT;

ALTER TABLE public.reporters
  ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Sync existing rows with is_active before attaching the CHECK constraint
UPDATE public.reporters
SET status = CASE WHEN is_active IS FALSE THEN 'suspended' ELSE 'active' END
WHERE status IS NULL
   OR status NOT IN ('pending', 'active', 'suspended', 'reported', 'rejected');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reporters_status_check'
      AND conrelid = 'public.reporters'::regclass
  ) THEN
    ALTER TABLE public.reporters
      ADD CONSTRAINT reporters_status_check
      CHECK (status IN ('pending', 'active', 'suspended', 'reported', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reporters_status ON public.reporters(status);
CREATE INDEX IF NOT EXISTS idx_reporters_user_id ON public.reporters(user_id);

-- 3. Trigger function: auto-add newly signed-up auth.users into public.reporters
--    (and sync public.users when that table exists).
--    Never trusts user-editable raw_user_meta_data->>'role'.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user_to_reporter()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_name TEXT;
  v_designation TEXT;
  v_location TEXT;
  v_phone TEXT;
  v_avatar TEXT;
  v_role TEXT;
  v_public_user_id UUID := NULL;
  v_initial_status TEXT;
  v_initial_active BOOLEAN;
BEGIN
  v_email := LOWER(COALESCE(NEW.email, ''));
  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'নতুন প্রতিবেদক'
  );
  v_designation := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'designation'), ''),
    'নিজস্ব প্রতিবেদক'
  );
  v_location := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'beat_location'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'location'), ''),
    'বাংলাদেশ'
  );
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '');
  v_avatar := NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), '');

  -- Only trust server-controlled app_metadata for privileged roles
  v_role := LOWER(COALESCE(NULLIF(TRIM(NEW.raw_app_meta_data->>'role'), ''), 'reporter'));
  IF v_role NOT IN ('super_admin', 'admin', 'editor', 'reporter') THEN
    v_role := 'reporter';
  END IF;

  -- Privileged roles start active; self-registered signups start pending for admin review
  IF v_role IN ('super_admin', 'admin', 'editor') THEN
    v_initial_status := 'active';
    v_initial_active := TRUE;
  ELSE
    v_initial_status := 'pending';
    v_initial_active := FALSE;
  END IF;

  -- Sync public.users if it exists so reporters.user_id FK resolves cleanly
  IF to_regclass('public.users') IS NOT NULL AND v_email <> '' THEN
    INSERT INTO public.users (auth_uid, email, full_name, role, status, avatar_url)
    VALUES (NEW.id, v_email, v_name, v_role, 'active', v_avatar)
    ON CONFLICT (email) DO UPDATE
      SET auth_uid = EXCLUDED.auth_uid,
          full_name = COALESCE(NULLIF(public.users.full_name, ''), EXCLUDED.full_name),
          updated_at = NOW()
    RETURNING id INTO v_public_user_id;
  END IF;

  -- Insert into public.reporters if not already present (matches user_id or email)
  IF NOT EXISTS (
    SELECT 1 FROM public.reporters r
    WHERE (v_public_user_id IS NOT NULL AND r.user_id = v_public_user_id)
       OR (v_email <> '' AND LOWER(COALESCE(r.email, '')) = v_email)
  ) THEN
    INSERT INTO public.reporters (
      user_id,
      name,
      designation,
      beat_location,
      email,
      phone,
      avatar_url,
      status,
      is_active,
      status_updated_at
    )
    VALUES (
      v_public_user_id,
      v_name,
      v_designation,
      v_location,
      NULLIF(v_email, ''),
      v_phone,
      v_avatar,
      v_initial_status,
      v_initial_active,
      NOW()
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Attach trigger to auth.users (idempotent)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user_to_reporter();
