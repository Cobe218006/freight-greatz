# Freight Greatz — GitHub-route foundation package

The Freight Greatz app (one app, three centers — Greatz AI · Proof Vault ·
Cloud9) packaged for the settled stack: **GitHub is the code home, GitHub
Pages hosts the front, Supabase is the owned foundation** (auth / sessions /
database / storage) replacing the suspended Vercel Blob store. Built under
the Master Build Standard (`~/workspace/master-build-standard/`): no lock-in,
proof honesty always — a hash proves integrity only, records stay
**PROSPECT / NOT ANCHORED**, **NOT MINTED ON-CHAIN**, FAIL stays visible.

## Honest status — read this first

**Foundation is live; the app is not launched yet.**

- **Steps 1–2 DONE (2026-12-30).** The owner's Supabase project
  **freight-greatz** exists (ref `mreyqjiurvunmzynyjtf`) and migration
  `0001_vault_core.sql` ran and was verified in the dashboard: 4 tables
  (`vault_profiles`, `vault_records`, `vault_events`, `leads`) and all 4
  `*_owner_all` RLS policies.
- **Steps 3–7 are CODE-COMPLETE locally (2026-12-30), not yet live.** The
  Vault transport is implemented against the migration tables and passes
  the ported v2 handler suite **14/14** against a mock Supabase client
  (`supabase/tests/`). The front loads supabase-js + the Supabase clients,
  the gate points at `FG_SUPABASE` when a device is configured, and a
  backfill script exists (`supabase/backfill-supabase.js`, dry-run tested;
  exercised only against a local fake, never the real project).
- **Nothing is deployed.** This folder has not been pushed to GitHub and is
  not live on GitHub Pages or anywhere else. The live app today is still the
  existing build (see `~/workspace/anchor-merge-v2/REPORT.md`).
- **The project config is no longer baked in** (secrets pass, 2027-01-02).
  `supabase/client/supabase-client.js` ships with empty placeholders.
  A device connects by saving the project URL and publishable key in
  Profile or on the gate card (`localStorage fg_supabase_cfg`), or by
  saving the same values in ops Settings (`FG_RUNTIME`). Until then
  sign-in and server Vault stay **NOT CONNECTED**. The Phase 1 ops
  console (`ops/`) works offline without Supabase. See
  `docs/SECRETS-TO-ROTATE.md`. The previous baked-key behavior is
  historical. Only if the supabase-js library itself
  fails to load does the app fall back to its **on-device mode** as in v2:
  the Vault center shows the SERVER STORAGE NOT CONNECTED banner, profiles
  and seals live in the on-device model with the same labels and hash
  chain, and failed server
  writes queue locally. Nothing pretends to be connected.
