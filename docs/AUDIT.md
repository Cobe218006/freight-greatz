# Freight Greatz audit — 2027-01-02

Honest scores against the owner's trust-first direction (`trust-first-10-of-10.md`) and the 10/10 plan. Scores describe the app **as found** (uploaded `current-app.html`, newer than the previous `greatz.html`, plus the rest of the repo). They are not claims that Phase 1 has already earned a 10.

Scale: 0 = absent, 5 = partial / demo, 10 = production-grade for this business.

**As-found overall: 3.6 / 10.** No category is a 9 or 10.

The uploaded app differed from the repo mainly in capacity copy: Sequoia rated payload about 1,300 lb driver included, network trailer cap 15,000 lb, and one sample order renamed off a medical-lab client. The repo copy still used a 15,000 lb Sequoia cap. This branch takes the uploaded file as the source of truth for current features.

---

## Trust-first categories

| # | Category | Score | Evidence | Gaps |
|---|---|---|---|---|
| 1 | Rebrand-ready configurable branding | 2 | Name, phone, colors, and logo paths are copied through `greatz.html` (about 248 `Freight Greatz` strings), `manifest.webmanifest`, `llms.txt`, workbenches, and JSON-LD. No single brand file existed. | A rename today is a multi-file hunt. Owner has not decided to rename. |
| 2 | Proof Vault as the core product | 5 | Device SHA-256 chain in the app (`S.vault`, `addRec`, verify-the-chain). Standalone `proof-vault.html` ledger. POD capture with signature hash and optional photo hash. Honesty labels: seal proves integrity, not truth; NOT ANCHORED; NOT MINTED ON-CHAIN. | No field-level encryption. No owner-only plaintext. No public verify page for a pasted record. No WORM retention policy. Evidence pack is copy-JSON, not a dispute/factoring pack. localStorage, not IndexedDB, for the main app. Admin/role switch can see records. |
| 3 | Live compliance and fraud prevention | 2 | Carrier Verify UI exists and calls `/api/fmcsa`. Deep Dive can attach FMCSA facts when that path works. SNPRM copy and chain-of-custody fields were added 2027-01-01. | Static hosting has no `/api/fmcsa`. No QCMobile client in the browser. Missing key is described as a host setting, but the live Pages app cannot run the check. Insurance expiry alerts and missing-BOL blocks are not a live compliance module. Sample orders included medical-adjacent clients in the repo copy. |
| 4 | AI useful and auditable | 3 | Greatz AI, Cloud9 ISR, Deep Dive, device-key lanes, some write-back into leads. Copy says AI can be wrong. | No systematic output log with confidence. No required human approval before an AI-suggested action. Chat is the main AI surface. Extraction of BOL/POD/rate-con is not a scored pipeline. |
| 5 | Driver-first mobile UX | 5 | Map-first phone layout, POD sheet, camera/file inputs, role demo switch, bottom nav. | Role switch is labeled demo, not access control. Offline capture is partial. Job inbox with one next action is not the driver home. Sync depends on Supabase when configured. |
| 6 | Integrations | 2 | Supabase auth/vault/leads clients exist. HubSpot and AI Edge Functions exist. MapLibre / Valhalla / Traccar panels exist. | ELD (Samsara, Motive), TMS, accounting, factoring, Stripe, SSO, webhooks: not live. FMCSA on this hosting: not live. File storage buckets: not done. |
| 7 | Security and reliability | 3 | Honesty about NOT CONNECTED. RLS on vault tables. `.gitignore` excludes `.env`. App copy claims no secret key in the client. | Publishable Supabase key was baked into `supabase/client/supabase-client.js`. Role is not server-enforced. No MFA proven on the owner's screen. No pen test, SOC 2, status page, or tested restore. Main app state sits in localStorage. |
| 8 | Human support and trust ops | 3 | Phone and owner name are public. Help center exists. | No public changelog, terms/refund policy, status page, or verified testimonials in the repo. Pricing is unpublished in the brief; the in-app assistant still recites a proposed rate card. |
| 9 | Prove with pilots | 1 | Sample loads, sample drivers, sample leads, clearly labeled in places. | No 10–20 pilot carriers, case studies, or WAU metrics. |
| 10 | Scorecard: every category 9–10 | 2 | The 10/10 plan itself says the scores are targets, not current claims. | No category is at 9–10 today. |

---

## 10/10 plan scorecard

