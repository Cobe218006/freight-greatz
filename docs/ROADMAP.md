# Freight Greatz roadmap

Path from the 2027-01-02 audit to the trust-first 10/10 direction. Tasks are engineering work, not calendar promises.

Legend:

- **NOW** — can be built in this repo with no outside account
- **KEY** — needs an owner account, key, or decision
- **LATER** — depends on pilots, vendors, or a production host

Brand stays **Freight Greatz** until the owner decides otherwise. `config/brand.js` is the one-file rebrand point.

---

## 0–90 days — trust foundation

| Task | Kind | Notes |
|---|---|---|
| Keep branding in `config/brand.js` only | NOW | Done on this branch for the ops console, verify page, and boot helper. Legacy `greatz.html` still contains many literal strings; a later pass should read every public string from the brand file. |
| Owner rebrand decision | KEY | Recommended in the trust-first note. Not decided. Do not rename until the owner says so. |
| Proof Vault: hash chain, signatures, evidence pack, public verify | NOW | Phase 1 ops console on this branch. |
| Field-level AES-GCM with owner passphrase | NOW | Phase 1. Passphrase never leaves the device. |
| Offline photo/doc capture + export/import backup | NOW | IndexedDB + JSON backup. |
| Sequoia capacity, no-trailer, no-medical, no-semi rules | NOW | Phase 1 rejects. Own vehicle: about 1,300 lb rated payload, driver included. |
| Load board, driver expiry alerts, dispatch matcher, TriHaul, per-load P&L, Command Center | NOW | Phase 1 ops console. |
| FMCSA QCMobile client | NOW + KEY | Client is wired. Live results need the owner's webKey from https://mobile.fmcsa.dot.gov/QCDevsite/. Without it the UI says **NEEDS KEY** and never fakes a carrier. |
| Insurance expiry alerts, missing BOL/cert warnings, audit row per check | NOW | Phase 1. Certificate dates are owner-entered until an insurer API exists. |
| Rotate the previously baked Supabase publishable key | KEY | See `docs/SECRETS-TO-ROTATE.md`. |
| Paste Supabase URL + publishable key per device if sign-in is required | KEY | Phase 1 ops does not need Supabase. The map app's sign-in path does. |
| Support process: response-time promise, public phone handling | KEY | Owner decision. |
| Terms, refund policy, company registration visible | KEY | Owner / counsel. |
| Custom domain already on the repo (`CNAME` = freightgreatz.com) | KEY | Do not change DNS or hosting in this work. |

## 3–6 months — pilots and hardening

| Task | Kind | Notes |
|---|---|---|
| 10–20 pilot carriers / shippers | KEY | Trust-first item 9. |
| Supabase Storage for POD photos and documents | KEY | Owner project. Migrations exist for vault tables; file buckets were left for a later approved step. |
| Real RBAC and MFA on the live project | KEY | Role switch in the map app is still a demo. |
| Conflict-safe sync of the ops vault to Supabase | KEY | Local vault works offline first. |
| Penetration test | KEY | Outside tester. |
| SOC 2 readiness gap list | NOW + KEY | Policies can be drafted now; auditor and evidence need the owner. |
| ELD: Samsara or Motive | KEY | Vendor accounts. Telematics panel is honestly NOT CONNECTED today. |
| TMS / accounting export | KEY | Start with CSV/JSON from the evidence pack and finance export. |
| Insurance certificate verification with the insurer or FMCSA filing dates | KEY | FMCSA can show filings when the webKey works; insurer confirmation is a separate source. |
| Public changelog | NOW | Can live in the repo now; publish when the owner wants it on the site. |

## 6–12 months — evidence and scale

| Task | Kind | Notes |
|---|---|---|
| SOC 2 Type II | LATER | Needs operating evidence, not just code. |
| 99.9% uptime evidence and a status page | KEY | Needs a production host the owner chooses. This work does not deploy. |
| Fraud / anomaly AI with logged outputs, confidence, human approval | NOW + KEY | Phase 1 logs rules-based flags and any AI output. A model provider key is optional and stays on the device or server. |
| SLAs and a public trust page | KEY | Owner decision. |
| Nationwide contractor network | LATER | Only where coverage, economics, and authority support it. Medical courier stays out. |
| SSO, webhooks, factoring / payments | KEY | Stripe or a factor is a business-model decision. |
| Multi-operator support | LATER | After RBAC and the vault sync exist. |

---

## Outside accounts the owner must open or confirm

| Account | Why | Blocks |
|---|---|---|
| FMCSA QCMobile webKey | Live authority / insurance / safety lookup | Live compliance results |
| Supabase project (already created: freight-greatz) | Sign-in, vault sync, leads, storage | Map-app cloud path; not Phase 1 ops |
| ELD vendor (Samsara, Motive, or similar) | Hours, location, vehicle data | Live ELD |
| AI provider keys (optional) | Extraction / exception assist | AI assist; rules engine works without them |
| HubSpot token | CRM send lane | HubSpot sync |
| Map keys (optional) | Traffic / premium tiles | Map extras; public tiles already work in the map app |
| Pen-test vendor, SOC 2 auditor | Security evidence | Trust-first items 7 and 10 |

## What stays true regardless of vendors

- A hash proves a record is unchanged. It does not prove a delivery happened.
- Records stay NOT ANCHORED. Nothing is minted on-chain.
- No medical courier work. No semis. Own vehicle is a 2016 Toyota Sequoia with no trailer.
- No AI action that creates compliance or payment risk without human approval.
