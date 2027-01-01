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

## 2026-12-30 — Gate connect-card fix (commit 7d9f9e41, LIVE on Pages)

Owner hit "The server did not create the account" on the Pages copy: on an
unconfigured device, Create account fell through to the old /api endpoint,
which does not exist on GitHub Pages (static host) — and the only Supabase
connect card lived in Profile, behind the gate he could not pass. Fix in
greatz.html only: the gate now renders a "First, connect this device" card
(container #gateSb, fgGateSbHtml/fgSbSaveGate, own input ids gSbUrl/gSbKey —
no collision with the Profile card's fgsbUrl/fgsbKey) whenever the device has
no Supabase config; the project URL is prefilled, the owner pastes only the
anon key, save → localStorage fg_supabase_cfg → reload → gate runs on
Supabase. Profile card unchanged. Verified: inline JS blocks node --check
clean, transport tests still 14/14, pushed as commit 7d9f9e41, and the live
Pages greatz.html confirmed to contain the new card. Still owner-side: paste
the anon key on each device once, then the account round trip.

## 2026-12-30 — Public company wording repositioned (commit d2346d09, LIVE on Pages)

At the owner's direction, the PUBLIC company-information wording in
greatz.html now presents Freight Greatz as a freight TECHNOLOGY company
first — cryptographic profiles, verified credentials, sealed proof records,
trust earned by receipts — not as a delivery/dispatch company, and never
advertising the owner personally running loads. Surfaces changed (copy only;
no functionality, internal operations screens, sample data, or JS logic
touched):

- Head metadata: meta description + og/twitter titles and descriptions.
- JSON-LD LocalBusiness: new description (technology-first, "emergency
  delivery carriers on deck", sealed-not-anchored honesty line) and a
  reordered knowsAbout led by cryptographic profiles / verified credentials /
  sealed proof records / Proof Vault. Name, URL, phone, founder and address
  facts unchanged.
- JSON-LD Services, reordered: (1) Cryptographic Profiles and Proof Vault,
  (2) Freight Dispatch Services (dispatch FOR clients, carriers on deck),
  (3) Driver and Carrier Network — on-demand, on-the-spot LIGHT freight with
  the fit spec (small loads sized to fit comfortably inside the vehicle; no
  forcing or cramming; nothing that damages the vehicle or puts wear and
  tear on it). The two old delivery-company service entries (hot-shot
  delivery, light freight & courier delivery — both framed around the
  owner's own vehicle) were replaced by these. Pressure washing, barbecue,
  airport drop-offs and group runs entries unchanged.
- FAQPage JSON-LD answers reframed to match (incl. "What does Freight
  Greatz do?" and "Who does same-day emergency delivery in Las Vegas?" —
  the network carries the emergency promise, not the owner), and the
  "How much weight can Freight Greatz carry?" answer now carries the fit
  spec alongside the existing 15,000 lb cap. Question texts unchanged.
- The visible no-JavaScript fallback block (H1 + intro + FAQ) rewritten to
  mirror the new positioning.
- The Discord share message string reworded to the same positioning
  (phone and slogan kept).

Verified before push: both JSON-LD blocks and the embedded pages JSON
parse clean; all 4 inline JS blocks pass node --check; grep confirms no
"delivery service"/"courier service" primary-identity copy remains in the
edited surfaces and the Sequoia-as-the-offer framing is gone from the
structured data. Pushed as commit d2346d09af17c335bbfd9d290fcd61f83a660feb;
live Pages greatz.html re-fetched at HTTP 200 with the new meta description
and positioning confirmed in the served bytes.

Known remainder (owner decision, not changed): the in-app JS FAQ data array
(var FAQ, ~line 4404) still carries the old delivery-company answers — it
feeds the app's internal FAQ/assistant surface, outside the public-copy
surfaces in this change's scope.

## 2026-12-30 — Dead Vault tab fixed + in-app FAQ aligned (commit d68918f4)

- **Vault tab fix:** the bottom nav has always included a Vault entry
  (`['vault','Vault','shield']`), but no `VIEWS.vault` existed, so the nav
  guard (`if(!VIEWS[d.id])return;`) silently swallowed the tap. Added a new
  `vVault()` view that composes the Proof Vault center's own page from the
  existing panels — pvFrameHtml, pvLeadBridgeHtml, pvPanel,
  podVaultHtml+formsVaultHtml, oeipPanel+tehriPanel (claims), qsmPanel,
  pvComplianceHtml, the Keystone 81 · AI Treasury · Revenue Validation
  group, the Disputes & Payment Security Desk (deskHtml), and vaultPanel
  under "Proof of Records · Vault — sealed records" — with Cloud9/Home nav
  buttons on top. Registered as `VIEWS.vault=['Proof Vault',vVault];`
  alongside the other late VIEWS assignments. Additive only: nothing inside
  vSith (Cloud9) was removed or altered.
- **In-app FAQ aligned:** the `var FAQ` data array (which feeds the app's
  internal FAQ/assistant surface, flagged as a remainder in the d2346d09
  entry above) now carries the new positioning, matching the live meta
  description and JSON-LD FAQ in substance: technology platform first,
  cryptographic profiles, dispatch for clients, emergency delivery carriers
  on deck, on-demand light freight for drivers/carriers, and the fit spec
  (small loads that fit comfortably inside, no cramming, no wear-and-tear
  loads). Same questions, same structure. Honesty line kept: a seal proves
  a record unchanged, not that a claim is true; records NOT ANCHORED.
  No rates, no guarantees.

Verified before push: all 4 inline JS blocks pass node --check; both
JSON-LD blocks parse; grep confirms `VIEWS.vault` and `function vVault`
present. Pushed as commit d68918f41b1938f6fead540650c3e648568bd94c;
live Pages greatz.html re-fetched at HTTP 200 (1,264,899 bytes) with
`VIEWS.vault`, `vVault` and the new FAQ wording confirmed in served bytes.

## 2026-12-30 — Dead-tap sweep (commit 2e0885b2)

Full audit of every tappable surface in greatz.html, in four classes plus
two extra classes found along the way:

- **Nav targets:** 47 literal nav ids + every dynamic menu source (bottom
  rail, Home quick cards, More-menu sections, Tools rows, fgRail/site
  index, SLN panel, doclib) checked against the final 68-key VIEWS map —
  **0 missing** (the Vault registration in d68918f4 closed the last one).
- **Actions:** 264 distinct `data-act` values, **0 without a handler** in
  the A registry (273 handlers). The 5 registry-module acts built
  dynamically (`dispute`, `attestation`, `correction`, `response`,
  `redaction`) are handled by the Trust Registry's own delegated click
  listener (`openForm`), not by A — verified, not dead.
- **Inline onclick:** 45 real handler functions referenced, **all
  defined** (one regex false positive, `if`). Journal category buttons,
  registry tabs/buttons and the calculator are wired by the FG_INITS
  initializers on view render — verified.
- **Studio opens:** all 5 `data-act="studio"` files exist in the repo.
- **FIXED — fgPages hash links (27 dead taps):** the embedded public-site
  pages linked with old hash-router URLs (`href="#page-..."`) that
  nothing in this shell answers. All 26 anchors plus the Capital page's
  `location.hash` button now call the real in-app `nav()` to the matching
  view (Load Board→loads, Live Tracking→telematics, Invoices→invoices,
  Capital→capital, Platform→platform, Leads Bank→leads, Approval
  Board→approvals, Careers→company, CRM→sith/Cloud9, Dashboard→explore,
  OEIP→vault, Contact→sitecontact, Calculator→calculator, Launch
  App→explore; the calculator page's Deep-Dive Audit link→sith).
  The explainer modal's action button (fgXAction) had the same disease:
  its 14 hash-target entries (`h:'#page-...'`) now route through nav()
  with the same mapping.
- **FIXED — Capital & factoring desk never initialized:** the DeFi
  Factoring Desk invoice picker (`fgFactSel`) was only populated by a
  DOMContentLoaded listener that ran before the Capital view existed, so
  the select stayed empty and "Build funding package" could only alert
  "Pick an invoice first." `FG_INITS.capital` now runs `fgFactorRender()`
  every time the Capital view opens. The desk's own copy already states
  the honest status (no DeFi network connected; Freight Greatz is not a
  lender or factor; the desk prepares packages) — no relabeling needed.
  Capital's scroll-jump buttons (fgCapGo), the factoring calculator, the
  DeFi cover prep (saved as "PREPARED — cover not purchased") and the
  video grid (YouTube links) were verified working as designed.
- **Videos verified reachable:** Greatz AI "Watch — the education shelf"
  (5 real YouTube videos) is two taps from Home (Home → Greatz AI) and
  from More; the Capital page video grid opens via its Videos jump
  button; every video link is a plain target=_blank anchor and fires.

Verified before push: all inline JS blocks pass node --check (JSON data
block excluded), both JSON-LD blocks parse, fgPages JSON parses, and a
reverse-transform integrity check confirmed the fgPages edits changed
nothing but the intended links. Pushed as commit
2e0885b2410db4b424fac4e065cadb8cc4076b69; live Pages greatz.html
re-fetched at HTTP 200 with all fixes confirmed in served bytes.

## 2026-12-30 — Centers combined (owner's order) + Claude brain option — commit 8d0dd80a

Owner's order: everything that pertains to Proof Vault goes in Proof Vault,
everything that pertains to Cloud9 goes in Cloud9, workbenches no longer
open as standalone apps, Cloud9 decluttered ("every option clear"), and
Claude added as an option in the brain picker (not the engine — free lanes
first, owned floor unchanged).

- **Proof Vault is the ONLY home of the workbenches.** vVault now runs in
  tidied order: records & proof (frame, lead bridge, POD/forms vault,
  compliance) → the four workbenches as clear sections (Proof Vault
  original, OEIP + TEHRI claims group, Quantum Workbench) → money
  (Keystone 81, AI Treasury, Revenue Validation) → Disputes Desk → sealed
  records. Call-site audit: all 14 Vault panel functions are now called
  ONLY from vVault.
- **Standalone doors closed:** (1) the entire embedded Proof Vault stack
  was removed from the Cloud9 view (it rendered the workbench panels a
  second time); (2) the lead-card "TEHRI Workbench" action (leadTehri)
  now routes through the Vault view (setView('vault')) before opening
  TEHRI in the app frame, with its toast reworded to match. Inside the
  Vault the workbenches keep opening in the app frame exactly as before.
  The workbench FILES are byte-for-byte untouched (md5s unchanged).
  cloud9-isr.html (AI ISR) stays in Cloud9, its home.
- **Cloud9 decluttered.** c9Head's wall-of-text paragraph and the
  ledger card were replaced with a two-part plain orientation. vSith is
  now eight clearly headed sections in order: Deep Dive → Calls
  (role-play prep + SITH 9) → AI ISR (+ SLN and SLN data) → Trust layer
  → Marketing & video (a clear card to the Marketing page and the Greatz
  AI video shelf — no dedicated marketing panel existed in the growth
  block) → AI visibility → "AEO 9 — the audit standard" (aeoAuditHtml,
  heading now states AEO 9 is the standard the center runs on) → Growth
  systems. One pointer card at the bottom sends records/credentials/
  claims/workbenches to the Vault tab. All au-* anchors other code jumps
  to (au-dd, au-roleplay, au-isr, au-aeo, au-buyer) are preserved. No
  panel internals rewritten; NOT CONNECTED states still say so — no
  engine connection, score or ML claim was fabricated.
- **Claude in the brain picker (Phase C).** `anthropic` added to PNAME
  ("Claude") and DEVP, so the chat provider select gains Claude and the
  key is handled exactly like the other device-key providers: Profile →
  AI setup now renders a key field + Test button for every DEVP provider
  (was FREE_ORDER-only), and the Automations page gained the matching
  keyRow('anthropic') test card. devChat calls the Anthropic Messages
  API directly from the device (x-api-key, anthropic-version 2023-06-01,
  anthropic-dangerous-direct-browser-access: true; system passed as the
  top-level system field; text + base64 image parts converted;
  content[].text parsed). devModels reads /v1/models with the same
  headers. Model stays free-text; when the model list can't be fetched
  the datalist offers claude-sonnet-4-5 / claude-haiku-4-5 /
  claude-opus-4-5, and auto-pick prefers a sonnet model. Lane order is
  UNCHANGED (FREE_ORDER and FGAI.chain are still gemini→groq→openrouter;
  Claude runs only when the user picks it, never as an automatic
  fallback). AI-setup and AI-ISR copy updated to say exactly that,
  including that Anthropic bills the key per use. Replies are credited
  to the answering brain by the existing credit path (PNAME).
- **Verification:** all 4 inline JS blocks pass node --check; both
  JSON-LD blocks and the fgPages JSON parse; dead-tap audit re-run —
  77 VIEWS keys, 32 literal nav ids + all setView/nav() targets 0 dead,
  264 data-act values vs 284 handlers 0 dead, 47 onclick functions 0
  dead, all 5 studio files present; vSith contains no Vault panel calls.
- **Live check note:** the push landed as commit
  8d0dd80accef31805f2000d21551aab3daed3039 and the file served from
  GitHub main is byte-identical to the local file. The repo now carries
  a CNAME (freightgreatz.com), so cobe218006.github.io 301-redirects to
  the custom domain; Pages answers, but freightgreatz.com itself does
  not resolve/fetch from this sandbox, so an end-to-end fetch of the
  rendered page could not be completed from here.

## AEO 9 Academy course removed from Freight Greatz (2026-12-30, commit fe5e4ade)

Owner direction (2026-12-30): the AEO certification COURSE does not live
inside Freight Greatz — only its capabilities and technologies as working
features. The AEO 9 Academy is a separate app and is untouched.

- **Removed (greatz.html only, 10,823 bytes):** the Greatz AI section
  headed "AEO 9 Academy — the full curriculum, in the app" and the whole
  curriculum block behind it — the `ACAD` subject list (19 subjects with
  lesson text, test questions/answers and workstation tasks), the
  five-stage Watch → Read → Test → Workstation → Call Lab lesson cards
  with progress tracking (`academyHtml`, `acadProg`, `ACAD_STAGES`), the
  four course actions (`acadDone`, `acadReveal`, `acadWatch`, `acadLab`),
  the now-unused `.acad-*` CSS, and the `MB.acadShow` state slot. The
  Greatz AI view now flows Learn → Workflows with no hole.
- **Kept, untouched:** every capability — the Cloud9 section "AEO 9 — the
  audit standard" (`aeoAuditHtml`, `aeoRun`/`aeoView`, the `AEOEDU` /
  `AEOBRIEF` education-and-impact content the audit report itself
  renders), AI Visibility, Deep Dive, lead generation, and all
  NOT CONNECTED honesty states. Pointer references to the separate
  Academy stay: the Learn view card ("AEO 9 Academy offers additional
  training. It is a separate product.") and the public-pages pointer
  ("that training lives at AEO 9 Academy"). `S.academy` state default
  left in place (harmless; saved device state may carry it). One code
  comment updated so it no longer claims the course lives in Greatz AI.
- **Verification:** all 4 inline JS blocks pass node --check; both
  JSON-LD blocks and the fgPages JSON parse. Dead-tap audit run as a
  differential against the pre-edit file: the four removed acad* actions
  left the used set (264→260) and the handler set (269→265) together,
  and the edit introduced zero new unresolved nav targets, data-act
  values, or onclick functions. Workbench files (proof-vault.html,
  oeip-workbench.html, cloud9-isr.html, modules/tehri.html,
  modules/proof-vault-local.html) byte-identical (md5-verified).

## 2026-12-30 — Cloud9 condense, one Call System, Vault frame + design cleanup (owner's order)

One push, `greatz.html` only. The workbench files are byte-identical
(md5-verified, listed at the end).

- **Cloud9 is an index now, not a stacked page.** `vSith` renders a short
  header, the KPI frame card, and eight tappable rows — Deep Dive ·
  Call System · AI ISR · Trust layer · Marketing & video · AI visibility ·
  AEO 9 — the audit standard · Growth systems — with the Proof Vault
  pointer card last. A row (`data-act="c9open"`) swaps the view in place
  to just that tool, topped by a "← Cloud9" back control
  (`data-act="c9back"`). State is the in-memory `C9SUB`; nothing was
  removed — every panel renders inside its sub-view exactly as before.
  All `au-*` anchors survive inside their sub-views, and `auGo` now
  routes Cloud9 anchors (`C9_ANCHORS` map): it sets the right sub-view,
  switches to Cloud9 if needed, renders, then scrolls — so lead-card
  actions (Deep Dive, role play, debriefs) and every existing jump land
  on Cloud9 with the right tool open.
- **One Call System.** Role-play prep (`rpPanel`), SITH 9 (`sith9Panel`)
  and role-play performance (`rpPerfHtml`) are merged under a single
  "Call System" door, presented as steps 1 Prep → 2 Practice →
  3 Performance with their logic unchanged. Performance was pulled out
  of Growth systems; no call panel exists anywhere else in Cloud9
  (verified: exactly one call site each). Three positional phrases were
  adjusted to match the new layout ("right below" → step references);
  no claim in any line changed.
- **Proof Vault workbenches live in the app's frame.** The studio frame
  no longer takes over the screen: `#studio` is docked as a pane beside
  the panel (desktop) / a framed sheet above the bottom nav (mobile),
  styled with the app's own panel, border and shadow, so the rail, the
  Vault panel and the bottom nav stay on screen — one app, one engine.
  The header's "Open in its own tab" escape link is gone; in its place,
  when a Vault workbench is open, the header carries a switcher row
  (Proof Vault · OEIP · TEHRI · Quantum Workbench, `data-wb="vault"`)
  so the four move between each other without leaving the frame.
  `leadTehri` joins the same group. The Vault view gained a matching
  "One engine, four workbenches" strip above the combined workbenches.
  Workbench file internals untouched.
- **Design cleanup.** One visual language for the two centers: new
  `.c9row` / `.c9back` / `.c9step` components in app tokens, and the
  `.b44` surfaces (used only by Cloud9 + Vault panels) quieted to the
  app language — the animated gradient hero and its canvas are off,
  hero and cards sit on the app's panel colors with app fonts, buttons
  back to the app's 8px radius, progress bars solid instead of gradient.
  Bottoms end on content, not stacked decoration. Honesty copy
  (NOT CONNECTED / NOT ANCHORED / NOT MINTED / FAIL) untouched.
- **Verification:** all 4 inline JS blocks pass node --check; both
  JSON-LD blocks and the fgPages JSON parse. Dead-tap audit run as a
  differential against the pre-edit file: no data-act values lost, two
  added (`c9open`, `c9back` — both handled), zero new dead acts or
  onclick targets. The Cloud9 index → sub-view → back flow and every
  `auGo` route were exercised in a node harness with stubbed panels
  (32 checks, all pass). Workbench md5s: proof-vault.html
  a229c47e7781de6f109d7be75ae93d25 · oeip-workbench.html
  35c58153475fa509fc4a808393dd27af · modules/tehri.html
  c2c3088a1b2fa9d56f10ccb670f60e02 · modules/proof-vault-local.html
  f1eec84611264aabba16ca6d5e8329 · cloud9-isr.html
  a6d8f0b5727ae0952e78e09b962836c3 — all unchanged.

## LinkedIn-style profile + tracking + public directory (2026-12-30)

Owner's order: the user Profile becomes a LinkedIn-style page backed by
our own database — users build a profile for their company, their face,
or both, with all their credentials on it, and that is how they get
found. Plus a tracking section on the owner's own profile: visibility
status, profile strength, leads matched to you.

- **Profile face (new top of the Profile view).** Header card with the
  uploaded face photo and/or company logo (both actually display —
  `S.profilePic` / new `S.logoPic`, same readImg upload path), profile
  type Person / Company / Both, person + company names, headline, city /
  service area, business phone / website, About card, verification line
  (identity / insurance / authority) and the vault profile's real proof
  state (state pill, credential + sealed-record counts, SHA-256 short
  form, NOT ANCHORED · NOT MINTED ON-CHAIN). The vault storage line says
  plainly whether the profile is sealed to Supabase or ON-DEVICE only.
- **Identity + credentials live on a vault profile.** New FGV surface in
  `modules/vault-client.js` (additions only, no existing line changed):
  `FGV.ensureOwnProfile` / `FGV.sealOwnCredential` / `FGV.ownProfile` /
  `FGV.stateOf`, keyed by the reserved `greatzLeadId '__self__'` so
  ensure/seal stay idempotent on both transports with the same
  canonical-JSON SHA-256 hashing and the same honesty states. Page
  fields live in `S.myProf` (saved with the account in the app);
  credentials seal as `credential` vault records through the existing
  transport. On an unconfigured device everything follows the existing
  on-device path and the page says so. Known limit, stated honestly:
  the v2 ensure rule never renames a server profile, so a rename after
  first creation updates the on-device profile, the app state and the
  directory card immediately, while the server vault row keeps its
  creation name until a future transport update action exists.
- **Tracking — "Working for you" (owner's mid-build addition).**
  (1) Visibility status: per-platform NAMED / NOT NAMED / NOT CHECKED
  for the owner's own business, derived with the exact code path
  Cloud9's AI Visibility uses (Deep Dive `rec.vis` lanes + `rec.visibility`
  + dated `S.aiviz` manual readings), plus the latest AEO 9 audit line
  from `S.audits` (PASS / PARTIAL / GAP / NOT CONNECTED counts). No key
  on the device → the live check reads NOT CONNECTED; nothing is scored
  or estimated. Buttons route into Cloud9 (au-aiviz / au-aeo).
  (2) Profile strength: a plain "X of Y in place" checklist counted from
  the real profile (photo/logo, names, headline, about, city, area,
  phone, website, credential count, sealed-record count, directory
  listing) — no invented score. (3) Leads matched to you: real Lead
  Engine records only (sample leads excluded, own company excluded),
  matched by same city, service-area containment, or line-of-work
  keyword, each showing its match reason and the lead's Vault badge;
  honest empty state when there are none.
- **Editor.** "Build your profile": type select, names, headline, about,
  city, service area, phone, website, directory-listing switch, face +
  logo uploads, and an add-a-credential form (title / issuer / note)
  that seals through the transport. Saving also publishes the directory
  card when the directory is live.
- **Findability — public directory.** New migration
  `supabase/migrations/0002_public_profile_directory.sql` (**written, NOT
  run — the owner runs it in the Supabase dashboard**): table
  `public.public_profiles` (owner-write RLS; read only when the owner
  listed the card) + view `public.public_profile_directory` exposing
  ONLY public fields (type, names, headline, city, service area, phone,
  website, photo/logo reference, credential count, trust state — never
  owner_id, never vault records or documents). New client
  `supabase/client/profile-directory.js` (publish = owner card upsert of
  public fields only; search = view read through a field whitelist).
  In-app directory section searches by name / company / city, shows the
  user's own card from their vault, and opens a listed profile as a
  read-only LinkedIn-style page. Until 0002 is run (or the device is
  unconfigured) the directory reads **NOT CONNECTED** by default —
  fail-closed, no seed members, nothing invented.
- **Kept intact:** Profile remains the account/settings home — role
  switch, socials, call links, sign-in sync, Supabase device connect,
  Connections, map keys, Location, access code, and Profile → AI setup
  (`#pf-ai`, incl. the Claude key field) all render after the new
  sections, unchanged. Cloud9/Vault structure from bcecef31 untouched;
  the removed AEO course stays removed (0 remnants); honesty states
  untouched everywhere.
- **Verification:** all 4 inline JS blocks `node --check` clean; both
  JSON-LD blocks and the fgPages JSON parse. Dead-tap audit as a
  differential against the pre-edit file: 7 data-act values added
  (logoDel, pfSave, pfAddCred, pfSearch, pfDirOpen, pfDirSelf,
  pfToEditor — all handled), zero new dead acts / onclick targets / nav
  targets (the 3 flagged acts and 1 onclick name are pre-existing
  extraction false positives, identical before/after, handlers verified
  by hand). Profile view exercised in a node harness with stubbed deps:
  26/26 checks (face renders photo + logo + real credential with short
  digest; visibility NAMED from a real reading, NOT CHECKED elsewhere;
  sample lead excluded from matches; directory NOT CONNECTED pre-0002;
  honest empty states). Test suites: vault transport 15/15 (the original
  14 plus a new own-profile round trip: ensure person → seal credential
  → get shows it NOT_ANCHORED with a SHA-256 digest, idempotent
  re-ensure) and profile directory 5/5 (publish writes public fields
  only, updates in place, ANCHORED clamped back to NOT_ANCHORED, search
  whitelist strips owner_id, missing migration → not_connected).
  Workbench md5s unchanged: proof-vault.html
  a229c47e7781de6f109d7be75ae93d25 · oeip-workbench.html
  35c58153475fa509fc4a808393dd27af · modules/tehri.html
  c2c3088a1b2fa9d56f10ccb670f60e02 · modules/proof-vault-local.html
  f1eec84611264aabba16ca6d5e8329 · cloud9-isr.html
  a6d8f0b5727ae0952e78e09b962836c3.
- **Still NOT CONNECTED after this push:** the public directory, until
  the owner runs migration 0002 in the Supabase dashboard (SQL editor)
  on the freight-greatz project — that one step lights up listing +
  cross-user search. Everything else in this build works on-device
  today and on Supabase wherever the device is already connected.

## 2026-12-30 — Workbench redesign + one lead everywhere (owner's order)

The four workbenches were old versions with old code, "thrown in": each had
its own palette, fonts and radii, none of them talked to the app, and a lead
had to be re-entered in each one. All four are now re-skinned in the app's
own design language and fed by one shared lead.

- **Shared design layer — `modules/fg-app.css`.** One sheet, loaded after
  each workbench's own styles, that maps the app's tokens (greatz.html
  :root — bg #0A0C10, panel #12161E / panel2 #171C26, ink #E8ECF4, muted
  #8B95A8, line #2A3344, accent #3DB8F5, good #12B886, warn #F59F00, bad
  #E03131, Segoe UI stack, app mono) onto every variable name the four
  workbenches use, plus per-workbench component overrides (buttons back to
  the 8px app radius, cards 12px, flat accent instead of gold gradients,
  QSM's radial gold backdrop gone, TEHRI forced to the app dark theme).
  Coverage check: every `var(--…)` any workbench references is remapped —
  zero leftovers. Behavior and copy inside the workbenches are untouched
  except Proof Vault's branding (below).
- **Shared current lead — `modules/fg-lead.js`.** One record
  (`localStorage` key `fg.currentLead.v1`, same origin as the app frame):
  key/name/dba/DOT/city/state/phone/email/contact/website/type/power/
  drivers/status/sample flag + the lead's sealed profile hash. The app
  publishes it (`fgLeadPublish`, called from `setWorkLead`, refreshed in
  `openStudio`, cleared by `workClear`); every workbench reads it on open
  and renders the same slim banner (company, city/ST, DOT, phone, SAMPLE
  tag when sample, **Change lead** button → one postMessage to the parent,
  which closes the workbench and opens Leads). Facts are labeled with
  their source exactly as the app's own OEIP claim builder labels them;
  anything not on the record is NOT VERIFIED.
- **Proof Vault (`proof-vault.html`).** Banner + seal form prefilled from
  the lead (Party A = company, Reference = "DOT n", From = city, ST —
  empty fields only, never overwrites typing). Sealing a record for a
  company makes that company the shared current lead. Old-name branding
  updated throughout ("Freight Godz" → Freight Greatz: title, nav, hero,
  company section, footer, export source string) — branding copy only;
  the seal canonical form and hashing are byte-identical.
- **OEIP (`oeip-workbench.html`).** Banner + the Ask box opens with the
  same business-profile claim the app builds from a lead (labeled facts,
  "Anything not listed here is NOT VERIFIED"), empty box only. Verdict
  machinery untouched.
- **TEHRI (`modules/tehri.html`).** Banner + per-lead cases: the case now
  belongs to the current lead (`tehri-workbench-cases-v1`, keyed by lead).
  Opening TEHRI loads that lead's case, or seeds a fresh one from it
  (proposition + labeled context; TEHRI's own defaults stand — status
  INSUFFICIENT_EVIDENCE, prop_class "Unverified assertion"). Switching
  leads stashes and restores each case verbatim; Clear-all on a lead
  starts that lead's case fresh; the fictional sample stays scratch.
- **Quantum Workbench (`modules/proof-vault-local.html`).** Banner + the
  lead arrives in-session only, honoring its stores-nothing design: a
  proof-log line naming the lead, and the lead's sealed profile digest
  prefilled in the Zero-Trust Verifier. Title aligned to the studio name.
  Its honest framing is untouched (no anchor, no identity proof, no
  truth claim — and no "quantum" selling).
- **greatz.html changes are plumbing only:** the fg-lead.js include
  (with `FG_NO_BANNER` — the app keeps its own Working lead banner),
  `fgLeadPublish` + its three call sites, the change-lead message
  listener, and the stale TEHRI toast copy corrected. The docked studio
  frame and workbench switcher from bcecef31 work exactly as before.
- **Verification:** all inline JS blocks `node --check` clean (greatz 5,
  PV 2, OEIP 2, TEHRI 1, QSM 3) + fg-lead.js; JSON-LD ×2 parses.
  Shared-lead round trip in a jsdom harness, 21/21: set the lead once in
  an app-side context → PV banner + 3 prefills, OEIP banner + claim
  prefill, TEHRI banner + seeded case + per-lead save + switch away/back
  restoring the edited case verbatim, QSM banner + log line + verifier
  digest, and the no-lead empty state pointing back to Leads. Dead-tap
  differential on greatz.html: data-act values (with counts), onclick
  function set, and action-handler set all identical before/after — 0 new
  dead. Honesty strings before/after per workbench: FAIL 5/5 (PV), 8/8
  (OEIP), 0/0 (TEHRI), 1/1 (QSM); NOT ANCHORED / NOT MINTED / PROSPECT
  unchanged in the workbench files (they never carried them — that
  vocabulary lives in the app and now in fg-lead.js's labeled facts,
  which add PROSPECT · NOT ANCHORED beside a real profile hash only).

## 2026-12-30 — AI consult alignment pass on the workbench redesign (Gemini + DeepSeek)

The owner ordered ChatGPT/DeepSeek/Claude consulted on the redesign
(ChatGPT has no live lane — OpenAI key never entered — so the round ran
Gemini + DeepSeek; full text in
`~/workspace/freight-greatz-github-consults/AI-CONSULT-2026-12-30.md`).
Both agreed on four points. The shipped redesign (88f5ea60) was audited
against each; two were already satisfied, two had real gaps, patched here.

- **1. Event-driven lead bus — ALREADY SATISFIED, verified, no churn.**
  `fg-lead.js` pushes, never polls: `set()`/`clear()` write the record,
  re-render and fire `fg:leadchange` in the writing document; the
  `storage` event re-renders the banner in every other same-origin
  document (shell + any open workbench frame) with no reload; "Change
  lead" is one postMessage to the parent. No interval anywhere reads
  lead state (the app's intervals are the map simulation, the recorder
  timer and run tickers). Proven live in the harness below: a lead set
  in a shell-side context re-rendered an already-open workbench
  context's banner on the storage event alone.
- **2. One banner + ONE cryptographic status pill — banner was already
  one component; the pill was MISSING from the workbenches, now added.**
  The shell has always had its pill (`FGV.badgeHtml`: PROSPECT /
  NOT_ANCHORED / FAIL, colors #8a6d1f / #2456a6 / #b3261e, title "… ·
  NOT ANCHORED · NOT MINTED ON-CHAIN"); the shared banner carried no
  status at all. Now `FGLead.pillHTML` renders that same pill (same
  labels, colors, title tokens; styles `.fgpill` in fg-app.css) inside
  the one banner, so all four workbenches show it identically. The
  state is the shell vault profile's own derived state: `fgLeadPublish`
  now publishes `vstate` from `FGV.stateOf(FGV.profileFor(lead))`
  (FAIL included — always visible). Fallback never upgrades a lead:
  sealed profile digest on the record → NOT_ANCHORED, no digest yet →
  PROSPECT. (Field is `vstate`, not `state` — `state` on a lead record
  is the US state and stays untouched.) Proof Vault's seal hook now
  publishes `vstate: 'NOT_ANCHORED'` for the company it just sealed.
- **3. Canonical hashing untouched + no hash work on lead switch —
  ALREADY SATISFIED, verified, no churn.** `lib/vault.js` md5 is the
  recorded `0b9d92a5…`; the vault-client canonical-JSON SHA-256 path is
  unchanged; `profileOf` on the publish path is a pure lookup of the
  precomputed digest. The whole lead-switch path (publish, storage
  event, banner render, PV/OEIP prefills, TEHRI seed, QSM note) is
  string work only — no hashing anywhere on it; sealing/signing stay
  async `crypto.subtle` where they already were.
- **4. Uniform sealed-record envelope — engine records were already
  uniform; Proof Vault records were missing two envelope fields, now
  added.** `lib/vault.js` and `vault-client.js` records already share
  the exact envelope `{id, type, digest, state, fileId, meta, payload,
  at}`. Proof Vault's own sealed records had `id` and `sealedAt` but
  the digest lived only under `hash` and there was no `state`. Seal
  now also sets `digest` (alias of the sealed hash) and
  `state: "NOT_ANCHORED"` — both OUTSIDE `CONTENT_FIELDS`, so PV's
  canonical form and every sealed digest are byte-identical to before
  (verified: the canonical-contract lines are unchanged). OEIP records
  keep the OEIP protocol envelope (record_id / integrity.content_hash /
  factual_status / audit.created_at+updated_at) — renaming would break
  its independent verifier; TEHRI exports its TEHRI-1.0 case protocol
  and seals nothing; the Quantum Workbench stores nothing by design.
  Those three are complete for their kind and were not churned.
- **Verification:** all inline JS blocks `node --check` clean (13/13
  across the five pages) + fg-lead.js; JSON-LD ×2 parses. Shared-lead
  harness 17/17, including the live storage-event banner update, all
  three pill states, the state/vstate non-conflation, clear
  propagation, and the unchanged prefill/seed/claim round trip.
  Existing suites still green: vault transport 15/15, profile
  directory 5/5. Dead-tap differential on greatz.html vs the
  pre-patch tree: data-act values (with counts), onclick function set
  and action-handler set all identical — 0 new dead. Honesty strings:
  no count decreased anywhere and FAIL is unchanged in every file;
  the only increases are the pill's own labels in fg-lead.js
  (PROSPECT 1→5, NOT ANCHORED 1→2, NOT MINTED 0→2, FAIL 0→2 — comment
  + pill title + state key) and the pill's data-state selectors in
  fg-app.css (PROSPECT 0→1, FAIL 0→1). Workbench files' honesty
  counts are byte-for-byte what they were.

## Baked Supabase config — no connect gate (2026-12-30)

Owner's order: a fresh user must never hit the "FIRST, CONNECT THIS
DEVICE" Supabase card; every connection is plugged in and locked. The
freight-greatz project's publishable key is public by design (Supabase's
own dashboard: "Publishable keys can be safely shared publicly"; all
data is RLS-gated) — the SECRET key is not in the app and never will be
(repo sweep: `sb_secret` 0, `service_role` 0).

- **`supabase/client/supabase-client.js` — the one resolution point.**
  The placeholder constants are now the baked defaults: project URL
  `https://mreyqjiurvunmzynyjtf.supabase.co` + the project's publishable
  key. `getConfig()` resolves in order: (1) a complete per-device config
  saved in Profile (localStorage `fg_supabase_cfg` — still wins, so a
  device can be pointed at another project); (2) the baked defaults,
  returned with `source: 'baked'`. Absent, partial, empty, or malformed
  device values all fall back to the baked defaults. `configured()` is
  therefore true on any fresh device once supabase-js loads; the only
  remaining `not_connected` path is the library itself failing to load,
  and its message now says exactly that.
- **greatz.html — gate + Profile copy.** `gateRender()` only ever
  rendered the connect card when `fgSbOn()` was false; with the baked
  config it is true on first load, so the gate presents sign-in and the
  card slot is cleared. `fgGateSbHtml()` is rewritten as a
  "Connection trouble" fallback (library-failed case only) with the
  manual fields kept as a last-resort override — same field ids, same
  `fgSbSaveGate` handler. `fgSbCfgHtml()` in Profile is now "Supabase
  project — device setup": it names the effective config (built-in
  project, or the device's saved override), keeps the save form, and
  the clear button is "Remove override — use the built-in project"
  (`fgSbClear` toast updated to match). Stale "never in the app code or
  the repo" copy removed everywhere it described the publishable key.
- **Comments aligned** in `supabase/client/vault-supabase.js` and
  `modules/vault-client.js` (transport selection itself unchanged — both
  already delegate to `FG_SUPABASE.configured()`), and README's three
  setup passages updated. Vault semantics, hashing, and every honesty
  string are untouched.
- **Verification:** all 5 inline JS blocks of greatz.html `node --check`
  clean; JSON-LD ×2 and the application/json block parse; the three
  client files + vault-client.js `node --check` clean. NEW fresh-state
  harness (real supabase-client.js in a vm, empty localStorage, stub
  supabase-js): **31/31** — fresh device resolves the baked config and
  `fgSbOn()` (extracted verbatim from greatz.html) returns true, so the
  gate shows sign-in, not the card; incomplete device configs (5 shapes)
  fall back to baked; a complete saved config wins and builds the
  client; save/clear round trip returns to baked; library-missing is
  the only `not_connected` path. Existing suites still green: vault
  transport **15/15**, profile directory **5/5**. Shared-lead jsdom
  harness **21/21**. Dead-tap differential vs the pre-change tree:
  data-act multiset, onclick function multiset, and handler-key
  multiset all IDENTICAL — 0 new dead. Honesty counts in greatz.html
  unchanged (PROSPECT 29, NOT_ANCHORED 6, NOT ANCHORED 74, NOT MINTED
  31, FAIL 46 — before and after).

## 2026-12-30 — Keystone 81 moving lines, app-wide (owner's order)

Owner's words: "The little design you had with the moving lines and stuff
for Keystone 81 was fire. If you could put that throughout the whole app."
The motif is the b44 hero canvas grid (drifting slanted line grid + motes)
that renders behind `b44Hero(...)` heroes like Keystone 81's. The bcecef31
cleanup had switched the hero canvas off in the shell; this build restores
it and carries the same treatment through the whole app. The animated
gradient (`b44flow`) stays OFF — lines only, per the same ruling.

- **One shared engine — `modules/fg-motion.js` (new).** The line-grid was
  extracted from `b44Fx()`'s per-canvas rAF loops into a single engine
  every surface loads: ONE requestAnimationFrame loop per document drives
  every registered canvas (`canvas.fg-mcv` + the heroes' `canvas.b44-cv`),
  pauses while the document is hidden, caps devicePixelRatio at 2, draws
  one static frame under prefers-reduced-motion, prunes canvases removed
  from the document, and auto-attaches canvases inserted later (the shell
  re-renders views in place; a MutationObserver picks new bands up, and
  `b44Fx()` still calls `FGMotion.scan(document)` after every render).
  Motif math is the original's: gap 34, slant +26, drift 12px/s, 14 motes —
  recolored to the app accent, rgba(61,184,245,…) (#3DB8F5). Decoration
  only: the engine reads and writes no app state and no record.
- **Shell (greatz.html).** `.b44-hero canvas` restored
  (`display:block;opacity:.55`); `b44Hero` no longer emits the `b44-flow`
  gradient class. Every b44 hero now carries the lines: Keystone 81, AI
  Treasury, Revenue Validation, AEO 9 Audit, AI Visibility, Buyer Reality,
  Role-Play Performance, Client Report, Packages, Maps Lead Import,
  Disputes Desk. Header bands that opt in via the shared classes
  (styles inline in greatz.html, mirroring fg-app.css): the panel header
  `#phead` (the header band of every view), the Home hero card
  ("Need something moved today?"), and the Profile face card `#pf-face`.
  `b44Fx()` keeps its count-ups; its canvas loops are retired into the
  engine.
- **Workbenches.** Styles in `modules/fg-app.css` (`canvas.fg-mcv`,
  `.fg-mhead`); each workbench loads `modules/fg-motion.js` after
  fg-lead.js and carries the canvas in its header band: Proof Vault
  (`header.hero`), OEIP (`header.brand`), TEHRI (`header.top`), Quantum
  Workbench (`header.topbar`). Canvas is absolutely positioned behind the
  content (band children lift to z-index 1), pointer-events:none.
- **Verification:** JS parse — all inline blocks clean (greatz 5, PV 2,
  OEIP 2, TEHRI 1, QSM 3) + fg-motion.js + fg-lead.js; JSON-LD ×2 parses.
  Dead-tap differential on greatz.html vs the pre-change tree: data-act
  multiset, onclick function set, handler-key set all IDENTICAL — 0 new
  dead. Honesty-string counts IDENTICAL in all five files (greatz FAIL 46
  / NOT ANCHORED 74 / NOT CONNECTED 42 / NOT MINTED 31 / NOT VERIFIED 5 /
  PROSPECT 29; PV FAIL 5; OEIP FAIL 8; TEHRI 0; QSM FAIL 1). jsdom smoke
  16/16: engine initializes error-free in a shell-shaped DOM (real #phead
  markup + a b44 hero) and in TEHRI's real document, scans are no-throw,
  dynamic canvas insertion is clean. Stubbed-context engine test: exactly
  1 rAF chain drives 2 canvases; 5 frames produce 10 grid strokes and 140
  mote fills (14 per canvas per frame) — one loop, both canvases drawing.
  (jsdom reports document.hidden=true, so the live-draw proof runs under
  the stub with hidden=false; the pause-on-hidden path is the same code
  path that produced zero draws before the stub overrode it.)
- Owner-side check still owed, as with every push: reload
  freightgreatz.com on his Mac — the lines should drift behind the panel
  header on every view, behind the Home hero card and Profile face, in
  every b44 hero (Keystone 81 first), and in each workbench's header.

## Home video surface — living surface, working buttons (2026-12-30)

The owner's standing design (Master Build Standard: video-with-functional-features) is on the Home view, first in the panel, above the dashboard cards. He re-asked for it 2026-12-30 ("what happened to the video with the video button?", "more live and interactive," less "boxy and robotic and old and outdated"). Built on remote HEAD a91371fd (Keystone motion) and sequenced around the concurrent forms-audit commit ad110535 (that commit carried this surface's first version in from the shared working copy); this commit lands the final form.

- **The surface (.hv):** an animated route-network scene in the app palette — a hub with pulsing rings and six glowing lanes with travelling pulses on a 12-second cycle (every motion is periodic, so it loops seamlessly), over the app's real headline: "Under Promising. Over Delivering." Drawn live on a `<canvas>` by `hvStart()` (one requestAnimationFrame chain; pauses while the tab is hidden; stops by itself when the surface leaves the DOM). Under `prefers-reduced-motion` it draws a single still frame and never loops; on small screens the overlay stacks (min-height surface, buttons stay reachable).
- **Why canvas, honestly:** a real video of this exact scene was generated for the app (12s, 1280x720, home-loop.mp4 629 KB + home-loop.webm 627 KB + poster JPG, rendered locally in the app palette) — but the repo's push transport cannot carry binary: the push-files helper rejects non-UTF-8 files, and the MCP file tools store base64 as literal text (proven by blob SHA on test commits 6b6268d / 2b79271a; the two resulting non-image files are deleted in this same pass). The generated video files are kept in the local snapshot; if the owner uploads them through the GitHub web UI, swapping the canvas for the `<video>` is a one-block change in `homeVideoHtml()`. No external or paid video dependency was introduced.
- **Five real buttons on the surface** (all dispatch through the app's existing delegated action system; one new handler):
  - **Find loads** — `nav` -> `loads` (the loads board).
  - **Daily leads** — `nav` -> `leads` (Daily Leads / Leads Bank view).
  - **Call System** — NEW `vidCall` handler: sets `C9SUB='calls'`, persona `cloud9`, AI tab `talk`, lands on the Cloud9 Call System (Prep -> Practice -> Performance) and scrolls the panel to top.
  - **Post a load** — `nav` -> `post` (the existing nav wrapper converts it to the loads board's Post-a-load form).
  - **Watch — how it works** — `nav` -> `gai` (Greatz AI, whose education shelf carries the real explainer videos).
- **Verification (this build):** all real inline JS blocks parse clean (node --check; the only non-parsing blocks are the JSON-LD / pages-JSON data blocks, same as HEAD); a jsdom smoke test (27/27) renders `homeVideoHtml()`, checks the canvas + all five buttons' exact dispatch attributes, and actually runs `hvStart()` against a recording canvas context in both animated mode (scene draws — 41 arcs / 22 strokes / 452 fills incl. the dot grid — and the rAF loop schedules; a second start is a no-op) and reduced-motion mode (one full frame, zero rAF); `vidCall` executed against stubs lands on `C9SUB='calls'` in the Cloud9 view. Dead-tap differential vs HEAD: zero new dead (data-act totals, handler keys, and the pre-existing unhandled-name set are identical). Honesty strings/counts unchanged (PROSPECT 29, NOT ANCHORED 74, NOT MINTED 31, FAIL 46). Existing suites still green: vault transport 15/15, profile directory 5/5, shared-lead harness 21/21.
- Not verified from the sandbox: a rendered end-to-end load — the owner's refresh on his Mac is the on-screen confirmation, as with every push.

## Leads Bank + sync + AI lanes on the Supabase stack (2026-12-30)

Owner hit two dead ends live on freightgreatz.com: (1) Leads Bank Connect returned "Leads Bank service not found. Host this map together with the site /api folder", with a standing "Sync failed: the server did not accept the save" banner; (2) the AI ISR role-play chat could not answer. Root cause, one family: the app still called the legacy serverless endpoints (`/api/leads-bank`, `/api/cron-leads`, `/api/sync`, `/api/ai`, `/api/audit`) that only existed on the old Vercel/Netlify stack. GitHub Pages is static — no /api exists. Both fixed by rewiring to what this stack actually has: Supabase + browser-direct provider calls.

### Leads Bank → Supabase `leads` table
- NEW `supabase/client/leads-supabase.js` — `window.FG_LEADS` (load/push/file) + node exports against the migration-0001 `leads` table via FG_SUPABASE. **The gate is the signed-in account (owner_id = auth.uid(), RLS-enforced). The access code is NOT checked and NOT faked on this path** — the panel, Setup checklist, setup board and Profile copy all say so, and the code field now serves only the legacy hosting. The code value itself was not changed anywhere.
- `connectLeads`, `bankPush`, `qualBankFile`, `fgQualCore` filing and the "My leads (Freight Greatz CRM)" list now run on FG_LEADS when the Supabase stack is on; legacy /api branches are kept verbatim for non-SB hosting. `fileToday` on this stack is an honest refresh (there is no server filing cron here; filing runs Lead Engine → CRM → backfill).
- Temperature honesty in the mapper: a lead's temperature comes only from its own stamp (HOT/WARM/NURTURE/INCOMPLETE) — never upgraded from a numeric score. Id-less leads are refused; no session → `not_signed_in`; missing table → `not_connected`.

### The "Sync failed" banner → Supabase `app_state`
- The banner was `syncPush()` → POST `/api/sync` → 404 → the fallback text "the server did not accept the save." NEW `supabase/client/sync-supabase.js` (`window.FG_SYNC_SB`) routes save/load to a new `app_state` table; `syncApi` routes save/load/keys_save/keys_load to it when the stack is on. keys_save/keys_load answer honestly: the encrypted PIN key vault was a legacy-server feature — keys stay on this device; nothing is faked.
- NEW `supabase/migrations/0003_app_state.sql` — written, **NOT RUN**. Until the owner runs it in the Supabase dashboard, account sync honestly reads NOT CONNECTED and work saves on-device only.
- `fgSbRestore`, `sessionRestore`, `syncIn`, `syncCreate` now reconcile through the Supabase path; `runCodeTest` answers plainly on this stack instead of reporting a misleading server 404.

### AI chat / roleplay → browser-direct provider lanes
- `devChat`/`devModels` now carry **DeepSeek direct (api.deepseek.com)** and **Grok direct (api.x.ai)** alongside the proven Gemini direct lane and Groq/OpenRouter/Claude — all OpenAI-style or native calls from the browser on the owner's own device keys. `devKey` also picks up the keys he already saved in the Cloud 9 · AI ISR panel (same device, same origin: `c9_deepseek` / `c9_grok` / `c9_gemini`) when the main app has no key of its own.
- **Roleplay (Cloud 9 persona) runs his lane order — DeepSeek → Grok → Gemini** — then the free lanes; the switch toast names the order. General chat keeps picked-first + free-order fallback; DeepSeek/Grok are never auto-fallback outside roleplay. A ChatGPT pick on this hosting returns an honest "its server gate does not exist on this hosting" with no fetch attempted. `loadProviders` no longer probes the dead /api/ai on this stack.
- NOT sandbox-verifiable: whether api.deepseek.com / api.x.ai accept browser calls from this origin with his real keys (CORS + auth are unknowable without them). The code is implemented cleanly and the Gemini lane is guaranteed; the owner's first roleplay send is the live proof. The embedded Cloud 9 · AI ISR original was NOT edited (it is kept byte for byte by design); note its own Gemini lane still lists retired model names (gemini-1.5-flash / gemini-pro) — flagged for the owner.

### AEO 9 Audit → on-device engine
- "Run deep audit" depended on `/api/audit` — rewired. `mbRunAuditLocal` fetches the homepage, robots.txt, sitemap.xml and llms.txt from the browser and measures the real page source (title/meta/H1, JSON-LD, GA/GTM/pixels, image alt coverage, internal links, social links); the judgment checks (intent, answer-readiness) go to a keyed AI lane through FGAI, grounded in the fetched text only. When a site blocks browser fetches (CORS — most sites), every page check reads NOT CONNECTED and zero pages are claimed crawled. The GeoReady score stays NOT CONNECTED (never invented). Money math runs only from typed-in keyword inputs, with the click-share curve stated in the report as an ESTIMATE. `mbLoadEngines` reports the on-device engine states truthfully, including "Server audit engine (legacy /api/audit): NOT ON THIS HOSTING".

### Backfill prepared (not run — no credentials in the sandbox)
- NEW `supabase/backfill-leads-supabase.js` (env-only credentials, same pattern as backfill-supabase.js; dry-run by default, `--write` to upsert). Maps the CRM Sheet Pipeline tab (303 data rows) and the Lead Engine LEADS tab (198 rows) into `public.leads`: 501 unique records. Temperatures only from the sheets' literal status (HOT 40 · WARM 81 · INCOMPLETE 380 — CRM rows are all INCOMPLETE; nothing upgraded from scores). Dry-run verified against live sheet exports; spot-checks match the standing records (Intermountain Express 75 HOT, B&P Logistics 70 HOT, Sunny Transitions 75 HOT). Unmapped fields (CRM Notes / Draft Outreach, engine Next_Action / Follow_Up_Date) are documented in the script header — the leads table has no columns for them.
- Owner run steps: (1) run migration 0003 in the Supabase dashboard; (2) run the backfill with FG_SUPABASE_URL / FG_SUPABASE_ANON_KEY / FG_OWNER_EMAIL / FG_OWNER_PASSWORD set. Until then `public.leads` is empty and the bank honestly shows 0.

### Verification (this build)
- Repo suites: vault transport 15/15, profile directory 5/5, NEW leads bank + sync 11/11 (`supabase/tests/leads-sync.test.js`, registered in run-tests.js; mock store gained `app_state`).
- Verbatim-slice test of the shipped greatz.html AI/audit code (the app is IIFE-scoped): 27/27 — devKey ISR fallbacks, DeepSeek + Grok direct URLs/bearer keys, model lists, roleplay order DeepSeek → Grok with Gemini untouched after Grok answers, general chat lane isolation, honest ChatGPT-pick failure with zero /api/ai fetches, audit PASS/NOT CONNECTED behavior on fetchable vs blocked sites, money-math from typed inputs.
- Shared-lead harness 21/21. All inline JS blocks parse clean. Dead-tap differential vs HEAD: 0 new dead (50 = 50, the known regex-blind one-line assignments on both sides). Honesty counts at exact baseline: PROSPECT 29, NOT ANCHORED 74, NOT_ANCHORED 6, NOT MINTED 31, FAIL 46. `lib/vault.js` md5 unchanged (0b9d92a5fe203893a1b3e6ba2ebc83de). No Bulla / Logical Position anywhere.
- Remaining legacy /api dependencies (all unreachable or legacy-gated on this stack; none rewired — outside this fix): /api/hubspot (HubSpot status + testEverything probe — reads NOT CONNECTED), /api/fmcsa (the live FMCSA carrier-check path — it does NOT work on this hosting; Carrier Verify and the Test-everything FMCSA job surface that failure honestly via V.err and the setup board, and a Supabase-edge or direct-FMCSA rewire is a separate build), /api/auth + /api/sync legacy actions (restore/create/pin — Supabase session covers sign-in here), /api/ai-voice (server TTS/transcribe — falls back to browser voice with a toast), /api/files (Document Library account storage — still server-shaped; a Supabase Storage rewire is a separate build), /api/loads (load-board server sync, code-gated), /api/telematics (fire-and-forget position push, fails silent), /api/leads-bank + /api/cron-leads + /api/ai + /api/audit (legacy-hosting branches only). Traccar's base + /api/devices / /api/positions are the owner's own Traccar server, by design.

## 2026-12-31 evening — backfill, walkthrough fixes (commits 961a6f8b, 1d428cf1, 1c03ffa9, 32228c3a, 2809d104)
- Leads backfill DONE via SQL route: 527 unique leads (CRM 316 + Lead Engine 211, HOT 40 / WARM 90 / INCOMPLETE 397) loaded into Supabase `leads` under the owner's account; verified in Table Editor and in-app (Leads Bank reads live from Supabase).
- fix-permissions.sql run: migration 0003 `app_state` created + table grants added (migrations 0001/0002 had RLS policies but no grants — app read failed "permission denied" until this ran). Sync verified live (app_state timestamps updating).
- Deep Dive verified end-to-end on Go Logistix Inc: honest findings (no website/social found, FMCSA no record, Gemini did NOT name them), cryptographic profile PV-0003 sealed (PROSPECT · NOT ANCHORED), synced. Bank count then read 528 (+1 cause unconfirmed).
- AI ISR roleplay hang root-caused: retired Gemini model list (1.5/2.0) + DeepSeek→Grok→Gemini chain with 45–50s timeouts retried 3x; DeepSeek/xAI also lack browser CORS allow-origin. Fixes: live model list (gemini-2.5-flash, gemini-3.5-flash-lite), Gemini-first single pass, dead lanes fail fast at 12s. Role play answered in character twice (Tongdashun "Mike" at dispatch; Go Logistix recruiting desk).
- App public email: personal Gmail replaced with jc@freightgreatz.com everywhere (11 spots in greatz.html). Favicon link added to every page. HTTPS already live with Enforce HTTPS on.
- Voice: role play replies now speak with a real Gemini neural voice (gemini-2.5-flash-preview-tts; Kore/Charon by the voice setting) using the panel's Gemini key; the device speechSynthesis voice remains only as fallback. Awaiting the owner's by-ear verdict.
- Known open item: Cloud9 KPI strip counts local records (shows 0), not the Supabase bank (528) — wire or relabel.

## 2027-01-01 ~06:02 UTC — Speed fix + Deep Dive completion (his go: "Go ahead and run it all")
- Commit `556c7737` (live-verified: greatz.html md5 byte-identical; ISR markers live).
- **Cloud9 speed:** cloud9-isr.html gains a **Groq lane** (key field `c9_groq`, toggle, console.groq.com link). Chat & roleplay order is now fast-first: **Groq (llama-3.3-70b → gpt-oss-120b, 15s cap) → Gemini fast-lite → Grok → DeepSeek**. Gemini chat calls run lite-first at 20s; audit-size calls (≥1500 tokens) keep Gemini full-model first. Groq lane is dark until he pastes his `gsk_` key into the panel once (never in chat).
- **Deep Dive completion:** the on-device audit gains a **PPC & ad targeting** subject — detects Google Ads (AW- tags + DoubleClick calls), Meta Pixel, TikTok Pixel, Microsoft UET, LinkedIn Insight, Pinterest, Snapchat tags; live-ads check against the ad libraries is honestly marked NOT CHECKED from the browser (they block fetches; server-side OpenSEO scan verifies). Ad tags also land in the tracking record. Main JS block passes node --check.
- Still gated on his screen: video files upload via GitHub web UI (push lane can't carry binaries; live assets 404, canvas surface stands in), and the GitHub-apps install session on his Mac (Terminal, one command at a time; runbook 2026-12-28).

## 2027-01-01 — FMCSA broker-transparency SNPRM written into the app (his go: "Write this into our app to capitalize")
- Source verified: FMCSA SNPRM "Transparency in Property Broker Transactions," Federal Register Dec 10, 2026, Docket FMCSA-2023-0257 — PROPOSED, not a final rule; current 49 CFR 371.3 governs until a final rule. Comments close Feb 8, 2027.
- **Vault → Safety & Regulations (pvComplianceHtml):** two new tracked rows — (1) Broker transparency SNPRM: 3-year electronic, tamper-protected, backed-up load transaction records; carrier name/address/USDOT + power-unit and trailer VIN/plate recorded per load; carrier USDOT + equipment VINs to the shipper BEFORE pickup; full record incl. shipper-paid vs carrier-paid produced within 5 business days of a party's request. Labeled PROPOSED · NOT A FINAL RULE · formal legal mapping NOT DONE · nothing certified compliant. (2) Dispatch services — bona fide agent guidance (proposed): written agency contract + carrier direction + no traffic allocation; Freight Greatz practice tracked, per-engagement authority determination NOT DONE, not legal advice.
- **Loads — chain of custody (the working feature):** Post-a-load gains optional Chain of custody fields (carrier USDOT, MC, power-unit VIN/plate, trailer VIN/plate) stored on the load as `coc`. Every load's detail page gains a "Chain of custody — load transaction record" card: each identifier shown or honestly NOT RECORDED, plus a **Copy load record** button (`cocCopy` / `cocRecordText`) that assembles the full transaction record — shipper, carrier, USDOT, equipment VINs/plates, route, posted rate (shipper side) vs accepted offer (carrier paid), timestamped event history — as plain text ready to hand to any party to the load. Nothing is filled in after the fact; sample loads are labeled SAMPLE.
- Verification: all inline JS blocks pass `node --check`; cocRecordText/cocHtml exercised in a Node harness against a partial record and an empty record — NOT RECORDED labeling and accepted-offer money line correct.

## 2027-01-01 — Cloud9 findings upload into the lead, automatically (his rule, voice call ~01:05 PT; go ~01:12 PT)
- His words: "if any information found in within Cloud9, I need that information uploaded into the lead — automatically."
- What already existed: `ddWriteBack` filled missing phone/website/email/contact/DOT into the on-device overlay (S.leadInfo, source + date labeled) and filed the full dive on the lead — but the lead's own record in the Supabase Leads Bank (`public.leads`) was never updated; a bank reload showed the old blanks.
- The fix (greatz.html only): `ddWriteBack` now calls the existing best-effort `bankPush` with the filled fields, and `bankPush`'s Supabase branch fills them onto the bank lead and pushes via `FG_LEADS.push` — same record, updated in place by id, **empty fields only, never overwriting**. Gated on a stable `bankKey`, so only true bank records are written. Email folds into the row's contact field via `leadToRow` (the schema's design). The leads schema has no DOT column, so a filled DOT stays in the overlay — stated plainly in the code comment. Provenance (source + date per field) stays in `rec.filled` / S.leadInfo and the audit notes line.
- Verification: all inline JS blocks pass `node --check`; the fields-merge simulated in Node — empty phone/contact/email filled, existing website NOT overwritten, DOT correctly excluded.

## 2027-01-01 ~01:25 PT — Customer packet, stored report, demo sites, thorough Google button (his stack of orders on the call)
- Copy JSON (ddCopy) now also stores the full Deep Dive report as plain text onto the lead (S.leadReport); every completed dive stores it automatically in ddWriteBack too. The stored report is the raw material for the customer packet.
- Customer packet (Cloud9 prep, per working lead): audit findings in customer words, the three offers with his prices, how-it-works, get-started (call button; pay link slot — S.payLink, owner-pasted, honestly NOT CONNECTED until Stripe is reconnected), Email-the-packet action (mailto draft; demo file downloads first when a demo exists — nothing sends until he taps send in his mail app).
- Website verdict verified three ways (crawl + Google listing + research must agree before "none"). Verdict none or poor → a demo website is generated automatically from the lead's own record (demoSiteHtml), labeled DEMO on its face, with the full feature list; downloadable and emailable with the packet. Verdict logic harness-tested: none/poor/ok all correct.
- Search Google button upgraded: first pass (ddResearch) files everything found; a second pass on a different lane (ddResearchGaps) is asked ONLY for the fields still blank — website, email, contact, LinkedIn — and files what it finds. Empty-only, never overwriting, UNVERIFIED labels kept.
- Also live from the previous push (053b2b7f): USDOT write-back into the bank record — leads-supabase.js carries dot both ways with a fail-soft retry without dot until migration 0004 (supabase/migrations/0004_leads_dot.sql) is run in the Supabase SQL Editor. That one paste is still owed at the Mac.
