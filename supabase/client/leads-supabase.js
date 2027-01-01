/* Freight Greatz — Leads Bank client (Supabase).
 *
 * The read/write path for the Leads Bank on the GitHub + Supabase stack
 * (migration 0001: public.leads). This replaces the legacy /api/leads-bank
 * endpoint, which only existed on the old Vercel/Netlify serverless stack —
 * GitHub Pages is static hosting and has no /api folder, so every call to
 * it failed ("Leads Bank service not found").
 *
 * THE GATE: there is no access code on this path, and none is faked. The
 * bank opens with the signed-in Supabase account: every query is scoped to
 * owner_id = the account's auth user, and the leads table's RLS policy
 * (leads_owner_all, migration 0001) enforces the same on the server. A
 * visitor who is not signed in gets { ok:false, error:'not_signed_in' }
 * and the app shows sample leads — never the bank.
 *
 * Honesty rules:
 *   - temperature is carried from the record's own stamp (HOT / WARM /
 *     NURTURE / INCOMPLETE). A numeric score alone never upgrades a lead
 *     here; a record with no stamp reads INCOMPLETE.
 *   - Nothing is invented: fields the schema has no column for (a lead's
 *     DOT / power units / drivers, its free note) stay on the device
 *     overlay (S.leadInfo) exactly as before and are not written here.
 *   - Until migration 0001 has been run on the project, calls answer
 *     { ok:false, error:'not_connected' } instead of pretending.
 *
 * Works against any supabase-js-shaped client ({from(table)...}), which is
 * what lets the node harness exercise it against the in-memory mock. In the
 * browser it also exposes window.FG_LEADS, which resolves the client and
 * the signed-in user through FG_SUPABASE (supabase-client.js).
 */
