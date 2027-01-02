# Security

This is an operating security note for the local-first ops console. It is not a SOC 2 report and not a penetration-test result.

## What is enforced in this build

- Device PIN lock, optional passkey, 15-minute idle timeout.
- Role gates in the ops console: driver, dispatcher, owner. This is device access control, not a hosted RBAC server.
- Sensitive vault fields encrypted with AES-GCM and an owner passphrase.
- Sealed records are append-only. Corrections are new versions.
- CSP meta tags on ops, verify, and public pages.
- No secret keys committed. See `docs/SECRETS-TO-ROTATE.md`.
- CI runs tests, syntax checks, and a secret-pattern scan.

## What is not done

- No independent pen test.
- No SOC 2 Type I or Type II.
- No MFA proven on a hosted identity provider.
- GitHub Pages cannot set custom HTTP security headers; CSP here is a meta tag.
- Role lock can be bypassed by someone with full access to the device and browser storage.

## Incident response

1. Lock the device and stop using the affected browser profile.
2. Export an encrypted backup if the data is still readable.
3. Rotate any key that may have been exposed: Supabase publishable key, FMCSA webKey, ELD tokens, AI keys, webhook secret.
4. Record the incident time, what was exposed, and what was rotated in the audit log or an offline note.
5. Tell affected customers if personal delivery data left the owner's control. Use the support phone and `dispatch@freightgreatz.com`.
6. Do not invent a "contained" status. Say what is known.

## Breach notice

If personal data in a proof record or support intake is exposed, notify the affected person by phone or email as soon as the owner confirms the exposure. Include what happened, what data was involved, and what the person can do. This is an operating practice, not legal advice.

## Data retention

Sealed records default to a 7-year keep mark. Corrections do not erase originals. Clearing the browser deletes local data unless an encrypted backup exists. See `retention.html`.