- **Still NOT CONNECTED / not done:** the on-his-screen auth round trip
  with his account, the backfill run under his account, file storage,
  FMCSA / HubSpot / OAuth (Google/GitHub buttons stay "not activated
  yet"), OpenSEO / GeoReady / Traccar / Valhalla — the same honest list as
  the v2 report.
- The front gate design (email + PIN, then passkey/TOTP two-step) is
  unchanged; only its session store moves — see `supabase/AUTH-WIRING.md`.

## What's in the package

| Path | What it is |
|---|---|
| `index.html` | Root entry — relative redirect to `greatz.html` (GitHub Pages serves `index.html` at the root). |
| `greatz.html` | The app shell/face (map-first, v2 Vault surfaces inside). Was byte-identical to v2; 2026-12-30 wiring edits logged in BUILD-STATUS.md (Supabase script loads, gate session branches active only when a device is configured, Profile connect card). |
| `modules/vault-client.js` | Vault client layer (badges, Vault center, write hooks, on-device fallback). Was byte-identical to v2; 2026-12-30 transport edits logged in BUILD-STATUS.md (`vCall` routes to the Supabase transport when configured, `/api` otherwise — fallback untouched). |
| `modules/tehri.html`, `modules/proof-vault-local.html` | In-app modules, from v2 unchanged. |
| `modules/vault/adds.html` | Anchor workbenches, from v2; only change: `/assets/…` paths made relative (`../../assets/…`) for static hosting. |
| `cloud9-isr.html`, `oeip-workbench.html`, `proof-vault.html` | Linked centers/workbenches, from v2 unchanged (Bulla / Logical Position already removed in v2; whole-package grep confirms zero matches). |
| `adds.html` | Redirect alias into the Vault center, from v2; path made relative. |
| `assets/`, `manifest.webmanifest`, `robots.txt`, `llms.txt` | Brand assets and app metadata, from v2 unchanged. (`llms.txt` still names the current live site URL; update it when the Pages/custom domain is chosen.) |
| `lib/vault.js` | **Reference copy** of the v2 server Vault model — the field-model source for the SQL migration and a future Supabase Edge Function. Not loaded by the static front; it depends on the rest of the v2 server lib, which stays in `~/workspace/anchor-merge-v2/`. |
| `supabase/migrations/0001_vault_core.sql` | Core tables — `vault_profiles`, `vault_records`, `vault_events`, `leads` — carrying the v2 field model (canonical-JSON SHA-256 digest, prevDigest chain, PROSPECT / NOT_ANCHORED / FAIL, `minted_on_chain` CHECK-locked false) + RLS per account. **Ran and verified 2026-12-30** on the owner's project. |
| `supabase/AUTH-WIRING.md` | How the front gate maps onto Supabase Auth, and the wiring order. |
| `supabase/client/supabase-client.js` | Auth client — the freight-greatz project URL + publishable key baked in as defaults (public by design, RLS-gated; the secret key is never in the app); per-device runtime override from localStorage `fg_supabase_cfg` (entered in Profile → device setup) wins when present. |
| `supabase/client/vault-supabase.js` | Vault transport, Supabase edition — full implementation of the v2 action surface and digest rules against the migration tables (ensure/get/list/link/seal/verify/recompute). |
| `supabase/tests/` | Mock supabase-js client + the v2 handler suite ported to the transport (14 cases) + runner (`node supabase/tests/run-tests.js`). |
| `supabase/backfill-supabase.js` | Backfill: ensures one Vault profile per lead from a leads JSON file, reusing the transport code; env-only credentials; `--dry-run` prints counts only. **Not run against the real project.** |

Known carry-over gap (from the source build, not introduced here):
`greatz.html` references `assets/catalog-tshirt-front-black-*.jpg` and
`assets/polo.png` (merch images) that do not exist in the source assets —
those two images are missing upstream too.

## Steps to light it up — status

1. **Create the project** — ✅ DONE 2026-12-30 (his account, his sign-in;
   project `freight-greatz`, ref `mreyqjiurvunmzynyjtf`).
2. **Run the migration** — ✅ DONE 2026-12-30. The four tables and the four
   `*_owner_all` RLS policies were confirmed in the dashboard.
3. **Project config** — ✅ DONE 2026-12-30: the project URL + publishable
   key are baked into `supabase/client/supabase-client.js` as the default
   config, so no device needs a key entered. Profile → "Supabase project —
   device setup" can still store a per-device override
   (`{url, anonKey}` in localStorage `fg_supabase_cfg`) for pointing one
   device at a different project.
4. **Publish the front** — ⏳ REMAINING: push this folder to his GitHub
   repo and enable GitHub Pages on it. Until then the app is not live from
   this package; opened locally it runs on-device and the Vault banner
   honestly says NOT CONNECTED.
5. **Wire auth** — code done: the front loads supabase-js +
   `supabase/client/supabase-client.js`, and the gate's session calls
   (create / sign-in / session restore / sign-out) use `FG_SUPABASE` when
   the device is configured; unconfigured devices keep the exact v2
   behavior. ⏳ REMAINING: verify the full round trip **on his screen**
   with his account: create account → sign out → sign in → reload keeps
   the session.
6. **Wire the Vault** — code done: `vault-supabase.js` implements the full
   v2 action surface against the tables; the v2 handler test cases were
   ported and pass **14/14** against a mock client
   (`node supabase/tests/run-tests.js`); `modules/vault-client.js` routes
   through it when configured and keeps the `/api` + on-device fallback
   untouched otherwise.
7. **Backfill** — code done: `supabase/backfill-supabase.js` (env-only
   credentials, `--dry-run` supported). ⏳ REMAINING: the owner runs it
   under his account against the real project and confirms counts.
8. **Later, separately approved:** file storage buckets (PODs/documents),
   Google/GitHub OAuth activation (owner's console apps), custom domain on
   Pages (freightgreatz.com is registered to him at Cloudflare).

Until steps 4, 5 and 7 are done by/under the owner, sign-in and server
sealing on this package remain **NOT CONNECTED in practice** — by label,
not by accident.

## Business rules carried intact

Contract / per-job only — never hourly. The $500–750/day figure is a target,
never a guarantee and never a per-job charge; per-load pricing is
unestablished (no pricing columns exist in the schema, on purpose). No
delivery insurance today — the client covers their possessions; the
clean-fit gate stands. Leads follow the §9 standard: cited hot indication,
six-field gate, missing piece = INCOMPLETE, never HOT. Nobody is contacted
and nothing is sent without the owner's approval.
