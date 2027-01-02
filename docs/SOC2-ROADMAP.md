# SOC 2 roadmap

SOC 2 is not started. This file lists the work. It does not claim readiness or a report.

## Now (code and docs in this repo)

- Access control on the device: PIN, optional passkey, role gates, session timeout.
- Audit chain for seals, checks, AI review, and corrections.
- Encryption of sensitive fields and encrypted backups.
- Retention and deletion policy page.
- Incident-response notes in `docs/SECURITY.md`.
- CI for tests and secret scanning.

## Needs the owner

- Choose a hosted identity and storage boundary (Supabase is the existing candidate).
- Write access reviews, vendor list, and change-management practice.
- Turn on MFA for owner accounts.
- Keep evidence: backups restored, incidents handled, access granted and removed.

## Needs outside parties

- Readiness assessment.
- SOC 2 Type I, then Type II over an observation window.
- Penetration test.

Until those happen, do not describe Freight Greatz as SOC 2 compliant or SOC 2 ready.
