-- =============================================================================
-- StudioHub V2 — Supabase PostgreSQL Schema, Triggers, RLS, Realtime & Storage
-- =============================================================================
-- Run this script once in your Supabase SQL Editor.
-- Safe to inspect and re-run helper/policy definitions; uses IF NOT EXISTS where
-- appropriate.
-- =============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- 1.1 studio_invites
CREATE TABLE IF NOT EXISTS public.studio_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  default_role text NOT NULL DEFAULT 'Programmer'
    CHECK (default_role IN ('Lead', 'Programmer', 'Artist', 'Designer', 'Audio', 'QA')),
  max_uses integer NOT NULL DEFAULT 10 CHECK (max_uses > 0),
  uses_count integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.2 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL DEFAULT 'Programmer'
    CHECK (role IN ('Lead', 'Programmer', 'Artist', 'Designer', 'Audio', 'QA')),
  status text NOT NULL DEFAULT 'In Flow'
    CHECK (status IN ('In Flow', 'Testing', 'Blocked', 'Away')),
  current_focus text NOT NULL DEFAULT '',
  active_tool text NOT NULL DEFAULT 'Manual'
    CHECK (active_tool IN ('Claude CLI', 'Antigravity', 'ChatGPT', 'Roblox Studio', 'Manual')),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  personal_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  avatar_color text NOT NULL DEFAULT '#8b5cf6',
  status_manual_override boolean NOT NULL DEFAULT false,
  discord_muted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 milestones
CREATE TABLE IF NOT EXISTS public.milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  target_date date,
  status text NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Planned', 'Active', 'Completed')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.4 tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  milestone_id uuid REFERENCES public.milestones(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'Todo'
    CHECK (status IN ('Todo', 'In Progress', 'Ready for Handoff', 'Done')),
  is_blocked boolean NOT NULL DEFAULT false,
  blocker_reason text NOT NULL DEFAULT '',
  attachments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- 1.5 notes
CREATE TABLE IF NOT EXISTS public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  is_locked boolean NOT NULL DEFAULT false,
  is_core boolean NOT NULL DEFAULT false,
  attachments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- 1.6 bugs
CREATE TABLE IF NOT EXISTS public.bugs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  severity text NOT NULL DEFAULT 'Medium'
    CHECK (severity IN ('Critical', 'Medium', 'Minor')),
  repro_steps text NOT NULL DEFAULT '',
  media_url text,
  is_fixed boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- 1.7 comments
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_type text NOT NULL CHECK (parent_type IN ('task', 'bug')),
  parent_id uuid NOT NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.8 activity_logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_tasks_owner_id ON public.tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_tasks_milestone_id ON public.tasks(milestone_id);
CREATE INDEX IF NOT EXISTS idx_tasks_deleted_at ON public.tasks(deleted_at);
CREATE INDEX IF NOT EXISTS idx_notes_owner_id ON public.notes(owner_id);
CREATE INDEX IF NOT EXISTS idx_notes_deleted_at ON public.notes(deleted_at);
CREATE INDEX IF NOT EXISTS idx_bugs_reporter_id ON public.bugs(reporter_id);
CREATE INDEX IF NOT EXISTS idx_bugs_assignee_id ON public.bugs(assignee_id);
CREATE INDEX IF NOT EXISTS idx_bugs_deleted_at ON public.bugs(deleted_at);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON public.comments(parent_type, parent_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Helper Functions & Triggers
-- -----------------------------------------------------------------------------

-- Check if current authenticated user has a studio profile
CREATE OR REPLACE FUNCTION public.is_studio_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid());
$$;

-- Check if current authenticated user has Lead role
CREATE OR REPLACE FUNCTION public.is_lead()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'Lead');
$$;

