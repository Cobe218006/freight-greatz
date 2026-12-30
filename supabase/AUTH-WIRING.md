# Auth wiring — front gate design → Supabase Auth

**Status: project live, code wired, round trip not yet verified.** The
Supabase project `freight-greatz` exists and migration 0001 ran (verified
2026-12-30). The client code in `client/` is implemented and the front
loads it; it returns `not_connected` on any device until that device's own
project values are entered (Profile → "Connect this device to Supabase",
localStorage `fg_supabase_cfg`). The full auth round trip still has to be
verified on the owner's screen with his account before sign-in on this
package is called connected.

## What does not change

The **front-gate sign-in design stays exactly as built and verified on
2026-12-27/28**: a gate in front of the app — account email + PIN, then a
two-step (passkey / WebAuthn or TOTP), refresh persistence, sign-in required
before the app opens. What changes is only **where sessions and account state
live**: the old session issuance wrote to the Vercel Blob store, which is
suspended ("Vercel Blob: This store has been suspended", access resumes
2027-01-26). Sessions move to Supabase Auth; the gate's shape does not move.

Standing rules that still govern (Master Build Standard §3, §6, §8):

- Auth never sits behind an access-code gate. The Leads Bank code remains a
  separate, deliberate gate for the bank only.
- Passwords, codes, and keys go through secure entry only — never chat,
  never this repo. Project URL + anon key are entered **per device** at
  setup time; real values are never committed (see `.gitignore`).
- Sign-in is the owner's step, in his live session. A rejected sign-in is
  never retried blindly.

## The mapping

| Gate piece (current design) | Supabase home | Notes |
|---|---|---|
| Account (email + credential) | Supabase Auth user | Created in the owner's Supabase project, under his sign-in. |
| Sessions / refresh persistence | Supabase Auth sessions | Replaces Blob-backed session issuance — the piece the suspension broke. |
| TOTP two-step | Supabase Auth MFA (`auth.mfa.enroll/challenge/verify`) | Stubbed in `client/supabase-client.js` (`fgTotpEnroll`, `fgTotpChallengeAndVerify`). |
| Passkey (WebAuthn) two-step | Gate design — wired in the auth build step | `fgPasskeyStatus()` returns `not_implemented` honestly until then. Not faked. |
| Account data (profiles, leads, records) | Postgres tables, RLS `owner_id = auth.uid()` | Migration `0001_vault_core.sql`. Each account's record layer is private to that account. |
| Files (PODs, documents) | Supabase Storage (later migration) | Not in 0001 on purpose; buckets get their own rules once the project exists. |
| Google / GitHub OAuth buttons | Supabase Auth providers | In v2 these were wired but NOT ACTIVATED (needed console apps). Same here: they light up only when the owner creates the OAuth apps and pastes the IDs through secure entry. Until then the UI must keep saying "not activated yet". |

## Client code

- `client/supabase-client.js` — committed config placeholders
  (`YOUR-PROJECT-REF`, `YOUR-ANON-KEY`) + a per-device runtime override in
  localStorage `fg_supabase_cfg` + auth helpers. Loads after the supabase-js
  UMD build. `FG_SUPABASE.configured()` is false on a device until that
  device has a config, and every helper answers `not_connected` before
  touching the network.
- `client/vault-supabase.js` — the Vault transport's Supabase edition: same
  action surface as `lib/vault.js` (health, ensure, get, list, link, seal,
  verify, recompute), same canonical-JSON/SHA-256 digest rules, same states
  (PROSPECT / NOT_ANCHORED / FAIL, mintedOnChain always false). Fully
  implemented against the migration tables and verified against the ported
  v2 handler test suite (14/14, `supabase/tests/`) before the front was
  pointed at it.

## Wiring order — status

1. Owner creates the Supabase project (his sign-in) — ✅ done 2026-12-30.
2. Run `migrations/0001_vault_core.sql`; confirm the four tables + RLS
   policies — ✅ done and verified 2026-12-30.
3. Enter project URL + anon key per device — via Profile → "Connect this
   device to Supabase" (localStorage `fg_supabase_cfg`); the committed file
   keeps placeholders. ⏳ Owner does this on each device.
4. Point the front's gate at `FG_SUPABASE` — ✅ code done (branches active
   only when the device is configured). ⏳ Verify the full round trip on
   the owner's screen with his account: create account → sign out →
   sign in → session survives reload. (TOTP step on the Supabase path is
   stubbed in the client helpers but not yet driven by the gate UI;
   passkey stays not_implemented — both labeled, not faked.)
5. Point the Vault transport at `FGV_SUPABASE` — ✅ code done; the v2
   handler test cases were ported and pass 14/14 against a mock client
   (`supabase/tests/`).
6. Backfill existing leads' profiles — `supabase/backfill-supabase.js`
   written (Supabase edition of the v2 operator tool). ⏳ Owner runs it
   under his account; not run against the real project yet.

Until step 4 verifies on his screen, the honest status of sign-in on this
package is: **gate design intact, code wired, sessions NOT CONNECTED in
practice, app runs in its on-device mode.**
