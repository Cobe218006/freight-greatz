# BUILD STATUS — Freight Greatz GitHub-route foundation package

**Built:** 2026-12-29 (locally only, at the owner's direction given ~23:49 PT)
**Location:** `~/workspace/freight-greatz-github/`
**Governing doc:** `~/workspace/master-build-standard/MASTER-BUILD-STANDARD.md`

## What was produced

1. **App front for static hosting** — the verified merge-v2 build
   (`~/workspace/anchor-merge-v2/site/`, see its REPORT.md) copied as the
   package front: `greatz.html` shell with the v2 Vault surfaces,
   `modules/vault-client.js`, the linked centers (`cloud9-isr.html`,
   `oeip-workbench.html`, `proof-vault.html`), modules, assets, manifest.
   Adaptations for GitHub Pages were path-only:
   - new root `index.html` (relative redirect to `greatz.html`);
   - `adds.html`: `/greatz.html#vault` → relative;
   - `modules/vault/adds.html`: `/assets/…` → `../../assets/…`.
   Everything else is byte-identical to v2 (md5-verified, below). No
   serverless assumptions were added; the front's `/api/*` calls fail on
   static hosting exactly as the v2 on-device fallback was designed for,
   and the Vault center's NOT CONNECTED banner says so.
2. **Supabase plan + stubs (honestly labeled, nothing run):**
   - `supabase/migrations/0001_vault_core.sql` — `vault_profiles`,
     `vault_records`, `vault_events`, `leads` translated from the v2 field
     model in `lib/vault.js` (canonical-JSON SHA-256 digest, prevDigest
     chain, PROSPECT / NOT_ANCHORED / FAIL, record types, externalIds link
     shape, §9 lead gate fields). `minted_on_chain` is CHECK-locked to
     false; `ANCHORED` is deliberately not an allowed state. RLS:
     `owner_id = auth.uid()` on all four tables. No seed data.
   - `supabase/AUTH-WIRING.md` — front-gate → Supabase Auth mapping and the
     ordered wiring steps; passkey step marked not-implemented, OAuth
     marked not-activated, matching reality.
   - `supabase/client/supabase-client.js` — auth helpers over supabase-js
     with `YOUR-PROJECT-REF` / `YOUR-ANON-KEY` placeholders; every helper
     returns `not_connected` until configured. Not loaded by the front.
   - `supabase/client/vault-supabase.js` — Vault transport with the v2
     action surface; digest rules copied from `lib/vault.js`; `health()`
     mirrors the v2 contract; record actions are explicit stubs.
   - `lib/vault.js` — reference copy of the v2 server model (source for
     the SQL and a future Edge Function). It requires the rest of the v2
     server lib (`./sync.js` etc.), which was not copied; it is a model
     reference in this package, not a runnable server.
3. **README.md** — honest status, package inventory, the exact ordered
   steps to light it up, and what stays NOT CONNECTED until then.
4. **`.gitignore`** — env/key files excluded per the owner's key discipline.

## What was verified (actually run, 2026-12-29)

- `node --check` — **clean** on `modules/vault-client.js`, `lib/vault.js`,
  `supabase/client/supabase-client.js`, `supabase/client/vault-supabase.js`.
- **Byte-identity (md5)** of the front's core files against the verified v2
  build: `greatz.html` `8b71d2bb…`, `modules/vault-client.js` `f295cc8b…`,
  `lib/vault.js` `0b9d92a5…` — all match the anchor-merge-v2 originals.
- **Digest test vector** against the copied model: the canon/digestOf rules
  extracted from the package's `lib/vault.js` produce
  `digestOf({b:1,a:{d:[1,2],c:'x'}})` =
  `830c7b7f8c79059841a32e4738f35625c6e5bb256f2821b221cadaef7411d44d`,
  matching an independent `sha256sum` of the canonical string
  `{"a":{"c":"x","d":[1,2]},"b":1}` — the same vector the v2 suite verified.
- **Inline scripts of `greatz.html`:** 4 plain-JS blocks extracted and
  `node --check`-clean; the remaining blocks are data, not JS
  (2× `application/ld+json`, 1× `application/json` page-data island) —
  pre-existing in kind from the source build.
- **Bulla / Logical Position sweep:** `grep -riE 'bulla|logical position|LPAT'`
  over the whole package → **zero matches**.
- **Absolute-path sweep:** no `href="/…"` / `src="/…"` remains in the
  package HTML. The one absolute reference left is inside `greatz.html`'s
  JS: the OAuth link it builds (`/api/auth?go=…`) — a server endpoint that
  does not exist on static hosting; OAuth stays "not activated yet" and
  NOT CONNECTED, as documented.

## What was NOT verified / not done

- **No visual/browser pass.** The front is byte-identical to the v2 build
  that was page-verified at deploy time, but this package itself has not
  been opened on the owner's screen. Per the standard, "done" means it
  works on his screen, used unaided — that check is still owed.
- **The SQL migration has never been executed** (no project exists). Its
  syntax was written to standard Postgres/Supabase conventions but is
  unverified against a live database.
- **The Supabase client stubs have never made a network call** — by design.
- Known upstream gap carried over, not introduced: `greatz.html` references
  two merch images (`assets/catalog-tshirt-front-black-*.jpg`,
  `assets/polo.png`) that don't exist in the source assets either.
- Nothing was pushed to GitHub, deployed, or published. No accounts were
  created or touched. No data, leads, or keys were invented — the package
  contains zero seed rows and zero real credentials.

## Blocked on the owner

- **Supabase sign-in / project creation** — his account, his live session.
  Until the project exists, steps 2–8 of the README cannot start, and the
  package's honest status stays: **front ready, foundation NOT CONNECTED.**
- After that, the remaining wiring (auth round trip, Vault transport,
  backfill) verifies step by step on his screen, Freight Greatz first —
  then Momma Mindframe, then Major Mula Mogul, per the finish-first order.

---

## Update — 2026-12-30: steps 1–2 done live; code for steps 3–7 done locally

**Steps 1–2 DONE (owner, on his screen):** Supabase project `freight-greatz`
created (ref `mreyqjiurvunmzynyjtf`); migration `0001_vault_core.sql` ran
and was verified in the dashboard — 4 tables (`vault_profiles` 19 cols,
`vault_records` 11 cols, `vault_events`, `leads` 25 cols) and all 4 RLS
policies (`leads_owner_all`, `vault_events_owner_all`,
`vault_profiles_owner_all`, `vault_records_owner_all`, each ALL/public,
RLS enabled on every table).

**Code completed locally this pass (nothing pushed, no real keys anywhere):**

1. **`supabase/client/vault-supabase.js` — transport implemented.** The
   labeled stubs (ensure/get/list/link/seal/verify/recompute) are now real
   implementations against the migration-0001 tables, preserving v2
   semantics exactly: canonical-JSON SHA-256 digests, `profileDigestInput`
   shape, prevDigest chain via refreshDigest, PROSPECT / NOT_ANCHORED /
   FAIL from the same `deriveState`, `mintedOnChain` always false, ensure
   idempotent by greatzLeadId / loadIds / invoiceIds / podIds, seal →
   record NOT_ANCHORED + verification SUBMITTED transitions + pod/invoice
   id links, verify FAILED stays visible as FAIL, recompute flips tampered
   records and their profile to FAIL. Unconfigured devices still get the
   honest `not_connected` result and zero writes.
2. **Tests — `supabase/tests/` (new).** `mock-supabase.js` (in-memory
   supabase-js builder + auth), `vault-transport.test.js` (the v2 handler
   suite ported 1:1 — the one substitution: v2's wrong-PIN 401 case tested
   the /api handler's own auth layer, which this transport does not have;
   it is replaced by the transport equivalent, not-configured →
   not_connected with nothing written, and the file says so),
   `run-tests.js` runner. **Result: 14 passed, 0 failed, 14 total** —
   including the digest vector `830c7b7f…1d44d` (confirmed against
   `lib/vault.js`), ensure idempotency, seal → NOT_ANCHORED with
   prevDigest chain, tampered payload → FAIL on recompute.
3. **`supabase/client/supabase-client.js` — per-device config.** Added a
   runtime override read from localStorage `fg_supabase_cfg`
   (JSON `{url, anonKey}`) that takes precedence over the committed
   placeholders (placeholders unchanged, no real values), plus
   `getConfig` / `saveDeviceConfig` / `clearDeviceConfig` helpers.
4. **Front wiring — `greatz.html` + `modules/vault-client.js`** (change log
   for the two formerly byte-identical files is below).
5. **Backfill — `supabase/backfill-supabase.js` (new).** Reads a leads JSON
   file (array in the v2 Leads Bank shape, or `{leads:[…]}`), signs in with
   `FG_OWNER_EMAIL` / `FG_OWNER_PASSWORD` from the environment only (never
   hardcoded, never logged; also needs `FG_SUPABASE_URL` /
   `FG_SUPABASE_ANON_KEY`), and ensures one profile per lead by loading the
   app's own `vault-supabase.js` over a PostgREST adapter, so the digest /
   state rules are literally the same code. `--dry-run` prints counts only
   (no sign-in, no network). **Not run against the real project.**
   Exercised locally only: dry-run on a 2-row sample (1 usable, 1 skipped)
   and a full sign-in→ensure→list pass against a local fake Supabase HTTP
   layer (created: 1, counts PROSPECT: 1). Cross-run idempotency is proven
   at the transport level by the test suite.

### Change log — files that were byte-identical to v2

**`greatz.html`** (22 diff lines vs `~/workspace/anchor-merge-v2/site/greatz.html`):
- Added three script loads immediately before `modules/vault-client.js`:
  supabase-js UMD (jsDelivr, `@supabase/supabase-js@2`), then
  `supabase/client/supabase-client.js`, then
  `supabase/client/vault-supabase.js`. *Why: steps 5–6 wiring; the clients
  must exist before the Vault client boots.*
- Gate session calls branch to `FG_SUPABASE` **only when
  `FG_SUPABASE.configured()` is true on that device**: `syncCreate` →
  `signUp`, `syncIn` → `signIn`, `sessionRestore` → `getSession`,
  `syncOut` → `signOut`, plus a boot-time `fgSbRestore()` attempt when no
  other session path applies. When not configured, every one of these
  functions runs its original v2 body unchanged — the gate design and the
  on-device experience are byte-for-byte the same. *Why: step 5. Honest
  limit: on the Supabase path the gate's PIN field carries the account
  credential (Supabase Auth is email+password); the separate key-vault PIN
  behavior is untouched, and TOTP/passkey two-step on the Supabase path is
  not yet wired (`fgPasskeyStatus` still answers not_implemented).*
- Profile gained a small "Connect this device to Supabase" card
  (`fgSbCfgHtml`, rendered after the existing Sign in & sync card):
  project URL + anon key fields, Save (writes localStorage
  `fg_supabase_cfg`, reloads) and Remove buttons, wired through the app's
  existing action dispatcher (`fgSbSave` / `fgSbClear`). *Why: step 3 —
  per-device connection without committing keys.*

**`modules/vault-client.js`** (54 diff lines vs v2):
- Added `sbConfigured()`, `vCall(action, args)` and `canServer()`. When the
  device is configured, `vCall` routes to `FGV_SUPABASE` and normalizes its
  result to the `{r, j}` shape the existing call sites already consume;
  when not configured it delegates to the existing `vApi` unchanged.
- All existing server call sites now go through `vCall` (ensure/seal write
  hooks, queue replay, list on refresh, recompute) with their guards
  widened from `signedIn()` to `signedIn() || sbConfigured()`. The health
  check uses `FGV_SUPABASE.health()` when configured and the original
  `/api/vault?action=health` fetch otherwise.
- *Why: step 6. When not configured, the /api attempt and the on-device
  fallback (local profiles, queue, NOT CONNECTED banner) are untouched.*

**`supabase/client/vault-supabase.js` and `supabase/client/supabase-client.js`**
were package-new stubs (not v2 files); both were rewritten as described
above. `supabase/AUTH-WIRING.md` status header updated to match.
`lib/vault.js` is unchanged (still the reference model).

### Verified this pass (actually run)

- `node --check` — **clean** on `supabase/client/vault-supabase.js`,
  `supabase/client/supabase-client.js`, `modules/vault-client.js`,
  `supabase/backfill-supabase.js`, and all three `supabase/tests/*.js`.
- `node supabase/tests/run-tests.js` — **14 passed, 0 failed.**
- `greatz.html` inline scripts: all 4 plain-JS blocks extracted and
  `node --check`-clean (the other 3 inline blocks are the pre-existing
  JSON-LD / JSON data islands, unchanged in kind).
- Backfill `--dry-run` and fake-server pass as described above.
- **Bulla / Logical Position sweep:** `grep -riE 'bulla|logical position|LPAT'`
  over all package code/HTML → **zero matches** (the words occur only in
  these docs, recording their removal).

### Still remaining (owner steps — not done, not claimed)

- **(a)** Push this folder to his GitHub repo and enable GitHub Pages.
- **(b)** The on-his-screen auth round trip with **his** account: enter the
  per-device config in Profile, create account → sign out → sign in →
  reload keeps the session, then confirm Vault records land in Supabase.
- **(c)** Run `supabase/backfill-supabase.js` under his account against the
  real project and confirm counts.
- No visual/browser pass on the edited front was run in this pass; the
  unconfigured path is code-identical in behavior to v2, but "done" still
  means it works on his screen (see (b)).
