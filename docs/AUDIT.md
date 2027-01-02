# Freight Greatz audit — re-score after Phase 2 (2027-01-02)

Honest scores after Phase 2 code landed. Scores describe what the software can do on a device today. They are not claims that pilots, live keys, SOC 2, a pen test, or uptime evidence exist.

Scale: 0 = absent, 5 = partial / usable locally, 10 = production-grade for this business.

**Phase 2 overall: 5.6 / 10.** No category is a 9 or 10. Code alone cannot finish the remaining climb. See `docs/10-OUT-OF-10-GAPS.md`.

Phase 1 as-found overall was 3.6 / 10. Phase 1 then added a local Proof Vault console. This re-score includes that work plus Phase 2.

---

## Trust-first categories

| # | Category | Score | Evidence | Still missing |
|---|---|---|---|---|
| 1 | Rebrand-ready configurable branding | 7 | `config/brand.js` holds name, domain, logo, colors, phone, support email. Public pages and the ops console read it. | `greatz.html` still contains many literal brand strings. Owner has not decided to rename. |
| 2 | Proof Vault as the core product | 7 | SHA-256 chain, AES-GCM sensitive fields, public verify, WORM corrections, retention page, chain-of-custody page, ZIP/JSON/printable pack, encrypted backup and in-memory restore check. | Not a hosted WORM store. Timestamp authority is NEEDS KEY. No customer dispute desk in production. |
| 3 | Live compliance and fraud prevention | 5 | QCMobile client covers carrier, authority, OOS, and BASICs. Cache + audit row per check. Dispatch blocks for missing BOL, missing insurance cert, expired insurance. Fraud flags for duplicate BOL, MC/DOT mismatch, new authority, changed payee/contact. | Live FMCSA results need the owner's webKey. Browser CORS may still block QCMobile. No insurer API. |
| 4 | AI useful and auditable | 6 | Provider-agnostic extraction, local `127.0.0.1:8080` default, confidence per field, review queue, prompt hash, correction tracking, human approval required. | No local model was proven running in this environment. Cloud providers need keys. Extraction is not yet a field-tested BOL reader. |
| 5 | Driver-first mobile UX | 7 | Installable ops PWA, offline cache, IndexedDB, big-button inbox, camera capture stored offline, role-locked driver view. | Not field-tested on the owner's phone in a low-signal cab. Map app remains a separate 1.5 MB file. |
| 6 | Integrations | 5 | Samsara and Motive clients, accounting CSV, factoring packet, signed webhooks with retry log, `docs/API.md`. | Every live vendor call is NEEDS KEY. No TMS, Stripe, or SSO. |
| 7 | Security and reliability | 6 | PIN, optional passkey, 15-minute timeout, role gates, CSP meta, CI tests and secret scan, SECURITY / DR / SOC2 roadmap docs, static status page. | No pen test, no SOC 2, no hosted MFA, no measured uptime. Device access is not server RBAC. |
| 8 | Human support and trust ops | 6 | Trust, terms, privacy, refund, pricing, changelog, support intake, response-time targets. Pricing and refunds are marked OWNER TO FILL. | Targets are not measured. Counsel has not reviewed the policy drafts. |
| 9 | Prove with pilots | 3 | Pilot page, case-study template, local weekly-active metrics and export. | No 10–20 pilots. No case studies. Metrics are this-device only. |
| 10 | Scorecard: every category 9–10 | 3 | Scores are written down honestly. | No category is at 9–10. |

---

## 10/10 plan scorecard

| Dimension | Score | Notes |
|---|---|---|
| Brand identity | 7 | One config file; public pages use it. Legacy map app still has literals. |
| UI/UX | 7 | Ops console is mobile-first and role-locked. Map app unchanged in structure. |
| Lead generation | 5 | Unchanged from Phase 1 map app. |
| Load board | 7 | Lifecycle, Sequoia reject rules, BOL and insurance fields. |
| Dispatch | 6 | Matcher plus compliance blocks. Live FMCSA still needs a key. |
| TriHaul | 6 | 3–4 load routes with deadhead, RPM, profit. |
| Driver network | 5 | Driver records, expiry alerts, certificate upload. No real contractor onboarding. |
| Proof of delivery | 7 | Seal, verify, pack, camera, signature. |
| Financial operations | 6 | Per-load P&L, CSV export. No published prices. |
| Automation | 5 | Outbox, exception flags, webhook retry log. No background worker host. |
| Security | 6 | See trust-first row 7. |
| Analytics | 5 | Local metrics. Not a live operations warehouse. |
| Scalability | 4 | Still one-device first. Conflict-safe peer pack exists; hosted multi-user sync is not live. |

---

## Eight systems

| System | Score | Phase 2 state |
|---|---|---|
| 01 Lead Intelligence | 5 | Map-app leads unchanged. |
| 02 Load Management | 7 | Local lifecycle board with reject rules. |
| 03 Intelligent Dispatch | 6 | Matcher + compliance blocks. |
| 04 TriHaul | 6 | 3–4 load profit routes. |
| 05 Proof of Delivery | 7 | Vault, verify, pack, offline capture. |
| 06 Financial Intelligence | 6 | Per-load P&L and CSV. |
| 07 Driver Network | 5 | Records, certs, expiry alerts. |
| 08 Command Center | 6 | Open loads, vault, profit, exceptions, outbox, conflicts. |

---

## What Phase 2 did not do

- Did not deploy or change DNS/hosting.
- Did not rename the brand.
- Did not invent FMCSA, ELD, AI, or timestamp results.
- Did not run pilots, a pen test, or SOC 2.
- Did not claim 99.9% uptime.
