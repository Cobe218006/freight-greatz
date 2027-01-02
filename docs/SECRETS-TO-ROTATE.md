# Secrets and keys to rotate

This file lists **key type and location only**. It never records a key value.

Audit date: 2027-01-02. Sweep covered the repo and the uploaded `current-app.html` (now `greatz.html`).

## Hard-coded values found and removed from code

| Type | Location (before this change) | Action taken | Rotate? |
|---|---|---|---|
| Supabase publishable / anon key | `supabase/client/supabase-client.js` (baked default) | Removed from code. Replaced with empty placeholders in `config/runtime.js`. Device override `localStorage fg_supabase_cfg` still works. | Yes — treat as exposed because it lived in git history and the public app. Publishable keys are designed to be public and RLS-gated, but rotation is still the owner's call after this exposure. |
| Supabase project URL | `supabase/client/supabase-client.js`; also prefilled in `greatz.html` gate fallback | Removed from committed client defaults. Gate field is no longer prefilled with the project URL. | URL is not a secret. Listed because it identified the live project next to the baked key. |

No other live API key values were found in HTML or repo source. Prefix sweeps for `AIza`, `gsk_`, `xai-`, `sk-`, `sb_secret_`, `service_role`, Stripe live/test keys, and JWTs returned no committed secret values.

## Keys the app expects, never committed

These names appear in code or docs as **placeholders**. If any of them were ever pasted into chat, a screenshot, or a public file, rotate them at the provider.

| Type | Where it is supposed to live | Notes |
|---|---|---|
| FMCSA QCMobile `webKey` | Device Settings (`config/runtime.js` / `localStorage fg_runtime_cfg`) or server env `FG_FMCSA_WEBKEY` / `FMCSA_WEBKEY` | Not present in the repo. Live checks stay **NEEDS KEY** until the owner adds one. |
| Supabase publishable / anon key | Device Profile or `FG_SUPABASE_ANON_KEY` | Required for the existing sign-in / Vault / Leads Bank path. Phase 1 ops console does not need it. |
| Supabase secret / service-role key | Server only, never the browser | Not found in the repo. Keep it that way. |
| Owner Supabase email + password | Environment only (`FG_OWNER_EMAIL`, `FG_OWNER_PASSWORD`) for backfill scripts | Not found in the repo. |
| Gemini / Groq / OpenRouter / DeepSeek / Grok / Claude / OpenAI device keys | Profile → AI setup, or Cloud9 ISR panel, this browser only | Not found hard-coded. |
| HubSpot private token | Supabase Edge Function secret `HUBSPOT_TOKEN` | Not found in the repo. |
| Google API key | Environment `FG_GOOGLE_API_KEY` for optional live sheet backfill | Not found in the repo. |
| Mapbox / Google Maps / Azure / Apple MapKit keys | Profile map fields, this device | Not found hard-coded. |
| Site / Leads Bank access code | Legacy server `LEADS_BANK_CODE`; typed per device on the old hosting | The code **value** is not in the repo. |
| Vercel Blob token | Legacy `BLOB_READ_WRITE_TOKEN` | Not found in the repo. |
| Cron secret | Legacy `CRON_SECRET` | Not found in the repo. |

## Git history

The Supabase publishable key was committed on `main` before this branch. Removing it from the working tree does **not** erase git history. If the owner wants that value out of history, that is a separate history-rewrite decision and was not done here.

## What the owner should do

1. Rotate the Supabase publishable key in the Supabase dashboard if the project should no longer accept the previously baked value.
2. Paste the current publishable key on each device that needs sign-in (Profile → Supabase project — device setup). Phase 1 ops works without it.
3. Create an FMCSA QCMobile webKey at https://mobile.fmcsa.dot.gov/QCDevsite/ and paste it in ops Settings. Until then every FMCSA check records **NEEDS KEY** and never invents a carrier result.
4. Keep AI, HubSpot, and map keys on the device or in server secrets. Do not commit them.
