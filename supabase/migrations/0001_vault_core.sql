-- ============================================================================
-- Freight Greatz — Supabase foundation, migration 0001: Vault core tables
-- ============================================================================
-- This is a PLAN artifact. It has NOT been run anywhere: no Supabase project
-- exists for Freight Greatz yet (see README.md — "Honest status").
--
-- The field model is a direct translation of the verified merge-v2 Vault
-- record layer (lib/vault.js in this repo, copied unchanged from
-- anchor-merge-v2) from its single JSON document (vault/profiles.json in the
-- old Blob store) into relational tables:
--
--   v2 document field                     -> this schema
--   ------------------------------------     --------------------------------
--   profiles{} (one object per profile)   -> public.vault_profiles (1 row each)
--   profile.records[]                     -> public.vault_records
--   doc.events[]                          -> public.vault_events
--   profile.anchor.digest / prevDigest    -> anchor_digest / anchor_prev_digest
--   profile.externalIds                   -> external_ids (jsonb, same shape)
--   leads (CRM / Leads Bank objects)      -> public.leads
--
-- Proof honesty is enforced IN THE SCHEMA, not just in app code:
--   * minted_on_chain has a CHECK that locks it to false. Nothing in this
--     system mints on-chain; the column exists so the false is on the record.
--   * anchor_state allows PROSPECT / NOT_ANCHORED / FAIL only. ANCHORED is
--     deliberately NOT an allowed value — this system never issues it. A
--     future, separately approved anchoring build would need its own
--     migration to add it.
--   * A digest proves INTEGRITY ONLY — never truth, legality, ownership,
--     identity, or enforceability. FAIL is a stored, visible state.
--
-- Ownership: every row carries owner_id = the Supabase Auth user who owns it
-- (the v2 model authenticates per account; RLS below keeps each account's
-- record layer private to that account).
-- ============================================================================

begin;