| Dimension | Score | Evidence | Gaps |
|---|---|---|---|
| Brand identity | 6 | Distinct dark command-center look, emblem, slogan, phone. | Branding scattered. Public copy mixes technology-platform and delivery-service positioning. |
| UI/UX | 6 | Mobile-first shell, map, many working screens after the 2026-12-30 dead-tap sweep. | 1.5 MB single file. Role demo. Some sample simulation still present. |
| Lead generation | 5 | Leads Bank, Deep Dive, CRM, daily leads. Backfill reported 527 leads in Supabase. | Not automated daily discovery. FMCSA census path depends on hosting. |
| Load board | 6 | Load lifecycle, post-a-load, chain of custody, my loads. | Sequoia cap in the repo copy was wrong (15,000 lb). Medical sample client existed in the repo copy. |
| Dispatch | 5 | Dispatch center, driver assignment, availability. | Matcher is not capacity/compliance gated end to end. Assignment is manual. |
| TriHaul | 5 | In-app TriHaul chains 3–4 board loads and compares deadhead. | Profit, RPM, and driver cost are not the signature engine the plan describes. |
| Driver network | 3 | Fleet list, carrier network, profile credentials. | No real onboarding, insurance expiry, or document-expiry alerts for a contractor network. Sample drivers. |
| Proof of delivery | 6 | POD sheet, signature, photo hash, sealed record. | Not independently verifiable by a customer without the device. No evidence pack. |
| Financial operations | 4 | Invoices, rate calculator, capital desk labeled not a lender. | Per-load margin, payout, fuel, and reconciliation are incomplete. Brief publishes no prices. |
| Automation | 3 | Some auto-connect and Deep Dive write-back. | Most work is manual. Background jobs are not running. |
| Security | 3 | See trust-first security row. | Baked publishable key. Demo roles. |
| Analytics | 4 | Analytics view, Cloud9 KPI strip. | KPI strip was noted as counting local records, not the live bank. |
| Scalability | 3 | Supabase schema started. | One-device localStorage app. No multi-operator RBAC. |

---

## Eight systems

| System | Score | What exists | What is missing |
|---|---|---|---|
| 01 Lead Intelligence | 5 | Leads Bank, Deep Dive, gate temperatures. | Daily qualified-lead engine with emergency/downtime scoring. |
| 02 Load Management | 6 | Board, statuses, events, post-a-load. | One lifecycle that cannot lose a record; capacity reject on the Sequoia. |
| 03 Intelligent Dispatch | 4 | Manual assign, driver list. | Matcher using capacity, equipment, area, documents, compliance. |
| 04 TriHaul | 5 | 3–4 load loops, deadhead vs solo. | RPM, driver cost, delivery windows, gross profit as first-class outputs. |
| 05 Proof of Delivery | 6 | POD + SHA-256 chain. | Encryption, public verify, evidence pack, chain of custody language. |
| 06 Financial Intelligence | 4 | Invoices, rates. | Per-load P&L. |
| 07 Driver Network | 3 | Sample fleet, profiles. | Verified contractors, expiry alerts. |
| 08 Command Center | 4 | Home, analytics, map. | One screen: active, delayed, unassigned, drivers, revenue, exceptions, compliance. |

---

## Security issues found

1. **Hard-coded Supabase publishable key** in `supabase/client/supabase-client.js`. Public by Supabase design and RLS-gated, still a committed credential. Removed on this branch. See `docs/SECRETS-TO-ROTATE.md`.
2. **Hard-coded Supabase project URL** next to that key, and prefilled on the gate fallback in `greatz.html`.
3. **Role switch is not access control.** Profile says so. Any person on the device can switch to admin.
4. **Device AI keys live in localStorage** (`c9_gemini`, app key vault fields). Expected for this static app; still readable by any script on the origin.
5. **FMCSA checks call `/api/fmcsa`**, which does not exist on GitHub Pages. Failure is shown, but the live compliance promise is not met.
6. **Sample medical-adjacent work** in the repo copy (`Summerlin Medical Lab`, `St George Dental Lab` / dental models). The uploaded app already renamed the medical lab sample. Medical courier remains out of scope.
7. **Capacity rule drift.** Repo `greatz.html` capped Sequoia loads at 15,000 lb. Uploaded app corrected own-vehicle payload to about 1,300 lb.
8. **No field encryption** on POD, insurance, or signature payloads.
9. **Git history still holds the previously baked publishable key** after this branch removes it from the tree.

No `sb_secret`, `service_role`, Gemini, Groq, Grok, OpenAI, Stripe, or HubSpot secret values were found in the repo or the uploaded HTML.

---

## Architecture notes

- The product is still one large static HTML app plus workbenches, with a Supabase foundation that is only partly live.
- Proof infrastructure is correctly described as integrity-only. That honesty should stay.
- Phase 1 on this branch adds a local-first ops console (`ops/`) so Proof Vault, compliance, and dispatch rules can work offline without outside accounts. The existing map app remains the current feature surface.

## What this audit did not do

- No live login to the owner's Supabase project.
- No FMCSA call with a real webKey (none is in the repo).
- No penetration test.
- Scores are from source inspection, not a timed field trial on the owner's phone.
