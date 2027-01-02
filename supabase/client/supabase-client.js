/* Freight Greatz — Supabase client + Auth wiring.
 *
 * CONFIG RESOLUTION (2027-01-02 secrets pass):
 * No project URL or publishable key is baked into this committed file.
 * Resolution order:
 *   1. Per-device override in localStorage `fg_supabase_cfg`
 *      JSON {url, anonKey}, saved from Profile or the gate card.
 *   2. `window.FG_RUNTIME.get()` values, if the owner saved them in
 *      ops Settings (`fg_runtime_cfg`) or a local uncommitted runtime file.
 *   3. Empty placeholders → configured() is false and every helper
 *      returns not_connected. Nothing pretends to be connected.
 *
 * The publishable key is public by design and RLS-gated, but it is still
 * a credential. It is no longer committed. See docs/SECRETS-TO-ROTATE.md.
 * The SECRET / service-role key is never in this app or this repo.
 *
 * HOW IT LOADS (wired into greatz.html):
 *   <script src="config/runtime.js"></script>
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
 *   <script src="supabase/client/supabase-client.js"></script>
 *   <script src="supabase/client/vault-supabase.js"></script>
 */
(function () {
  'use strict';

  // ==== PLACEHOLDERS — fill per device or via FG_RUNTIME, never commit values ====
  var SUPABASE_URL = '';
  var SUPABASE_ANON_KEY = '';
  // =======================================================================

  var LS_CFG = 'fg_supabase_cfg';

  function runtimeConfig() {
    try {
      if (typeof window !== 'undefined' && window.FG_RUNTIME && typeof FG_RUNTIME.get === 'function') {
        var r = FG_RUNTIME.get();
        if (r && r.supabaseUrl && r.supabaseAnonKey) {
          return { url: String(r.supabaseUrl).replace(/\/+$/, ''), anonKey: String(r.supabaseAnonKey), source: 'runtime' };
        }
      }
    } catch (e) {}
    return null;
  }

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
    var r = runtimeConfig();
    if (r) return r;
    return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, source: 'placeholder' };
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
    return Promise.resolve({ ok: false, error: 'not_connected', message: what + ' is NOT CONNECTED: this device has no Supabase project URL and publishable key saved. Enter them in Profile or on the gate card. Phase 1 ops works offline without Supabase.' });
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
