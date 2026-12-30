/* Freight Greatz — public profile directory client.
 *
 * The read/write path for the LinkedIn-style public directory
 * (migration 0002: public.public_profiles + public.public_profile_directory).
 *
 * Honesty rules:
 *   - Until migration 0002 has been run on the project, every call answers
 *     { ok:false, error:'not_connected' } and the app shows the directory
 *     as NOT CONNECTED. Nothing is faked: no seed members, no local stand-in
 *     directory presented as global.
 *   - publish() writes ONLY the owner's own directory card, with ONLY the
 *     public fields (name, company, headline, city, service area, business
 *     phone, website, photo/logo reference, credential count, trust state,
 *     listing switch). Vault records, documents and payloads never go here.
 *   - search() reads the public_profile_directory view and maps every row
 *     through a field whitelist, so even if the view ever grows a column,
 *     nothing beyond the public set reaches the UI.
 *
 * Works against any supabase-js-shaped client ({from(table)...}), which is
 * what lets the node harness exercise it against the in-memory mock.
 */
(function () {
  'use strict';

  var CARD_FIELDS = ['vault_profile_id', 'profile_type', 'person_name', 'company_name',
    'headline', 'city', 'service_area', 'phone', 'website', 'photo_ref', 'logo_ref',
    'credential_count', 'trust_state', 'is_public', 'updated_at'];
  var PUBLIC_FIELDS = ['vault_profile_id', 'profile_type', 'person_name', 'company_name',
    'headline', 'city', 'service_area', 'phone', 'website', 'photo_ref', 'logo_ref',
    'credential_count', 'trust_state', 'updated_at'];
  var TYPES = ['person', 'company', 'both'];
  var STATES = ['PROSPECT', 'NOT_ANCHORED', 'FAIL'];

  function notConnected(what) {
    return { ok: false, error: 'not_connected', message: what + ' is NOT CONNECTED: the public directory lights up when migration 0002 is run on the Supabase project. Nothing was read or written.' };
  }
  function pick(o, fields) {
    var out = {};
    fields.forEach(function (f) { if (o && o[f] !== undefined) out[f] = o[f]; });
    return out;
  }
  function cleanCard(card) {
    var c = pick(card || {}, CARD_FIELDS);
    if (TYPES.indexOf(c.profile_type) === -1) c.profile_type = 'both';
    if (STATES.indexOf(c.trust_state) === -1) c.trust_state = 'NOT_ANCHORED';
    c.credential_count = Math.max(0, parseInt(c.credential_count, 10) || 0);
    c.is_public = !!c.is_public;
    ['person_name', 'company_name', 'headline', 'city', 'service_area', 'phone', 'website'].forEach(function (f) {
      c[f] = String(c[f] == null ? '' : c[f]).slice(0, 300);
    });
    c.updated_at = new Date().toISOString();
    return c;
  }
  function isMissingTable(err) {
    var m = String((err && err.message) || err || '').toLowerCase();
    return m.indexOf('public_profile') !== -1 || m.indexOf('does not exist') !== -1 ||
      m.indexOf('relation') !== -1 || m.indexOf('unknown table') !== -1 || m.indexOf('42p01') !== -1;
  }

  /* publish(client, userId, card) — upsert the owner's own directory card.
   * Implemented as select-then-insert/update so it runs on the plain
   * supabase-js surface (and the test mock) without an upsert dialect. */
  function publish(client, userId, card) {
    if (!client || !userId) return Promise.resolve(notConnected('Directory publishing'));
    var row = cleanCard(card); row.owner_id = userId;
    var sel;
    try { sel = client.from('public_profiles').select('owner_id').eq('owner_id', userId); }
    catch (e) { return Promise.resolve(notConnected('Directory publishing')); }
    return Promise.resolve(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected('Directory publishing') : { ok: false, error: 'db', message: String(r.error.message || r.error).slice(0, 200) };
      var exists = !!(r && r.data && r.data.length);
      var op = exists
        ? client.from('public_profiles').update(row).eq('owner_id', userId)
        : client.from('public_profiles').insert(row);
      return Promise.resolve(op).then(function (w) {
        if (w && w.error) return isMissingTable(w.error) ? notConnected('Directory publishing') : { ok: false, error: 'db', message: String(w.error.message || w.error).slice(0, 200) };
        return { ok: true, listed: !!row.is_public, card: pick(row, CARD_FIELDS) };
      });
    }).catch(function (e) { return isMissingTable(e) ? notConnected('Directory publishing') : { ok: false, error: 'db', message: String((e && e.message) || e).slice(0, 200) }; });
  }

  /* search(client, query) — read the public directory view. Returns only
   * whitelisted public fields, filtered by the query (name / company /
   * city / headline, case-insensitive substring). */
  function search(client, query) {
    if (!client) return Promise.resolve(notConnected('Public directory'));
    var q = String(query || '').trim().toLowerCase();
    var sel;
    try { sel = client.from('public_profile_directory').select('*'); }
    catch (e) { return Promise.resolve(notConnected('Public directory')); }
    return Promise.resolve(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected('Public directory') : { ok: false, error: 'db', message: String(r.error.message || r.error).slice(0, 200) };
      var rows = ((r && r.data) || []).map(function (row) { return pick(row, PUBLIC_FIELDS); });
      if (q) rows = rows.filter(function (row) {
        return [row.person_name, row.company_name, row.city, row.headline].some(function (v) {
          return String(v || '').toLowerCase().indexOf(q) !== -1;
        });
      });
      return { ok: true, rows: rows };
    }).catch(function (e) { return isMissingTable(e) ? notConnected('Public directory') : { ok: false, error: 'db', message: String((e && e.message) || e).slice(0, 200) }; });
  }

  var api = { publish: publish, search: search, _fields: { CARD_FIELDS: CARD_FIELDS, PUBLIC_FIELDS: PUBLIC_FIELDS } };
  if (typeof window !== 'undefined') window.FG_DIRECTORY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
