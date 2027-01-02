# What still blocks 10/10

Code in this repo cannot close these gaps. Each item needs an owner decision, a real account, a pilot, or an outside audit.

## Keys and accounts

- FMCSA QCMobile webKey — live authority, insurance, safety, and out-of-service checks.
- Supabase URL and publishable key on each device that needs map-app sign-in. Rotate the previously baked publishable key if the old value should stop working.
- Samsara or Motive token — live ELD data.
- AI provider key, or a running local Ollama/llama.cpp server at `http://127.0.0.1:8080`.
- Timestamp authority URL and key, if trusted timestamps are required.
- Webhook URL and signing secret, if outbound events should leave the device.
- HubSpot token, if that CRM lane should send.

## Owner decisions

- Rebrand: recommended in the trust-first note, not decided. Brand stays Freight Greatz.
- Publish prices, or keep the pricing page as OWNER TO FILL.
- Refund rules.
- Counsel review of terms, privacy, and retention language.
- Whether GitHub Pages stays the host.

## Proof the business works

- 10–20 pilot carriers or shippers.
- Real case studies. The template is empty on purpose.
- Measured weekly active use, POD collection time, disputes, and onboarding time from real jobs.
- Measured support response times against the posted targets.

## Outside audits and operations

- Penetration test.
- SOC 2 Type I, then Type II.
- 99.9% uptime evidence and a monitored status page. The current status page is static and says so.
- Off-site backup service and a restore drill on a second device.
- Hosted RBAC and MFA. The ops console lock is device-only.

## Honesty line

A 10/10 trust product needs those items. Shipping more screens without them would be a claim the business has not earned.