(function () {
  'use strict';

  var TEMPS = ['HOT', 'WARM', 'NURTURE', 'INCOMPLETE'];

  function notConnected(what) {
    return { ok: false, error: 'not_connected', message: what + ' is NOT CONNECTED: the leads table lights up when migration 0001 is run on the Supabase project. Nothing was read or written.' };
  }
  function notSignedIn(what) {
    return { ok: false, error: 'not_signed_in', message: what + ': no signed-in account on this device. The Leads Bank opens with your account now — sign in first; nothing was read or written.' };
  }
  function isMissingTable(err) {
    var m = String((err && err.message) || err || '').toLowerCase();
    return m.indexOf('leads') !== -1 && m.indexOf('not found') !== -1 ||
      m.indexOf('does not exist') !== -1 || m.indexOf('relation') !== -1 ||
      m.indexOf('unknown table') !== -1 || m.indexOf('42p01') !== -1 ||
      m.indexOf('pgrst205') !== -1;
  }
  function dbErr(what, e) {
    return { ok: false, error: 'db', message: what + ' failed: ' + String((e && e.message) || e).slice(0, 200) };
  }
  function txt(v, max) {
    var s = v == null ? '' : String(v);
    return s ? s.slice(0, max || 2000) : null;
  }

  /* ---- row -> app lead object (the shape greatz.html renders) ---- */
  function rowToLead(r) {
    var lead = {
      key: r.id, bankKey: r.id, id: r.id,
      name: r.name || '', type: r.type || '', source: r.source || '',
      sourceUrl: r.source_url || '', city: r.city || '', state: r.state || '',
      reason: r.reason || '', why: r.why || '', who: r.who || '',
      whereFrom: r.where_from || '', movingFreight: r.moving_freight || '',
      payingGood: r.paying_good || '',
      phone: r.phone || '', website: r.website || '', contact: r.contact || '',
      score: (typeof r.heat === 'number') ? r.heat : null,
      heat: r.temperature || 'INCOMPLETE',
      temperature: r.temperature || 'INCOMPLETE',
      status: r.stage || 'new', stage: r.stage || 'new',
      date: r.lead_date || '', filedAt: r.created_at || '',
      profileId: r.profile_id || '',
      dot: r.dot || ''
    };
    if (r.clean_fit === 'confirmed') lead.cleanFit = 'confirmed';
    else if (r.clean_fit === 'not-accepted' || r.clean_fit === 'not_accepted') lead.cleanFit = 'not-accepted';
    return lead;
  }

  /* ---- app lead object -> row. Returns null when the lead has no stable
   * id (bankKey / key / id) — an id-less lead is never written. ---- */
  function leadToRow(l, ownerId) {
    if (!l) return null;
    var id = String(l.bankKey || l.key || l.id || '').trim();
    if (!id) return null;
    var contact = String(l.contact || '');
    var email = String(l.email || '');
    if (email && contact.indexOf(email) < 0) contact = contact ? contact + ' · ' + email : email;
    var heat = null;
    if (typeof l.score === 'number' && isFinite(l.score)) heat = Math.round(l.score);
    else if (typeof l.heat === 'number' && isFinite(l.heat)) heat = Math.round(l.heat);
    var stamp = String(l.temperature || '').toUpperCase();
    if (TEMPS.indexOf(stamp) < 0) stamp = String(l.heat || '').toUpperCase();
    if (TEMPS.indexOf(stamp) < 0) stamp = 'INCOMPLETE';
    var srcUrl = String(l.sourceUrl || l.source_url || '');
    return {
      id: id, owner_id: ownerId,
      name: String(l.name || '').slice(0, 300),
      type: String(l.type || '').slice(0, 200),
      source: String(l.source || '').slice(0, 500),
      source_url: /^https?:\/\//i.test(srcUrl) ? srcUrl.slice(0, 1000) : null,
      city: String(l.city || '').slice(0, 120),
      state: String(l.state || l.st || '').slice(0, 60),
      reason: String(l.reason || '').slice(0, 4000),
      why: txt(l.why), who: txt(l.who || l.contact),
      where_from: txt(l.whereFrom || l.where_from),
      moving_freight: txt(l.movingFreight || l.moving_freight),
      paying_good: txt(l.payingGood || l.paying_good),
      clean_fit: l.cleanFit === 'confirmed' ? 'confirmed'
        : (l.cleanFit === 'not-accepted' ? 'not-accepted' : txt(l.clean_fit, 200)),
      phone: txt(l.phone, 120), website: txt(l.website, 500),
      dot: txt(l.dot, 60),
      contact: contact ? contact.slice(0, 300) : null,
      heat: heat, temperature: stamp,
      stage: String(l.stage || l.status || 'new').slice(0, 60),
      profile_id: l.profileId || l.profile_id || null,
      lead_date: /^\d{4}-\d{2}-\d{2}/.test(String(l.date || '')) ? String(l.date).slice(0, 10) : null
    };
  }

  /* fetchLeads(client, userId) — the owner's whole bank, newest first. */
  function fetchLeads(client, userId) {
    if (!client) return Promise.resolve(notConnected('Leads Bank'));
    if (!userId) return Promise.resolve(notSignedIn('Leads Bank'));
    var sel;
    try { sel = client.from('leads').select('*').eq('owner_id', userId).order('lead_date', { ascending: false }); }
    catch (e) { return Promise.resolve(notConnected('Leads Bank')); }
    return Promise.resolve(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected('Leads Bank') : dbErr('Leads Bank read', r.error);
      var leads = ((r && r.data) || []).map(rowToLead);
      return { ok: true, leads: leads };
    }).catch(function (e) { return isMissingTable(e) ? notConnected('Leads Bank') : dbErr('Leads Bank read', e); });
  }

  /* upsertLead(client, userId, lead) — select-then-insert/update by id, so
   * it runs on the plain supabase-js surface (and the test mock) without an
   * upsert dialect. One lead, one record: an existing id is updated in
   * place, never duplicated. */
  function upsertLead(client, userId, lead) {
    if (!client) return Promise.resolve(notConnected('Leads Bank write'));
    if (!userId) return Promise.resolve(notSignedIn('Leads Bank write'));
    var row = leadToRow(lead, userId);
    if (!row) return Promise.resolve({ ok: false, error: 'no_id', message: 'That lead has no stable id (bankKey/key) — it was not written to the bank.' });
    var sel;
    try { sel = client.from('leads').select('id').eq('id', row.id); }
    catch (e) { return Promise.resolve(notConnected('Leads Bank write')); }
    return Promise.resolve(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected('Leads Bank write') : dbErr('Leads Bank write', r.error);
      var exists = !!(r && r.data && r.data.length);
      var op = exists
        ? client.from('leads').update(row).eq('id', row.id)
        : client.from('leads').insert(row);
      return Promise.resolve(op).then(function (w) {
        if (w && w.error) {
          /* Migration 0004 adds leads.dot. Until it runs, a write carrying
             dot fails on the unknown column — retry once without it so the
             rest of the record still lands. */
          if (row.dot && /dot/i.test(String(w.error.message || w.error.details || ''))) {
            var row2 = {}; for (var kk in row) if (kk !== 'dot') row2[kk] = row[kk];
            var op2 = exists ? client.from('leads').update(row2).eq('id', row.id) : client.from('leads').insert(row2);
            return Promise.resolve(op2).then(function (w2) {
              if (w2 && w2.error) return isMissingTable(w2.error) ? notConnected('Leads Bank write') : dbErr('Leads Bank write', w2.error);
              return { ok: true, id: row.id, created: !exists, dotPending: true };
            });
          }
          return isMissingTable(w.error) ? notConnected('Leads Bank write') : dbErr('Leads Bank write', w.error);
        }
        return { ok: true, id: row.id, created: !exists };
      });
    }).catch(function (e) { return isMissingTable(e) ? notConnected('Leads Bank write') : dbErr('Leads Bank write', e); });
  }

  /* importLeads(client, userId, records) — file a batch (AI qualification,
   * CRM import). Reports real counts: created vs already-on-file vs failed. */
  function importLeads(client, userId, records) {
    if (!client) return Promise.resolve(notConnected('Leads Bank filing'));
    if (!userId) return Promise.resolve(notSignedIn('Leads Bank filing'));
    var list = Array.isArray(records) ? records : [];
    var out = { ok: true, imported: 0, existing: 0, failed: 0 };
    var chain = Promise.resolve();
    list.forEach(function (rec) {
      chain = chain.then(function () {
        return upsertLead(client, userId, rec).then(function (r) {
          if (!r.ok) { out.failed++; out.message = r.message || out.message; }
          else if (r.created) out.imported++;
          else out.existing++;
        });
      });
    });
    return chain.then(function () {
      if (out.failed && !out.imported && !out.existing) out.ok = false;
      return out;
    });
  }

  var api = { fetchLeads: fetchLeads, upsertLead: upsertLead, importLeads: importLeads, rowToLead: rowToLead, leadToRow: leadToRow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---- browser glue: resolve client + signed-in user via FG_SUPABASE ---- */
  if (typeof window !== 'undefined') {
    function db() {
      return (window.FG_SUPABASE && window.FG_SUPABASE.configured()) ? window.FG_SUPABASE.client() : null;
    }
    function owner(c) {
      if (c.auth && typeof c.auth.getUser === 'function') {
        return c.auth.getUser().then(function (r) { return (r && r.data && r.data.user) || null; });
      }
      if (c.auth && typeof c.auth.getSession === 'function') {
        return c.auth.getSession().then(function (r) { return (r && r.data && r.data.session && r.data.session.user) || null; });
      }
      return Promise.resolve(null);
    }
    function withDb(what, fn) {
      var c = db(); if (!c) return Promise.resolve(notConnected(what));
      return owner(c).then(function (u) {
        if (!u) return notSignedIn(what);
        return fn(c, u.id);
      }).catch(function (e) { return dbErr(what, e); });
    }
    window.FG_LEADS = {
      load: function () { return withDb('Leads Bank', function (c, uid) { return fetchLeads(c, uid); }); },
      push: function (lead) { return withDb('Leads Bank write', function (c, uid) { return upsertLead(c, uid, lead); }); },
      file: function (records) { return withDb('Leads Bank filing', function (c, uid) { return importLeads(c, uid, records); }); },
      _rowToLead: rowToLead, _leadToRow: leadToRow
    };
  }
})();
