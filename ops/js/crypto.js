/* Proof Vault crypto — SHA-256, canonical JSON, AES-GCM.
 * Integrity only: a hash proves a record is unchanged, not that a claim is true.
 */
(function (root) {
  'use strict';

  function subtle() {
    var c = root.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || !c.subtle) throw new Error('WebCrypto is not available.');
    return c.subtle;
  }

  function getRandom(n) {
    var c = root.crypto || crypto;
    var a = new Uint8Array(n);
    c.getRandomValues(a);
    return a;
  }

  function canon(o) {
    if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
    if (o && typeof o === 'object') {
      return '{' + Object.keys(o).sort().map(function (k) {
        return JSON.stringify(k) + ':' + canon(o[k]);
      }).join(',') + '}';
    }
    return JSON.stringify(o === undefined ? null : o);
  }

  function toHex(buf) {
    var b = new Uint8Array(buf);
    var s = '';
    for (var i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
    return s;
  }

  function fromHex(hex) {
    var clean = String(hex || '').replace(/[^0-9a-f]/gi, '');
    var out = new Uint8Array(clean.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
    return out;
  }

  function b64(buf) {
    var b = new Uint8Array(buf);
    var s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    if (typeof btoa === 'function') return btoa(s);
    return Buffer.from(b).toString('base64');
  }

  function unb64(str) {
    if (typeof atob === 'function') {
      var s = atob(str);
      var out = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(str, 'base64'));
  }

  async function sha256Bytes(bytes) {
    var data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return toHex(await subtle().digest('SHA-256', data));
  }

  async function sha256Text(text) {
    return sha256Bytes(new TextEncoder().encode(String(text)));
  }

  async function digestOf(payload) {
    return sha256Text(canon(payload));
  }

  async function deriveKey(passphrase, saltBytes) {
    var base = await subtle().importKey(
      'raw',
      new TextEncoder().encode(String(passphrase)),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return subtle().deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 120000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptText(passphrase, plaintext) {
    if (!passphrase) throw new Error('A passphrase is required to encrypt.');
    var salt = getRandom(16);
    var iv = getRandom(12);
    var key = await deriveKey(passphrase, salt);
    var ct = await subtle().encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      new TextEncoder().encode(String(plaintext))
    );
    return { v: 1, alg: 'AES-GCM', kdf: 'PBKDF2-SHA-256', iter: 120000, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }

  async function decryptText(passphrase, blob) {
    if (!blob || !blob.ct) throw new Error('Nothing to decrypt.');
    var key = await deriveKey(passphrase, unb64(blob.salt));
    var pt = await subtle().decrypt(
      { name: 'AES-GCM', iv: unb64(blob.iv) },
      key,
      unb64(blob.ct)
    );
    return new TextDecoder().decode(pt);
  }

  async function chainHash(prev, payloadDigest, at, type, id) {
    return sha256Text([prev || 'GENESIS', payloadDigest, at, type, id].join('|'));
  }

  var api = {
    canon: canon,
    toHex: toHex,
    fromHex: fromHex,
    sha256Bytes: sha256Bytes,
    sha256Text: sha256Text,
    digestOf: digestOf,
    encryptText: encryptText,
    decryptText: decryptText,
    chainHash: chainHash
  };

  root.FGCrypto = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
