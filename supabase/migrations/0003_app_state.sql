-- ============================================================================
-- Freight Greatz — migration 0003: account state sync (app_state)
-- ============================================================================
-- STATUS: written, NOT RUN. The owner runs this in the Supabase dashboard
-- (SQL editor) on the freight-greatz project to light up account sync.
-- Until it is run, the app's sync banner reads NOT CONNECTED with this
-- step named — it never falls back to the old misleading "the server did
-- not accept the save" (that message belonged to the legacy /api/sync
-- endpoint, which does not exist on GitHub Pages hosting).
--
-- What this does:
--   * Adds public.app_state — ONE row per account holding the app's saved
--     state copy (the syncPayload from greatz.html: profile, settings,
--     lead overlays, on-device vault records). Newest save wins; signing
--     in on another device loads the account's newest copy.
--   * API KEYS ARE NEVER IN THIS TABLE: the app's payload builder strips
--     S.keys / gkey / bkey / akey / mapbox / traccar / valhalla before any
--     save, by design, and this migration changes nothing about that. The
--     legacy server's encrypted PIN key vault is not part of this build —
--     keys stay on the device.
--   * RLS: an account reads and writes only its own row
--     (owner_id = auth.uid()), same pattern as migration 0001.
-- ============================================================================

begin;

create table if not exists public.app_state (
  owner_id  uuid primary key references auth.users (id) on delete cascade,
  state     jsonb not null default '{}'::jsonb,
  saved_at  timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists app_state_owner_all on public.app_state;
create policy app_state_owner_all on public.app_state
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

commit;
