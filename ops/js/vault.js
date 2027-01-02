/* Proof Vault — append-only hash-chained records. */
(function (root) {
  'use strict';

  var TYPES = ['bol', 'pod', 'rate_con', 'insurance', 'signature', 'photo', 'doc', 'compliance', 'ai'];

  function rid(prefix) {
    var c = root.crypto || crypto;
    var a = new Uint8Array(6);
    c.getRandomValues(a);
    var s = '';
    for (var i = 0; i < a.length; i++) s += a[i].toString(16).padStart(2, '0');
    return prefix + '-' + s;
  }

  function create(opts) {
    var store = opts.store;
    var cryptoApi = opts.cryptoApi || root.FGCrypto;
    var sensitiveFields = opts.sensitiveFields || ['recipientPhone', 'licenseNumber', 'policyNumber', 'signatureData', 'notesPrivate'];

    async function lastAudit() {
      var rows = await store.all('audit');
      rows.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)) || String(a.id).localeCompare(String(b.id)); });
      return rows.length ? rows[rows.length - 1] : null;
    }

    async function appendAudit(event) {
      var prev = await lastAudit();
      var at = event.at || new Date().toISOString();
      var id = event.id || rid('AUD');
      var payload = {
        id: id,
        at: at,
        actor: event.actor || 'system',
        role: event.role || 'owner',
        action: event.action,
        ref: event.ref || null,
        detail: event.detail || null
      };
      var digest = await cryptoApi.digestOf(payload);
      var prevHash = prev ? prev.chainHash : 'GENESIS';
      var chain = await cryptoApi.chainHash(prevHash, digest, at, 'audit', id);
      var row = Object.assign({}, payload, { digest: digest, prevHash: prevHash, chainHash: chain });
      await store.put('audit', id, row);
      return row;
    }

    async function seal(input) {
      var type = input.type;
      if (TYPES.indexOf(type) < 0) throw new Error('Unknown vault record type.');
      var at = input.at || new Date().toISOString();
      var id = input.id || rid(type.toUpperCase());
      var publicPayload = Object.assign({}, input.publicPayload || {});
      var sensitive = Object.assign({}, input.sensitive || {});
      var encrypted = null;
      if (Object.keys(sensitive).length) {
        if (!input.passphrase) throw new Error('Sensitive fields need the owner passphrase.');
        encrypted = await cryptoApi.encryptText(input.passphrase, cryptoApi.canon(sensitive));
      }
      var version = input.version || 1;
      var supersedes = input.supersedes || null;
      var hashInput = {
        id: id,
        type: type,
        loadId: input.loadId || null,
        at: at,
        actor: input.actor || 'owner',
        publicPayload: publicPayload,
        encrypted: encrypted,
        fileHashes: input.fileHashes || []
      };
      if (version !== 1 || supersedes) {
        hashInput.version = version;
        hashInput.supersedes = supersedes;
      }
      var digest = await cryptoApi.digestOf(hashInput);
      var prev = await lastRecord();
      var prevHash = prev ? prev.chainHash : 'GENESIS';
      var chain = await cryptoApi.chainHash(prevHash, digest, at, type, id);
      var rec = {
        id: id,
        type: type,
        loadId: input.loadId || null,
        at: at,
        actor: input.actor || 'owner',
        role: input.role || 'owner',
        publicPayload: publicPayload,
        encrypted: encrypted,
        fileHashes: input.fileHashes || [],
        digest: digest,
        prevHash: prevHash,
        chainHash: chain,
        state: 'SEALED',
        version: version,
        supersedes: supersedes,
        retention: input.retention || 'keep-7y',
        worm: true,
        anchored: false,
        mintedOnChain: false
      };
      await store.put('vault', id, rec);
      await appendAudit({
        actor: rec.actor,
        role: rec.role,
        action: 'vault.seal',
        ref: id,
        detail: { type: type, loadId: rec.loadId, digest: digest }
      });
      return rec;
    }

    async function lastRecord() {
      var rows = await store.all('vault');
      rows.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)) || String(a.id).localeCompare(String(b.id)); });
      return rows.length ? rows[rows.length - 1] : null;
    }

    async function verifyRecord(rec) {
      if (!rec) return { ok: false, reason: 'No record.' };
      var hashInput = {
        id: rec.id,
        type: rec.type,
        loadId: rec.loadId || null,
        at: rec.at,
        actor: rec.actor,
        publicPayload: rec.publicPayload || {},
        encrypted: rec.encrypted || null,
        fileHashes: rec.fileHashes || []
      };
      if ((rec.version && rec.version !== 1) || rec.supersedes) {
        hashInput.version = rec.version || 1;
        hashInput.supersedes = rec.supersedes || null;
      }
      var digest = await cryptoApi.digestOf(hashInput);
      var chain = await cryptoApi.chainHash(rec.prevHash || 'GENESIS', digest, rec.at, rec.type, rec.id);
      return {
        ok: digest === rec.digest && chain === rec.chainHash,
        digestMatch: digest === rec.digest,
        chainMatch: chain === rec.chainHash,
        recomputedDigest: digest,
        recomputedChain: chain,
        honesty: 'A matching hash proves this record is unchanged. It does not prove the underlying claim is true. NOT ANCHORED.'
      };
    }

    async function verifyChain() {
      var rows = await store.all('vault');
      rows.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)) || String(a.id).localeCompare(String(b.id)); });
      var prev = 'GENESIS';
      var results = [];
      for (var i = 0; i < rows.length; i++) {
        var v = await verifyRecord(rows[i]);
        var link = rows[i].prevHash === prev;
        results.push({ id: rows[i].id, ok: v.ok && link, digestMatch: v.digestMatch, chainMatch: v.chainMatch, prevMatch: link });
        prev = rows[i].chainHash;
      }
      return { ok: results.every(function (r) { return r.ok; }), count: results.length, results: results };
    }

    async function verifyAudit() {
      var rows = await store.all('audit');
      rows.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)) || String(a.id).localeCompare(String(b.id)); });
      var prev = 'GENESIS';
      for (var i = 0; i < rows.length; i++) {
        var payload = { id: rows[i].id, at: rows[i].at, actor: rows[i].actor, role: rows[i].role, action: rows[i].action, ref: rows[i].ref, detail: rows[i].detail };
        var digest = await cryptoApi.digestOf(payload);
        var chain = await cryptoApi.chainHash(rows[i].prevHash, digest, rows[i].at, 'audit', rows[i].id);
        if (rows[i].prevHash !== prev || digest !== rows[i].digest || chain !== rows[i].chainHash) {
          return { ok: false, at: rows[i].id };
        }
        prev = rows[i].chainHash;
      }
      return { ok: true, count: rows.length };
    }

    async function openSensitive(rec, passphrase) {
      if (!rec || !rec.encrypted) return null;
      var text = await cryptoApi.decryptText(passphrase, rec.encrypted);
      return JSON.parse(text);
    }

    async function correct(originalId, input) {
      var original = await store.get('vault', originalId);
      if (!original) throw new Error('Original record not found. Corrections never overwrite a sealed record.');
      var next = Object.assign({}, input, {
        type: input.type || original.type,
        loadId: input.loadId || original.loadId,
        version: (original.version || 1) + 1,
        supersedes: original.id
      });
      var rec = await seal(next);
      await store.put('corrections', rec.id, {
        id: rec.id,
        originalId: original.id,
        version: rec.version,
        at: rec.at,
        reason: input.reason || ''
      });
      await appendAudit({
        actor: input.actor || 'owner',
        role: input.role || 'owner',
        action: 'vault.correct',
        ref: rec.id,
        detail: { supersedes: original.id, reason: input.reason || '' }
      });
      return rec;
    }

    async function refuseDelete(id) {
      await appendAudit({
        actor: 'system',
        role: 'owner',
        action: 'vault.delete_refused',
        ref: id,
        detail: { reason: 'WORM: sealed records are append-only. File a correction instead.' }
      });
      return { ok: false, error: 'worm', message: 'Sealed records cannot be deleted. File a correction that links to the original.' };
    }

    async function reencryptAll(oldPass, newPass) {
      if (!oldPass || !newPass) throw new Error('Both the current and new passphrase are required.');
      var rows = await store.all('vault');
      var changed = 0;
      for (var i = 0; i < rows.length; i++) {
        var rec = rows[i];
        if (!rec.encrypted) continue;
        var plain = await openSensitive(rec, oldPass);
        var encrypted = await cryptoApi.encryptText(newPass, cryptoApi.canon(plain));
        var correction = await correct(rec.id, {
          type: rec.type,
          loadId: rec.loadId,
          actor: 'owner',
          role: 'owner',
          passphrase: newPass,
          publicPayload: rec.publicPayload,
          sensitive: plain,
          fileHashes: rec.fileHashes,
          reason: 'Passphrase change re-encryption'
        });
        changed++;
        void encrypted;
        void correction;
      }
      await appendAudit({ actor: 'owner', role: 'owner', action: 'vault.reencrypt', ref: null, detail: { changed: changed } });
      return { ok: true, changed: changed };
    }

    async function evidencePack(loadId) {
      var records = (await store.all('vault')).filter(function (r) { return !loadId || r.loadId === loadId; });
      var audit = await store.all('audit');
      var chain = await verifyChain();
      var auditCheck = await verifyAudit();
      return {
        kind: 'freight-greatz-evidence-pack',
        exportedAt: new Date().toISOString(),
        loadId: loadId || null,
        honesty: 'Hashes prove integrity only. Records are NOT ANCHORED and NOT MINTED ON-CHAIN.',
        chain: chain,
        audit: auditCheck,
        records: records,
        auditLog: audit
      };
    }

    return {
      TYPES: TYPES,
      seal: seal,
      correct: correct,
      refuseDelete: refuseDelete,
      reencryptAll: reencryptAll,
      verifyRecord: verifyRecord,
      verifyChain: verifyChain,
      verifyAudit: verifyAudit,
      openSensitive: openSensitive,
      evidencePack: evidencePack,
      appendAudit: appendAudit,
      sensitiveFields: sensitiveFields
    };
  }

  var api = { create: create, TYPES: TYPES };
  root.FGVault = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