-- ---------------------------------------------------------------- profiles --
create table if not exists public.vault_profiles (
  id                text primary key,                       -- 'prf_' + random hex, minted by the app layer (as in v2)
  owner_id          uuid not null references auth.users (id) on delete cascade,
  kind              text not null default 'business',       -- lead | business | customer | carrier (v2: free-form, sliced to 30)
  display_name      text not null default '',
  source            text not null default 'manual',
  external_ids      jsonb not null default '{"greatzLeadId": null, "loadIds": [], "invoiceIds": [], "podIds": []}'::jsonb,
  anchor_state      text not null default 'PROSPECT'
                      check (anchor_state in ('PROSPECT', 'NOT_ANCHORED', 'FAIL')),
  anchor_algorithm  text not null default 'SHA-256',
  anchor_digest     text,                                   -- SHA-256 of the canonical-JSON profile digest input (lib/vault.js profileDigestInput)
  anchor_prev_digest text,                                  -- previous profile digest: the local hash chain
  anchor_computed_at timestamptz,
  minted_on_chain   boolean not null default false
                      check (minted_on_chain = false),      -- locked false at the database level
  chain_ref         text,                                   -- always null in this build; reserved, never populated here
  verification      jsonb not null default '{"identity": "UNVERIFIED", "insurance": "UNVERIFIED", "authority": "UNVERIFIED"}'::jsonb,
  crm               jsonb not null default '{"stage": "new", "owner": "", "updatedAt": null}'::jsonb,
  integrity_fail    boolean not null default false,
  audit             jsonb not null default '[]'::jsonb,     -- per-profile audit trail, same shape as v2 (capped in app code)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists vault_profiles_owner_idx
  on public.vault_profiles (owner_id);
create index if not exists vault_profiles_greatz_lead_idx
  on public.vault_profiles ((external_ids ->> 'greatzLeadId'));

-- ----------------------------------------------------------------- records --
create table if not exists public.vault_records (
  id          text primary key,                             -- 'rec_' + random hex (v2)
  owner_id    uuid not null references auth.users (id) on delete cascade,
  profile_id  text not null references public.vault_profiles (id) on delete cascade,
  type        text not null
                check (type in ('credential', 'insurance', 'claim', 'invoice',
                                'payment', 'contract', 'pod', 'form', 'document')),
  digest      text not null,                                -- SHA-256 of canonical JSON of payload (v2 digestOf)
  state       text not null default 'NOT_ANCHORED'
                check (state in ('NOT_ANCHORED', 'FAIL')),  -- a record whose recomputed digest mismatches flips to FAIL, visibly
  file_id     text,
  file_digest text,
  meta        jsonb not null default '{}'::jsonb,
  payload     jsonb not null,                               -- the exact payload that was digested (profileId, type, summary, meta, fileId, fileDigest, at)
  created_at  timestamptz not null default now()            -- v2 payload.at
);

create index if not exists vault_records_profile_idx
  on public.vault_records (profile_id);
create index if not exists vault_records_owner_idx
  on public.vault_records (owner_id);

-- ------------------------------------------------------------------ events --
create table if not exists public.vault_events (
  id         bigint generated always as identity primary key,
  owner_id   uuid not null references auth.users (id) on delete cascade,
  ts         timestamptz not null default now(),
  actor      text not null default '',                      -- account email, as in v2
  action     text not null,                                 -- profile.ensure | record.seal.<type> | profile.verify.<field>=<value> | vault.recompute | ...
  profile_id text,
  digest     text
);

create index if not exists vault_events_owner_ts_idx
  on public.vault_events (owner_id, ts desc);

-- ------------------------------------------------------------------- leads --
-- Mirrors the app's lead objects: the CRM index fields (key, name, type,
-- date, source, city, state, reason) plus the qualification fields the app
-- carries (why / who / phone / website / contact / heat / score / stage) and
-- the Master Build Standard §9 six-field gate. A missing gate piece means
-- the lead is INCOMPLETE — it can never be HOT. No pricing columns exist on
-- purpose: per-load pricing is unestablished, contract/per-job only, never
-- hourly, and a daily target is never stored as a guarantee or a charge.
create table if not exists public.leads (
  id            text primary key,                           -- the app's lead id (FG-YYYYMMDD-NNN in the Lead Engine)
  owner_id      uuid not null references auth.users (id) on delete cascade,
  name          text not null default '',
  type          text not null default '',
  source        text not null default '',                   -- where the lead was found (cited source)
  source_url    text,
  city          text not null default '',
  state         text not null default '',
  reason        text not null default '',                   -- the cited hot indication (asking / using / overflow / hiring)
  why           text,                                       -- gate: WHY
  who           text,                                       -- gate: WHO (decision maker / contact)
  where_from    text,                                       -- gate: WHERE FROM
  moving_freight text,                                      -- gate: MOVING FREIGHT
  paying_good   text,                                       -- gate: PAYING GOOD
  clean_fit     text,                                       -- gate: CLEAN-FIT (client covers their possessions; license/registration/clean record/vehicle)
  phone         text,
  website       text,
  contact       text,
  heat          integer,                                    -- 0-100 when rated; null while unrated
  temperature   text not null default 'INCOMPLETE'
                  check (temperature in ('HOT', 'WARM', 'NURTURE', 'INCOMPLETE')),
  stage         text not null default 'new',                -- CRM stage
  profile_id    text references public.vault_profiles (id) on delete set null,  -- the lead's cryptographic profile (v2 externalIds.greatzLeadId link)
  lead_date     date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists leads_owner_idx
  on public.leads (owner_id);
create index if not exists leads_owner_temp_idx
  on public.leads (owner_id, temperature);

-- --------------------------------------------------------- row level security --
-- Every table: an account sees and writes only its own rows. The Vault hides
-- nothing inside a profile (FAIL included) — but one account's record layer
-- is never another account's business.
alter table public.vault_profiles enable row level security;
alter table public.vault_records  enable row level security;
alter table public.vault_events   enable row level security;
alter table public.leads          enable row level security;

drop policy if exists vault_profiles_owner_all on public.vault_profiles;
create policy vault_profiles_owner_all on public.vault_profiles
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists vault_records_owner_all on public.vault_records;
create policy vault_records_owner_all on public.vault_records
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists vault_events_owner_all on public.vault_events;
create policy vault_events_owner_all on public.vault_events
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists leads_owner_all on public.leads;
create policy leads_owner_all on public.leads
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

commit;

-- ============================================================================
-- Deliberately NOT in this migration:
--   * No seed data. No leads, no profiles, no example rows — nothing invented.
--   * No storage buckets yet. POD / document files move to Supabase Storage
--     in a later migration, once the project exists and file rules are set.
--   * No ANCHORED state, no chain writes, no minting — see the header.
--   * Digest computation stays in the app layer (lib/vault.js canon/digestOf
--     rules) so the SQL rows and the on-device model produce identical
--     digests; recompute/verify runs through the same code path as v2.
-- ============================================================================
