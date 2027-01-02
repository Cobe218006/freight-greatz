# Change log for other AIs — Phase 2, 2027-01-02

Branch: `cursor/phase2-trust-ops-852f`. Started from merged `main` after PR #1.

## Added

- Ops PWA: `ops/manifest.webmanifest`, `ops/sw.js`, root `sw.js`
- Outbox and conflict UI: `ops/js/sync.js`
- Device PIN / passkey / role gates: `ops/js/auth.js`
- Extraction, fraud flags, ELD, timestamp, packs, webhooks, metrics
- Public pages: trust, terms, privacy, refund, pricing, changelog, support, status, pilots, case-study, retention, custody
- Docs: API, SECURITY, SOC2-ROADMAP, DR, 10-OUT-OF-10-GAPS, re-scored AUDIT
- CI: `.github/workflows/ci.yml`

## Honesty

- Missing keys show NEEDS KEY. No FMCSA, ELD, AI, or timestamp result is invented.
- Pilots, SOC 2, pen test, and uptime are not claimed.
- Do not deploy or merge from an agent pass unless the owner asks.