-- Publicly callable invite validation RPC (does not expose full invites table)
CREATE OR REPLACE FUNCTION public.validate_studio_invite(invite_code text)
RETURNS TABLE(valid boolean, default_role text, message text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite public.studio_invites%ROWTYPE;
BEGIN
  IF invite_code IS NULL OR length(trim(invite_code)) = 0 THEN
    RETURN QUERY SELECT false, NULL::text, 'Invite code is required.'::text;
    RETURN;
  END IF;

  SELECT *
    INTO v_invite
    FROM public.studio_invites
   WHERE upper(code) = upper(trim(invite_code))
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text, 'Invalid studio invite code.'::text;
    RETURN;
  END IF;

  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= now() THEN
    RETURN QUERY SELECT false, NULL::text, 'This invite code has expired.'::text;
    RETURN;
  END IF;

  IF v_invite.uses_count >= v_invite.max_uses THEN
    RETURN QUERY SELECT false, NULL::text, 'This invite code has reached its max uses.'::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT true, v_invite.default_role, 'Valid studio invite.'::text;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_studio_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_studio_invite(text) TO anon, authenticated;

-- Atomic invite consumption + profile provisioning on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_studio_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_name text;
  v_color text;
  v_invite public.studio_invites%ROWTYPE;
  v_palette text[] := ARRAY[
    '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#3b82f6'
  ];
BEGIN
  v_code := upper(trim(coalesce(NEW.raw_user_meta_data->>'invite_code', '')));
  v_name := coalesce(nullif(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1));

  IF length(v_code) = 0 THEN
    RAISE EXCEPTION 'Studio invite code is required to sign up.';
  END IF;

  SELECT *
    INTO v_invite
    FROM public.studio_invites
   WHERE upper(code) = v_code
     AND uses_count < max_uses
     AND (expires_at IS NULL OR expires_at > now())
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid, expired, or exhausted studio invite code.';
  END IF;

  UPDATE public.studio_invites
     SET uses_count = uses_count + 1
   WHERE id = v_invite.id;

  v_color := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'avatar_color'), ''),
    v_palette[1 + floor(random() * array_length(v_palette, 1))::int]
  );

  INSERT INTO public.profiles (
    id,
    name,
    role,
    avatar_color,
    last_heartbeat_at
  ) VALUES (
    NEW.id,
    v_name,
    v_invite.default_role,
    v_color,
    now()
  );

  INSERT INTO public.activity_logs (actor_id, action, target_title)
  VALUES (NEW.id, 'joined the studio as ' || v_invite.default_role, v_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_studio_user();

-- Touch updated_at and updated_by helper
CREATE OR REPLACE FUNCTION public.touch_updated_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF auth.uid() IS NOT NULL THEN
    NEW.updated_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_touch_updated ON public.tasks;
CREATE TRIGGER trg_tasks_touch_updated
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_fields();

DROP TRIGGER IF EXISTS trg_notes_touch_updated ON public.notes;
CREATE TRIGGER trg_notes_touch_updated
  BEFORE UPDATE ON public.notes
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_fields();

DROP TRIGGER IF EXISTS trg_bugs_touch_updated ON public.bugs;
CREATE TRIGGER trg_bugs_touch_updated
  BEFORE UPDATE ON public.bugs
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_fields();

-- Prevent non-Lead users from changing their own role
CREATE OR REPLACE FUNCTION public.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_lead() THEN
      RAISE EXCEPTION 'Only a Lead can change member roles.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_role_change();

-- Enforce Locked Notes rule: cannot edit or delete while is_locked = true
CREATE OR REPLACE FUNCTION public.guard_locked_notes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_locked THEN
      RAISE EXCEPTION 'Note is locked. Unlock it before deleting.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.is_locked THEN
    -- Only allow unlocking (setting is_locked = false) by owner or Lead without mutating content simultaneously
    IF NEW.is_locked = false THEN
      IF auth.uid() IS NULL OR (auth.uid() <> OLD.owner_id AND NOT public.is_lead()) THEN
        RAISE EXCEPTION 'Only the note creator or a Lead can unlock this note.';
      END IF;
      IF NEW.title IS DISTINCT FROM OLD.title
         OR NEW.content IS DISTINCT FROM OLD.content
         OR NEW.is_core IS DISTINCT FROM OLD.is_core
         OR NEW.attachments_json IS DISTINCT FROM OLD.attachments_json
         OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
        RAISE EXCEPTION 'Unlock the note first before editing or deleting it.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Note is locked. Unlock it before editing.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notes_lock_guard ON public.notes;
CREATE TRIGGER trg_notes_lock_guard
  BEFORE UPDATE OR DELETE ON public.notes
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_locked_notes();

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- -----------------------------------------------------------------------------

ALTER TABLE public.studio_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- studio_invites: Leads manage invites
DROP POLICY IF EXISTS "Leads can view studio invites" ON public.studio_invites;
CREATE POLICY "Leads can view studio invites"
  ON public.studio_invites FOR SELECT
  TO authenticated
  USING (public.is_lead());

DROP POLICY IF EXISTS "Leads can insert studio invites" ON public.studio_invites;
CREATE POLICY "Leads can insert studio invites"
  ON public.studio_invites FOR INSERT
  TO authenticated
  WITH CHECK (public.is_lead());

DROP POLICY IF EXISTS "Leads can update studio invites" ON public.studio_invites;
CREATE POLICY "Leads can update studio invites"
  ON public.studio_invites FOR UPDATE
  TO authenticated
  USING (public.is_lead())
  WITH CHECK (public.is_lead());

DROP POLICY IF EXISTS "Leads can delete studio invites" ON public.studio_invites;
CREATE POLICY "Leads can delete studio invites"
  ON public.studio_invites FOR DELETE
  TO authenticated
  USING (public.is_lead());

-- profiles: All studio members can read; owner or Lead can update
DROP POLICY IF EXISTS "Studio members can read profiles" ON public.profiles;
CREATE POLICY "Studio members can read profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Users or Leads can update profiles" ON public.profiles;
CREATE POLICY "Users or Leads can update profiles"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_lead())
  WITH CHECK (auth.uid() = id OR public.is_lead());

