#!/usr/bin/env node
/* Backfill Vault profiles for existing leads — Supabase edition.
 *
 * The v2 operator tool (~/workspace/anchor-merge-v2/scripts/backfill-profiles.js)
 * ensured profiles through the /api/vault endpoint. This edition runs the
 * SAME transport code the app uses (supabase/client/vault-supabase.js —
 * same canonical-JSON SHA-256 digests, prevDigest chain, PROSPECT /
 * NOT_ANCHORED / FAIL states, mintedOnChain always false, ensure idempotent
 * by greatzLeadId) against the owner's Supabase project over PostgREST, so
 * the backfill cannot drift from the app's rules.
 *
 * Input: a leads JSON file — either an array of lead objects in the v2
 * Leads Bank shape, or { "leads": [ ... ] }. Each lead uses:
 *   key (or id) -> externalIds.greatzLeadId, name -> displayName,
 *   stage -> crmStage. One Vault profile is ensured per lead.
 *
 * Credentials come from the environment ONLY — never hardcoded, never
 * logged:
 *   FG_SUPABASE_URL       https://<project-ref>.supabase.co
 *   FG_SUPABASE_ANON_KEY  the project's anon (public) key
 *   FG_OWNER_EMAIL        the owner's Supabase account email
 *   FG_OWNER_PASSWORD     the owner's Supabase account password
 *
 * Usage:
 *   node supabase/backfill-supabase.js leads.json            (signs in, ensures)
 *   node supabase/backfill-supabase.js leads.json --dry-run  (counts only,
 *          no sign-in, no network — safe to run anywhere)
 *
 * NOT RUN against the real project as part of the build; the owner runs it
 * under his own account when he says go (README light-up step 7).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('Pass a leads JSON file path (and optionally --dry-run).'); process.exit(2); }

let leads;
try {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  leads = Array.isArray(data) ? data : (Array.isArray(data.leads) ? data.leads : null);
  if (!leads) throw new Error('file must be a JSON array of leads, or { "leads": [...] }');
} catch (e) { console.error('Could not read leads file:', e.message); process.exit(2); }

const usable = leads.filter((l) => l && (l.key || l.id));
if (dryRun) {
  console.log('dry-run: ' + leads.length + ' lead rows in file, ' + usable.length + ' with a key/id to ensure a profile for, ' + (leads.length - usable.length) + ' skipped (no key/id). No sign-in, no network, nothing written.');
  process.exit(0);
}

const URL_ = process.env.FG_SUPABASE_URL, ANON = process.env.FG_SUPABASE_ANON_KEY;
const EMAIL = process.env.FG_OWNER_EMAIL, PASSWORD = process.env.FG_OWNER_PASSWORD;
if (!URL_ || !ANON || !EMAIL || !PASSWORD) {
  console.error('Set FG_SUPABASE_URL, FG_SUPABASE_ANON_KEY, FG_OWNER_EMAIL, FG_OWNER_PASSWORD in the environment. (Values are never printed.)');
  process.exit(2);
}
const BASE = URL_.replace(/\/+$/, '');

// ---------- minimal PostgREST adapter with the supabase-js builder shape
// ---------- that supabase/client/vault-supabase.js consumes ----------
function makeRestClient(accessToken, user) {
  function qb(table) {
    const st = { op: 'select', row: null, patch: null, filters: [], ord: null, lim: null, head: false, count: false };
    const api = {
      select(cols, opts) { st.op = 'select'; if (opts && opts.head) st.head = true; if (opts && opts.count) st.count = true; return api; },
      insert(row) { st.op = 'insert'; st.row = row; return api; },
      update(patch) { st.op = 'update'; st.patch = patch; return api; },
      eq(c, v) { st.filters.push([c, v]); return api; },
      order(c, o) { st.ord = [c, !o || o.ascending !== false]; return api; },
      limit(n) { st.lim = n; return api; },
      then(res, rej) { return exec().then(res, rej); },
      catch(rej) { return exec().catch(rej); }
    };
    async function exec() {
      try {
        const headers = { apikey: ANON, Authorization: 'Bearer ' + accessToken, 'content-type': 'application/json' };
        let url = BASE + '/rest/v1/' + table, init = {};
        const qs = st.filters.map(([c, v]) => encodeURIComponent(c) + '=eq.' + encodeURIComponent(v)).join('&');
        if (st.op === 'select') {
          let q = 'select=*';
          if (qs) q += '&' + qs;
          if (st.ord) q += '&order=' + st.ord[0] + (st.ord[1] ? '.asc' : '.desc');
          if (st.lim != null) q += '&limit=' + st.lim;
          url += '?' + q;
          init = { method: st.head ? 'HEAD' : 'GET', headers };
          if (st.count) headers.Prefer = 'count=exact';
        } else if (st.op === 'insert') {
          url += '';
          init = { method: 'POST', headers: Object.assign(headers, { Prefer: 'return=representation' }), body: JSON.stringify(st.row) };
        } else if (st.op === 'update') {
          url += '?' + qs;
          init = { method: 'PATCH', headers: Object.assign(headers, { Prefer: 'return=representation' }), body: JSON.stringify(st.patch) };
        }
        const r = await fetch(url, init);
        if (st.head) return { data: null, error: r.ok ? null : { message: 'HTTP ' + r.status }, count: 0 };
        const text = await r.text();
        let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
        if (!r.ok) return { data: null, error: { message: 'HTTP ' + r.status + ' ' + String((data && data.message) || text).slice(0, 160) } };
        return { data, error: null };
      } catch (e) {
        return { data: null, error: { message: String((e && e.message) || e) } };
      }
    }
    return api;
  }
  return {
    auth: {
      getUser: async () => ({ data: { user }, error: null }),
      getSession: async () => ({ data: { session: { user } }, error: null })
    },
    from: qb
  };
}

(async () => {
  // Sign in (password auth). The password is used for this request only.
  const sr = await fetch(BASE + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD })
  });
  const sj = await sr.json().catch(() => ({}));
  if (!sr.ok || !sj.access_token || !sj.user) {
    console.error('Sign-in failed: ' + String(sj.error_description || sj.msg || ('HTTP ' + sr.status)));
    process.exit(1);
  }
  const client = makeRestClient(sj.access_token, { id: sj.user.id, email: sj.user.email });

  // Load the app's own transport code and point it at this client.
  const sandbox = { console, TextEncoder, crypto, Promise, Object, Array, JSON, String, Date, Math };
  sandbox.window = { FG_SUPABASE: { configured: () => true, client: () => client } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'client', 'vault-supabase.js'), 'utf8'), sandbox, { filename: 'vault-supabase.js' });
  const V = sandbox.window.FGV_SUPABASE;
  if (!V) { console.error('Transport failed to load.'); process.exit(1); }

  let created = 0, existing = 0, failed = 0;
  for (const l of usable) {
    const r = await V.ensure({
      kind: 'lead',
      displayName: l.name || String(l.key || l.id),
      source: 'backfill',
      externalIds: { greatzLeadId: String(l.key || l.id) },
      crmStage: l.stage || 'new'
    });
    if (!r.ok) { failed++; console.error('ensure failed for one lead: ' + (r.message || r.error)); continue; }
    if (r.created) created++; else existing++;
  }
  const list = await V.list({});
  console.log('done. created: ' + created + ', already present: ' + existing + ', failed: ' + failed +
    (list.ok ? ', profile counts: ' + JSON.stringify(list.counts) : ', counts unavailable: ' + (list.message || list.error)));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('BACKFILL FAILED:', String((e && e.message) || e)); process.exit(1); });
