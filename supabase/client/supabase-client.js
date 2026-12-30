/* Freight Greatz — Supabase client + Auth wiring.
 *
 * CONFIG RESOLUTION (owner's order, 2026-12-30): the app ships with the
 * freight-greatz project's PUBLISHABLE key baked in as the default config
 * below, so a fresh device goes straight to the sign-in gate — there is
 * no "connect this device" step in front of a user. Publishable keys are
 * public by design (Supabase's own dashboard: "Publishable keys can be
 * safely shared publicly"); every table is RLS-gated, so the key alone
 * grants nothing beyond what the policies allow. The SECRET key is
 * never in this app or this repo — server-side access stays server-side.
 *
 * A per-device override still wins: a config saved in Profile → device
 * setup is kept in localStorage on THAT device only (key
 * `fg_supabase_cfg`, JSON {url, anonKey}) and takes precedence over the
 * baked defaults, so the project can be changed per device without a
 * rebuild. Removing the device config falls back to the baked defaults.
 * The only way a function returns { ok: false, error: 'not_connected' }
 * now is if the supabase-js library itself failed to load — no config
 * state on the device can produce it.
 *
 * HOW IT LOADS (wired into greatz.html):
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
 *   <script src="supabase/client/supabase-client.js"></script>
 *   <script src="supabase/client/vault-supabase.js"></script>
 */
