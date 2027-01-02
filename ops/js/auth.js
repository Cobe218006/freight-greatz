/* Local role lock: PIN hash, optional WebAuthn, session timeout, RBAC. */
(function (root) {
  'use strict';

  var LS_PIN = 'fg_ops_pin';
  var LS_SESSION = 'fg_ops_session';
  var TIMEOUT_MS = 15 * 60 * 1000;

  var CAN = {
    owner: ['command', 'loads', 'dispatch', 'trihaul', 'vault', 'compliance', 'finance', 'drivers', 'ai', 'settings', 'metrics', 'integrations', 'inbox'],
    dispatcher: ['loads', 'dispatch', 'trihaul', 'vault', 'compliance', 'drivers', 'ai', 'settings', 'inbox'],
    driver: ['inbox', 'vault', 'settings']
  };

  function cryptoApi() { return root.FGCrypto; }

  async function hashPin(pin, salt) {
    return cryptoApi().sha256Text(String(salt) + ':' + String(pin));
  }

  async function setPin(pin) {
    if (!pin || String(pin).length < 4) throw new Error('PIN must be at least 4 characters.');
    var salt = Math.random().toString(16).slice(2) + Date.now().toString(16);
    var hash = await hashPin(pin, salt);
    var rec = { salt: salt, hash: hash, setAt: new Date().toISOString() };
    localStorage.setItem(LS_PIN, JSON.stringify(rec));
    return { ok: true };
  }

  function hasPin() {
    try { return !!localStorage.getItem(LS_PIN); } catch (e) { return false; }
  }

  async function checkPin(pin) {
    var raw = localStorage.getItem(LS_PIN);
    if (!raw) return false;
    var rec = JSON.parse(raw);
    var hash = await hashPin(pin, rec.salt);
    return hash === rec.hash;
  }

  function startSession(role) {
    var sess = { role: role || 'owner', startedAt: Date.now(), lastAt: Date.now() };
    sessionStorage.setItem(LS_SESSION, JSON.stringify(sess));
    return sess;
  }

  function touch() {
    var sess = current();
    if (!sess) return null;
    sess.lastAt = Date.now();
    sessionStorage.setItem(LS_SESSION, JSON.stringify(sess));
    return sess;
  }

  function current() {
    try {
      var raw = sessionStorage.getItem(LS_SESSION);
      if (!raw) return null;
      var sess = JSON.parse(raw);
      if (Date.now() - sess.lastAt > TIMEOUT_MS) {
        sessionStorage.removeItem(LS_SESSION);
        return null;
      }
      return sess;
    } catch (e) {
      return null;
    }
  }

  function lock() {
    try { sessionStorage.removeItem(LS_SESSION); } catch (e) {}
  }

  function can(role, tab) {
    return (CAN[role] || []).indexOf(tab) >= 0;
  }

  function webauthnAvailable() {
    return typeof navigator !== 'undefined' && !!navigator.credentials && !!window.PublicKeyCredential;
  }

  async function registerPasskey(userName) {
    if (!webauthnAvailable()) return { ok: false, status: 'UNAVAILABLE', message: 'This browser does not support passkeys.' };
    var cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: (root.FG_BRAND && FG_BRAND.name) || 'Freight Greatz' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: userName || 'owner', displayName: userName || 'owner' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        timeout: 60000,
        authenticatorSelection: { userVerification: 'preferred' }
      }
    });
    localStorage.setItem('fg_ops_passkey', cred.id);
    return { ok: true, id: cred.id };
  }

  async function unlockPasskey() {
    if (!webauthnAvailable()) return { ok: false, status: 'UNAVAILABLE', message: 'This browser does not support passkeys.' };
    var id = localStorage.getItem('fg_ops_passkey');
    if (!id) return { ok: false, status: 'NOT_REGISTERED', message: 'No passkey is registered on this device.' };
    await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        timeout: 60000,
        userVerification: 'preferred'
      }
    });
    return { ok: true };
  }

  var api = {
    CAN: CAN,
    TIMEOUT_MS: TIMEOUT_MS,
    setPin: setPin,
    hasPin: hasPin,
    checkPin: checkPin,
    startSession: startSession,
    touch: touch,
    current: current,
    lock: lock,
    can: can,
    webauthnAvailable: webauthnAvailable,
    registerPasskey: registerPasskey,
    unlockPasskey: unlockPasskey
  };
  root.FGAuth = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