-- milestones: Studio members read; creator or Lead manage
DROP POLICY IF EXISTS "Studio members can read milestones" ON public.milestones;
CREATE POLICY "Studio members can read milestones"
  ON public.milestones FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Studio members can create milestones" ON public.milestones;
CREATE POLICY "Studio members can create milestones"
  ON public.milestones FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND (created_by = auth.uid() OR public.is_lead()));

DROP POLICY IF EXISTS "Creator or Lead can update milestones" ON public.milestones;
CREATE POLICY "Creator or Lead can update milestones"
  ON public.milestones FOR UPDATE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_lead())
  WITH CHECK (created_by = auth.uid() OR public.is_lead());

DROP POLICY IF EXISTS "Creator or Lead can delete milestones" ON public.milestones;
CREATE POLICY "Creator or Lead can delete milestones"
  ON public.milestones FOR DELETE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_lead());

-- tasks: Studio members read; owner or Lead edit/soft-delete/hard-delete
DROP POLICY IF EXISTS "Studio members can read tasks" ON public.tasks;
CREATE POLICY "Studio members can read tasks"
  ON public.tasks FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Owner or Lead can create tasks" ON public.tasks;
CREATE POLICY "Owner or Lead can create tasks"
  ON public.tasks FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND (owner_id = auth.uid() OR public.is_lead()));

DROP POLICY IF EXISTS "Owner or Lead can update tasks" ON public.tasks;
CREATE POLICY "Owner or Lead can update tasks"
  ON public.tasks FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_lead())
  WITH CHECK (owner_id = auth.uid() OR public.is_lead());

DROP POLICY IF EXISTS "Owner or Lead can delete tasks" ON public.tasks;
CREATE POLICY "Owner or Lead can delete tasks"
  ON public.tasks FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_lead());

-- notes: Studio members read; owner or Lead edit/delete (lock enforced by trigger)
DROP POLICY IF EXISTS "Studio members can read notes" ON public.notes;
CREATE POLICY "Studio members can read notes"
  ON public.notes FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Owner or Lead can create notes" ON public.notes;
CREATE POLICY "Owner or Lead can create notes"
  ON public.notes FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND (owner_id = auth.uid() OR public.is_lead()));

DROP POLICY IF EXISTS "Owner or Lead can update notes" ON public.notes;
CREATE POLICY "Owner or Lead can update notes"
  ON public.notes FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_lead())
  WITH CHECK (owner_id = auth.uid() OR public.is_lead());

