/* Freight Greatz — account state sync client (Supabase).
 *
 * The read/write path for the app's per-account state copy (the syncPayload
 * in greatz.html: profile, settings, lead overlays, vault records — with API
 * keys stripped by the payload builder, exactly as before). This replaces
 * the legacy /api/sync 'save' / 'load' actions, which only existed on the
 * old Vercel/Netlify serverless stack. On GitHub Pages those calls 404'd,
 * and the app surfaced the failure as the misleading banner "Sync failed:
 * the server did not accept the save."
 *
 * Storage: migration 0003 — public.app_state, one row per account
 * (owner_id = the Supabase Auth user), RLS owner-only. Results are shaped
 * like the old syncApi results ({ r:{ok,status}, j:{...} }) so the app's
 * existing syncPush / syncLoad / bootReconcile flow runs unchanged.
 *
 * Honesty rules:
 *   - Until migration 0003 has been run on the project, every call answers
 *     NOT CONNECTED with the exact step that lights it up. The app banner
 *     then says that — never "the server did not accept the save."
 *   - No session -> status 401 with a plain message, so the app's existing
 *     "sync stopped, sign in again" branch fires truthfully.
 *   - API keys are NOT synced through here: syncPayload strips them before
 *     this module ever sees the state. The old encrypted PIN key vault was
 *     a legacy-server feature and is not part of this build — keys stay on
 *     the device (see keys_save / keys_load handling in greatz.html).
 */
(function () {
  'use strict';

  var NC_MSG = 'Account sync is NOT CONNECTED yet — it lights up when migration 0003 (the app_state table) is run on the Supabase project: Supabase dashboard → SQL Editor → paste supabase/migrations/0003_app_state.sql → Run. Until then your work saves on this device only.';

  function isMissingTable(err) {
    var m = String((err && err.message) || err || '').toLowerCase();
    return m.indexOf('app_state') !== -1 && (m.indexOf('not found') !== -1 || m.indexOf('could not find') !== -1) ||
      m.indexOf('does not exist') !== -1 || m.indexOf('relation') !== -1 ||
      m.indexOf('unknown table') !== -1 || m.indexOf('42p01') !== -1 ||
      m.indexOf('pgrst205') !== -1;
  }
  function wrap(promise) {
    return Promise.resolve(promise).then(function (r) { return r; }, function (e) { return { error: e }; });
  }
  function fail(status, j) { return { r: { ok: false, status: status }, j: j }; }
  function notConnected() { return fail(0, { error: 'not_connected', message: NC_MSG }); }

  /* saveState(client, userId, state) — one row per account, newest wins. */
  function saveState(client, userId, state) {
    if (!client) return Promise.resolve(notConnected());
    if (!userId) return Promise.resolve(fail(401, { message: 'Your Supabase session ended — sign in again.' }));
    var row = { owner_id: userId, state: state, saved_at: new Date().toISOString() };
    var sel;
    try { sel = client.from('app_state').select('owner_id').eq('owner_id', userId); }
    catch (e) { return Promise.resolve(notConnected()); }
    return wrap(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected() : fail(0, { message: 'Sync save failed: ' + String(r.error.message || r.error).slice(0, 200) });
      var exists = !!(r && r.data && r.data.length);
      var op = exists
        ? client.from('app_state').update(row).eq('owner_id', userId)
        : client.from('app_state').insert(row);
      return wrap(op).then(function (w) {
        if (w && w.error) return isMissingTable(w.error) ? notConnected() : fail(0, { message: 'Sync save failed: ' + String(w.error.message || w.error).slice(0, 200) });
        return { r: { ok: true, status: 200 }, j: { savedAt: row.saved_at } };
      });
    });
  }

  /* loadState(client, userId) — the account's saved copy, or state:null. */
  function loadState(client, userId) {
    if (!client) return Promise.resolve(notConnected());
    if (!userId) return Promise.resolve(fail(401, { message: 'Your Supabase session ended — sign in again.' }));
    var sel;
    try { sel = client.from('app_state').select('state,saved_at').eq('owner_id', userId).maybeSingle(); }
    catch (e) { return Promise.resolve(notConnected()); }
    return wrap(sel).then(function (r) {
      if (r && r.error) return isMissingTable(r.error) ? notConnected() : fail(0, { message: 'Sync load failed: ' + String(r.error.message || r.error).slice(0, 200) });
      var row = (r && r.data) || null;
      return { r: { ok: true, status: 200 }, j: { state: row ? row.state : null, savedAt: row ? row.saved_at : null, hasState: !!row } };
    });
  }

  var api = { saveState: saveState, loadState: loadState };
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
    function withDb(fn) {
      var c = db(); if (!c) return Promise.resolve(notConnected());
      return owner(c).then(function (u) {
        if (!u) return fail(401, { message: 'Your Supabase session ended — sign in again.' });
        return fn(c, u.id);
      }).catch(function (e) {
        return isMissingTable(e) ? notConnected() : fail(0, { message: 'Sync failed: ' + String((e && e.message) || e).slice(0, 200) });
      });
    }
    window.FG_SYNC_SB = {
      save: function (state) { return withDb(function (c, uid) { return saveState(c, uid, state); }); },
      load: function () { return withDb(function (c, uid) { return loadState(c, uid); }); }
    };
  }
})();