(function () {
  'use strict';

  // ==== BAKED DEFAULTS — the freight-greatz project (publishable key) ====
  var SUPABASE_URL = 'https://mreyqjiurvunmzynyjtf.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_PlY52CuS8kOHLnc6rS71rA_Wi5njxQV';
  // =======================================================================

  var LS_CFG = 'fg_supabase_cfg';

  // Runtime per-device override: localStorage fg_supabase_cfg =
  // {"url": "https://<ref>.supabase.co", "anonKey": "..."}.
  // Takes precedence over the baked defaults above; absent or incomplete
  // values fall back to the baked defaults.
  function deviceConfig() {
    try {
      var raw = localStorage.getItem(LS_CFG);
      if (!raw) return null;
      var j = JSON.parse(raw);
      if (j && typeof j.url === 'string' && typeof j.anonKey === 'string' &&
          j.url && j.anonKey) {
        return { url: j.url.replace(/\/+$/, ''), anonKey: j.anonKey, source: 'device' };
      }
    } catch (e) {}
    return null;
  }
  function getConfig() {
    var d = deviceConfig();
    if (d) return d;
    return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, source: 'baked' };
  }
  function saveDeviceConfig(url, anonKey) {
    url = String(url || '').trim().replace(/\/+$/, '');
    anonKey = String(anonKey || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return { ok: false, error: 'bad_url', message: 'Enter the project URL like https://<project-ref>.supabase.co' };
    if (!anonKey) return { ok: false, error: 'bad_key', message: 'Enter the anon (public) key for the project.' };
    try { localStorage.setItem(LS_CFG, JSON.stringify({ url: url, anonKey: anonKey })); }
    catch (e) { return { ok: false, error: 'storage', message: 'This device could not save the setting.' }; }
    _client = null;
    return { ok: true };
  }
  function clearDeviceConfig() {
    try { localStorage.removeItem(LS_CFG); } catch (e) {}
    _client = null;
    return { ok: true };
  }

  function configured() {
    var cfg = getConfig();
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url) &&
           !!cfg.anonKey &&
           typeof window !== 'undefined' && !!window.supabase;
  }

  var _client = null;
  function client() {
    if (!configured()) return null;
    if (!_client) { var cfg = getConfig(); _client = window.supabase.createClient(cfg.url, cfg.anonKey); }
    return _client;
  }

  function notConnected(what) {
    return Promise.resolve({ ok: false, error: 'not_connected', message: what + ' is NOT CONNECTED: the Supabase library could not be started on this device (the project config is built into the app — check the connection and reload).' });
  }

  /* ---- Auth: the front-gate design, mapped onto Supabase Auth ----------
   * The existing design stands in front of the app: account email + PIN,
   * then a two-step (passkey / WebAuthn, or TOTP). On Supabase:
   *   - The account itself is a Supabase Auth user (email + password). The
   *     gate passes the credential the owner created the account with;
   *     the app PIN that opens the on-device key vault is a separate
   *     secret and is never stored here.
   *   - TOTP two-step maps to Supabase Auth MFA (auth.mfa.* below).
   *   - Passkey (WebAuthn) is part of the gate design; Supabase-side
   *     passkey support is wired in a later step — fgPasskeyStatus() says
   *     so honestly instead of pretending.
   *   - Sessions live in Supabase Auth (replacing the suspended Blob
   *     session store). getSession() is the front's source of truth.
   */

  function fgSignUp(email, password) {
    var c = client(); if (!c) return notConnected('Sign-up');
    return c.auth.signUp({ email: email, password: password })
      .then(function (r) { return r.error ? { ok: false, error: 'auth', message: String(r.error.message || r.error) } : { ok: true, user: r.data.user, session: r.data.session }; });
  }

  function fgSignIn(email, password) {
    var c = client(); if (!c) return notConnected('Sign-in');
    return c.auth.signInWithPassword({ email: email, password: password })
      .then(function (r) { return r.error ? { ok: false, error: 'auth', message: String(r.error.message || r.error) } : { ok: true, user: r.data.user, session: r.data.session }; });
  }

  function fgSignOut() {
    var c = client(); if (!c) return notConnected('Sign-out');
    return c.auth.signOut().then(function (r) { return r.error ? { ok: false, error: 'auth', message: String(r.error.message || r.error) } : { ok: true }; });
  }

  function fgGetSession() {
    var c = client(); if (!c) return notConnected('Session check');
    return c.auth.getSession().then(function (r) { return { ok: true, session: r.data.session || null, user: (r.data.session && r.data.session.user) || null }; });
  }

  // TOTP two-step (Supabase Auth MFA) — enroll returns the QR/secret data the
  // setup screen shows; the secret itself is handled by Supabase, never here.
  function fgTotpEnroll() {
    var c = client(); if (!c) return notConnected('Two-step setup');
    return c.auth.mfa.enroll({ factorType: 'totp' })
      .then(function (r) { return r.error ? { ok: false, error: 'mfa', message: String(r.error.message || r.error) } : { ok: true, factorId: r.data.id, qrCode: r.data.totp.qr_code, secret: r.data.totp.secret }; });
  }

  function fgTotpChallengeAndVerify(factorId, code) {
    var c = client(); if (!c) return notConnected('Two-step verification');
    return c.auth.mfa.challenge({ factorId: factorId })
      .then(function (r) {
        if (r.error) return { ok: false, error: 'mfa', message: String(r.error.message || r.error) };
        return c.auth.mfa.verify({ factorId: factorId, challengeId: r.data.id, code: String(code) })
          .then(function (v) { return v.error ? { ok: false, error: 'mfa', message: String(v.error.message || v.error) } : { ok: true }; });
      });
  }

  function fgPasskeyStatus() {
    // Honest stub: the gate design includes a passkey step; its Supabase
    // wiring is part of a later auth step and is not implemented here.
    return Promise.resolve({ ok: false, error: 'not_implemented', message: 'Passkey step is in the gate design but NOT WIRED to Supabase in this build yet.' });
  }

  window.FG_SUPABASE = {
    configured: configured,
    client: client,
    getConfig: getConfig,
    saveDeviceConfig: saveDeviceConfig,
    clearDeviceConfig: clearDeviceConfig,
    signUp: fgSignUp,
    signIn: fgSignIn,
    signOut: fgSignOut,
    getSession: fgGetSession,
    totpEnroll: fgTotpEnroll,
    totpChallengeAndVerify: fgTotpChallengeAndVerify,
    passkeyStatus: fgPasskeyStatus
  };
})();