DROP POLICY IF EXISTS "Owner or Lead can delete unlocked notes" ON public.notes;
CREATE POLICY "Owner or Lead can delete unlocked notes"
  ON public.notes FOR DELETE
  TO authenticated
  USING ((owner_id = auth.uid() OR public.is_lead()) AND is_locked = false);

-- bugs: Studio members read; reporter, assignee, or Lead edit/delete
DROP POLICY IF EXISTS "Studio members can read bugs" ON public.bugs;
CREATE POLICY "Studio members can read bugs"
  ON public.bugs FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Studio members can report bugs" ON public.bugs;
CREATE POLICY "Studio members can report bugs"
  ON public.bugs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND (reporter_id = auth.uid() OR public.is_lead()));

DROP POLICY IF EXISTS "Reporter, assignee, or Lead can update bugs" ON public.bugs;
CREATE POLICY "Reporter, assignee, or Lead can update bugs"
  ON public.bugs FOR UPDATE
  TO authenticated
  USING (reporter_id = auth.uid() OR assignee_id = auth.uid() OR public.is_lead())
  WITH CHECK (reporter_id = auth.uid() OR assignee_id = auth.uid() OR public.is_lead());

DROP POLICY IF EXISTS "Reporter, assignee, or Lead can delete bugs" ON public.bugs;
CREATE POLICY "Reporter, assignee, or Lead can delete bugs"
  ON public.bugs FOR DELETE
  TO authenticated
  USING (reporter_id = auth.uid() OR assignee_id = auth.uid() OR public.is_lead());

-- comments: Any studio member can read & add; author or Lead can delete
DROP POLICY IF EXISTS "Studio members can read comments" ON public.comments;
CREATE POLICY "Studio members can read comments"
  ON public.comments FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Studio members can add comments" ON public.comments;
CREATE POLICY "Studio members can add comments"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND author_id = auth.uid());

DROP POLICY IF EXISTS "Author or Lead can delete comments" ON public.comments;
CREATE POLICY "Author or Lead can delete comments"
  ON public.comments FOR DELETE
  TO authenticated
  USING (author_id = auth.uid() OR public.is_lead());

-- activity_logs: Studio members can read & insert own logs
DROP POLICY IF EXISTS "Studio members can read activity logs" ON public.activity_logs;
CREATE POLICY "Studio members can read activity logs"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_studio_member());

DROP POLICY IF EXISTS "Studio members can insert activity logs" ON public.activity_logs;
CREATE POLICY "Studio members can insert activity logs"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_studio_member() AND actor_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 4. Realtime Publication
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'profiles',
    'milestones',
    'tasks',
    'notes',
    'bugs',
    'comments',
    'activity_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF NOT EXISTS (
      SELECT 1
        FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Storage Bucket for Task/Note/Bug Previews
-- -----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('studio-media', 'studio-media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Authenticated studio media upload" ON storage.objects;
CREATE POLICY "Authenticated studio media upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'studio-media' AND public.is_studio_member());

DROP POLICY IF EXISTS "Public studio media read" ON storage.objects;
CREATE POLICY "Public studio media read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'studio-media');

DROP POLICY IF EXISTS "Owner or Lead studio media delete" ON storage.objects;
CREATE POLICY "Owner or Lead studio media delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'studio-media' AND (owner = auth.uid() OR public.is_lead()));

-- -----------------------------------------------------------------------------
-- 6. Seed Helper: Initial Lead Invite Code
-- -----------------------------------------------------------------------------
-- Use code GLITCH-2026 to register the initial Lead account.
-- Additional role invite codes can be generated inside Profile Settings by any Lead,
-- or inserted directly into public.studio_invites below.

INSERT INTO public.studio_invites (code, default_role, max_uses, expires_at)
VALUES ('GLITCH-2026', 'Lead', 5, now() + interval '90 days')
ON CONFLICT (code) DO NOTHING;

-- Optional starter invites for teammates (uncomment if desired):
-- INSERT INTO public.studio_invites (code, default_role, max_uses, expires_at)
-- VALUES
--   ('DEV-2026', 'Programmer', 10, now() + interval '90 days'),
--   ('ART-2026', 'Artist', 10, now() + interval '90 days'),
--   ('QA-2026', 'QA', 10, now() + interval '90 days')
-- ON CONFLICT (code) DO NOTHING;
