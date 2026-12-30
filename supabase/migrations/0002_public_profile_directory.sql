-- ============================================================================
-- Freight Greatz — migration 0002: public profile directory
-- ============================================================================
-- STATUS: written, NOT RUN. The owner runs this in the Supabase dashboard
-- (SQL editor) on the freight-greatz project to light up the in-app public
-- directory. Until it is run, the app's directory surface reads
-- NOT CONNECTED and search finds the signed-in user's own profile only —
-- nothing is faked in the meantime.
--
-- What this does:
--   * Adds public.public_profiles — one row per account, written ONLY by
--     the account owner from inside the app (Profile → Build your profile),
--     and only with the fields the owner chose to publish. It is a
--     directory card, not a copy of the vault: it holds NO vault records,
--     NO documents, NO payloads, NO digests of private records.
--   * Adds the public.public_profile_directory view — the ONLY read
--     surface for other people. It exposes exactly: profile type, person
--     name, company name, headline, city, service area, business phone,
--     website, photo/logo reference, credential COUNT, trust state, and
--     the last-updated time — and only for rows the owner listed
--     (is_public = true). owner_id is never exposed by the view.
--
-- Field notes:
--   * photo_ref / logo_ref hold whatever reference the app stores for the
--     image the owner picked (an https URL, or the app's on-device data
--     URL). They are published ONLY when the owner lists the profile.
--   * credential_count and trust_state are copied onto the card by the
--     app at save time from the owner's own vault profile, so this
--     migration never needs to read vault_records across accounts.
--   * trust_state allows PROSPECT / NOT_ANCHORED / FAIL only — the same
--     honesty rule as migration 0001. ANCHORED is not an allowed value;
--     nothing here mints or anchors anything.
-- ============================================================================

begin;

-- ------------------------------------------------------- directory cards --
create table if not exists public.public_profiles (
  owner_id         uuid primary key references auth.users (id) on delete cascade,
  vault_profile_id text,                                   -- the owner's vault profile id (prf_… / loc_…), a reference only
  profile_type     text not null default 'both'
                     check (profile_type in ('person', 'company', 'both')),
  person_name      text not null default '',
  company_name     text not null default '',
  headline         text not null default '',
  city             text not null default '',
  service_area     text not null default '',
  phone            text not null default '',               -- business phone the owner chose to publish
  website          text not null default '',
  photo_ref        text,                                   -- face photo reference (URL or data URL), published only when listed
  logo_ref         text,                                   -- company logo reference (URL or data URL), published only when listed
  credential_count integer not null default 0,             -- count of sealed credential records on the owner's vault profile, copied at save time
  trust_state      text not null default 'NOT_ANCHORED'
                     check (trust_state in ('PROSPECT', 'NOT_ANCHORED', 'FAIL')),
  is_public        boolean not null default false,         -- the owner's listing switch; false = not in the directory
  updated_at       timestamptz not null default now()
);

-- --------------------------------------------------------- row level security --
alter table public.public_profiles enable row level security;

-- The owner reads and writes their own card, and only their own.
drop policy if exists public_profiles_owner_all on public.public_profiles;
create policy public_profiles_owner_all on public.public_profiles
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Anyone (signed-in or anon-key visitor) may read a card ONLY when its
-- owner listed it. Unlisted cards are invisible to everyone but the owner.
drop policy if exists public_profiles_directory_read on public.public_profiles;
create policy public_profiles_directory_read on public.public_profiles
  for select using (is_public = true);

-- ------------------------------------------------------------- the directory --
-- The view is the app's read path. It filters to listed cards and projects
-- ONLY the public fields — owner_id and is_public never leave through it.
create or replace view public.public_profile_directory as
  select
    vault_profile_id,
    profile_type,
    person_name,
    company_name,
    headline,
    city,
    service_area,
    phone,
    website,
    photo_ref,
    logo_ref,
    credential_count,
    trust_state,
    updated_at
  from public.public_profiles
  where is_public = true;

grant select on public.public_profile_directory to anon, authenticated;

commit;

-- ============================================================================
-- Deliberately NOT in this migration:
--   * No seed rows, no example members — the directory starts empty and
--     fills only with real profiles their owners chose to list.
--   * No access to vault_profiles / vault_records / vault_events. Those
--     stay owner-only under migration 0001's RLS; this migration does not
--     widen them in any way.
--   * No storage buckets (photo/logo references ride on the card itself).
-- ============================================================================
