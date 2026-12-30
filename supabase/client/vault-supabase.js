/* Freight Greatz — Proof Vault transport, Supabase edition.
 *
 * Implements the SAME action surface and semantics as the v2 server handler
 * (lib/vault.js): health, ensure, get, list, link, seal, verify, recompute —
 * against the migration-0001 tables (vault_profiles, vault_records,
 * vault_events; leads is written by the CRM/backfill paths, not here).
 *
 * Semantics preserved from v2, exactly:
 *   - canonical-JSON (sorted keys, recursive) SHA-256 digests;
 *   - profile digest input = {id, kind, displayName, source, externalIds,
 *     records:[{id,type,digest,state}], verification, prevDigest};
 *   - refreshDigest moves digest -> prevDigest before recomputing (the local
 *     hash chain — a chain of integrity hashes, NOT a blockchain);
 *   - states are PROSPECT / NOT_ANCHORED / FAIL, derived by deriveState();
 *     ANCHORED is never issued; mintedOnChain is always false;
 *   - ensure is idempotent by greatzLeadId / loadIds / invoiceIds / podIds;
 *   - a digest proves INTEGRITY ONLY — never truth, legality, ownership,
 *     identity, or enforceability. FAIL is data and stays visible.
 *
 * The project config is baked into supabase-client.js (publishable key,
 * public by design, RLS-gated), so FG_SUPABASE.configured() is true on
 * any device once the library loads; a per-device saved config overrides
 * it. Only if the library itself fails to load does every action resolve
 * to the honest not_connected result, with nothing read or written
 * anywhere. The on-device model in modules/vault-client.js remains the
 * working fallback, exactly as in v2.
 *
 * Row mapping (migration 0001): vault_profiles columns are the v2 profile
 * fields in snake_case (display_name, external_ids, anchor_*, verification,
 * crm, integrity_fail, audit); vault_records rows are the v2 records
 * (payload stored whole, as digested); vault_events rows are the v2 doc
 * events (actor, action, profile_id, digest). owner_id is the signed-in
 * Supabase Auth user; RLS (owner_id = auth.uid()) enforces isolation.
 */
(function () {
  'use strict';

  var MAX_PROFILES = 2000, MAX_RECORDS = 200, MAX_EVENTS = 1000;
  var RECORD_TYPES = ['credential', 'insurance', 'claim', 'invoice', 'payment', 'contract', 'pod', 'form', 'document'];
  var VERIFY_FIELDS = ['identity', 'insurance', 'authority'];
  var VERIFY_VALUES = ['SUBMITTED', 'VERIFIED', 'FAILED', 'UNVERIFIED'];

  // ---------- canonical JSON + SHA-256 (same rules as lib/vault.js) ----------
  function canon(o) {
    if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
    if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(o[k]); }).join(',') + '}';
    return JSON.stringify(o === undefined ? null : o);
  }
  function digestOf(payload) {
    var bytes = new TextEncoder().encode(canon(payload));
    return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function profileDigestInput(p) {
    return {
      id: p.id, kind: p.kind, displayName: p.displayName, source: p.source,
      externalIds: p.externalIds,
      records: p.records.map(function (r) { return { id: r.id, type: r.type, digest: r.digest, state: r.state }; }),
      verification: p.verification, prevDigest: p.anchor.prevDigest
    };
  }
  function deriveState(p) {
    if (p.integrityFail) return 'FAIL';
    var vs = Object.keys(p.verification || {}).map(function (k) { return p.verification[k]; });
    if (vs.indexOf('FAILED') !== -1) return 'FAIL';
    if (p.kind === 'lead' && (!p.records.length) && (!p.crm || !p.crm.stage || p.crm.stage === 'new')) return 'PROSPECT';
    return 'NOT_ANCHORED';
  }

  // ---------- small helpers (v2 mirrors) ----------
  function nowIso() { return new Date().toISOString(); }
  function rid(p) {
    try {
      var b = new Uint8Array(6); crypto.getRandomValues(b);
      return p + Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    } catch (e) {
      return p + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
    }
  }
  function notConnected(action) {
    return Promise.resolve({ ok: false, error: 'not_connected', action: action, message: 'Vault server layer is NOT CONNECTED (Supabase). Profiles remain on-device; nothing was written.' });
  }
  function notSignedIn(action) {
    return { ok: false, error: 'not_signed_in', action: action, message: 'No signed-in Supabase user on this device. Sign in first; nothing was written.' };
  }
  function dbErr(action, e) {
    return { ok: false, error: 'db', action: action, message: String((e && e.message) || e).slice(0, 200) };
  }
  function db() {
    return (typeof window !== 'undefined' && window.FG_SUPABASE && window.FG_SUPABASE.configured()) ? window.FG_SUPABASE.client() : null;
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
  // Run fn(c, user) when connected + signed in; otherwise the honest result.
  function withDb(action, fn) {
    var c = db(); if (!c) return notConnected(action);
    return owner(c).then(function (u) {
      if (!u) return notSignedIn(action);
      return fn(c, u);
    }).catch(function (e) { return dbErr(action, e); });
  }

  // ---------- row <-> profile mapping ----------
  function recordFromRow(r) {
    return {
      id: r.id, type: r.type, digest: r.digest, state: r.state,
      fileId: r.file_id == null ? null : r.file_id,
      meta: r.meta || {}, payload: r.payload,
      at: (r.payload && r.payload.at) || r.created_at
    };
  }
  function profileFromRow(row, records) {
    return {
      id: row.id, kind: row.kind, displayName: row.display_name, source: row.source,
      externalIds: row.external_ids || { greatzLeadId: null, loadIds: [], invoiceIds: [], podIds: [] },
      anchor: {
        state: row.anchor_state, algorithm: row.anchor_algorithm || 'SHA-256',
        digest: row.anchor_digest, prevDigest: row.anchor_prev_digest,
        computedAt: row.anchor_computed_at, mintedOnChain: false,
        chainRef: row.chain_ref == null ? null : row.chain_ref
      },
      verification: row.verification || { identity: 'UNVERIFIED', insurance: 'UNVERIFIED', authority: 'UNVERIFIED' },
      records: records || [],
      crm: row.crm || { stage: 'new', owner: '', updatedAt: null },
      audit: row.audit || [], integrityFail: !!row.integrity_fail,
      createdAt: row.created_at, updatedAt: row.updated_at
    };
  }
  function profileToRow(p, ownerId) {
    return {
      id: p.id, owner_id: ownerId, kind: p.kind, display_name: p.displayName, source: p.source,
      external_ids: p.externalIds,
      anchor_state: p.anchor.state, anchor_algorithm: 'SHA-256',
      anchor_digest: p.anchor.digest, anchor_prev_digest: p.anchor.prevDigest,
      anchor_computed_at: p.anchor.computedAt, minted_on_chain: false, chain_ref: null,
      verification: p.verification, crm: p.crm, integrity_fail: !!p.integrityFail,
      audit: p.audit || [], created_at: p.createdAt, updated_at: p.updatedAt
    };
  }
  function recordToRow(r, p, ownerId) {
    return {
      id: r.id, owner_id: ownerId, profile_id: p.id, type: r.type, digest: r.digest,
      state: r.state, file_id: r.fileId == null ? null : r.fileId,
      file_digest: (r.payload && r.payload.fileDigest) || null,
      meta: r.meta || {}, payload: r.payload, created_at: r.at
    };
  }

  // ---------- store access ----------
  function fetchRecords(c, profileId) {
    return c.from('vault_records').select('*').eq('profile_id', profileId).order('created_at', { ascending: true })
      .then(function (r) { if (r.error) throw r.error; return (r.data || []).map(recordFromRow); });
  }
  function fetchProfileFull(c, row) {
    return fetchRecords(c, row.id).then(function (records) { return profileFromRow(row, records); });
  }
  function fetchAllProfiles(c, ownerId) {
    return c.from('vault_profiles').select('*').eq('owner_id', ownerId)
      .then(function (r) {
        if (r.error) throw r.error;
        var rows = r.data || [];
        return Promise.all(rows.map(function (row) { return fetchProfileFull(c, row); }));
      });
  }
  function findByExternal(profiles, externalIds) {
    if (externalIds.greatzLeadId) { var f = profiles.filter(function (p) { return p.externalIds.greatzLeadId === externalIds.greatzLeadId; })[0]; if (f) return f; }
    var keys = ['loadIds', 'invoiceIds', 'podIds'];
    for (var i = 0; i < keys.length; i++) {
      var vals = externalIds[keys[i]] || [];
      for (var j = 0; j < vals.length; j++) {
        var g = profiles.filter(function (p) { return (p.externalIds[keys[i]] || []).indexOf(vals[j]) !== -1; })[0];
        if (g) return g;
      }
    }
    return null;
  }
  function findProfile(c, ownerId, args) {
    return fetchAllProfiles(c, ownerId).then(function (all) {
      if (args.id) { var byId = all.filter(function (p) { return p.id === String(args.id); })[0]; if (byId) return byId; }
      if (args.greatzLeadId) return findByExternal(all, { greatzLeadId: String(args.greatzLeadId) });
      if (args.externalIds) return findByExternal(all, args.externalIds);
      return null;
    });
  }
  function logEvent(c, ownerId, actor, action, p, digest) {
    if (p) {
      p.audit = p.audit || [];
      p.audit.push({ ts: nowIso(), actor: actor || '', action: action, digest: p.anchor.digest });
      if (p.audit.length > 200) p.audit = p.audit.slice(-200);
    }
    return c.from('vault_events').insert({
      owner_id: ownerId, ts: nowIso(), actor: actor || '', action: action,
      profile_id: p ? p.id : null, digest: digest || (p ? p.anchor.digest : null)
    }).then(function (r) { if (r.error) throw r.error; });
  }
  function saveProfileRow(c, p, ownerId) {
    return c.from('vault_profiles').update(profileToRow(p, ownerId)).eq('id', p.id)
      .then(function (r) { if (r.error) throw r.error; });
  }
  function refreshDigest(p) {
    p.anchor.prevDigest = p.anchor.digest || null;
    return digestOf(profileDigestInput(p)).then(function (d) {
      p.anchor.digest = d; p.anchor.computedAt = nowIso();
    });
  }
  function newProfile(kind, displayName, source, externalIds, crmStage) {
    var t = nowIso();
    var p = {
      id: rid('prf_'), kind: kind || 'business', displayName: String(displayName || '').slice(0, 200),
      source: source || 'manual',
      externalIds: Object.assign({ greatzLeadId: null, loadIds: [], invoiceIds: [], podIds: [] }, externalIds || {}),
      anchor: { state: 'PROSPECT', algorithm: 'SHA-256', digest: null, prevDigest: null, computedAt: t, mintedOnChain: false, chainRef: null },
      verification: { identity: 'UNVERIFIED', insurance: 'UNVERIFIED', authority: 'UNVERIFIED' },
      records: [], crm: { stage: crmStage || 'new', owner: '', updatedAt: t },
      audit: [], integrityFail: false, createdAt: t, updatedAt: t
    };
    return digestOf(profileDigestInput(p)).then(function (d) {
      p.anchor.digest = d; p.anchor.state = deriveState(p); return p;
    });
  }

  // ---------- actions (v2 handler semantics, minus its /api auth layer —
  // ---------- Supabase Auth + RLS is the auth layer here) ----------

  function health() {
    var c = db(); if (!c) return Promise.resolve({ ok: true, service: 'proof-vault', storage: 'not_connected', algorithm: 'SHA-256', mintedOnChain: false, labels: ['PROSPECT', 'NOT_ANCHORED', 'FAIL', 'NOT MINTED ON-CHAIN'] });
    return c.from('vault_profiles').select('id', { count: 'exact', head: true })
      .then(function (r) { return { ok: !r.error, service: 'proof-vault', storage: r.error ? 'not_connected' : 'connected', algorithm: 'SHA-256', mintedOnChain: false, labels: ['PROSPECT', 'NOT_ANCHORED', 'FAIL', 'NOT MINTED ON-CHAIN'] }; });
  }

  function ensure(args) {
    args = args || {};
    return withDb('ensure', function (c, user) {
      var externalIds = (args.externalIds && typeof args.externalIds === 'object') ? args.externalIds : {};
      if (args.greatzLeadId && !externalIds.greatzLeadId) externalIds.greatzLeadId = String(args.greatzLeadId);
      return fetchAllProfiles(c, user.id).then(function (all) {
        var p = findByExternal(all, externalIds);
        if (p) {
          // idempotent: merge new external ids / stage, never duplicate (v2)
          ['loadIds', 'invoiceIds', 'podIds'].forEach(function (k) {
            (externalIds[k] || []).forEach(function (v) { if (p.externalIds[k].indexOf(v) === -1) p.externalIds[k].push(v); });
          });
          if (externalIds.greatzLeadId && !p.externalIds.greatzLeadId) p.externalIds.greatzLeadId = externalIds.greatzLeadId;
          if (args.crmStage && args.crmStage !== p.crm.stage) { p.crm.stage = String(args.crmStage).slice(0, 60); p.crm.updatedAt = nowIso(); }
          if (args.displayName && !p.displayName) p.displayName = String(args.displayName).slice(0, 200);
          p.updatedAt = nowIso(); p.anchor.state = deriveState(p);
          return saveProfileRow(c, p, user.id).then(function () { return { ok: true, created: false, profile: p }; });
        }
        if (all.length >= MAX_PROFILES) return { ok: false, error: 'full', message: 'Profile store is full. Nothing was saved.' };
        return newProfile(String(args.kind || 'lead').slice(0, 30), args.displayName, String(args.source || 'manual').slice(0, 40), externalIds, args.crmStage ? String(args.crmStage).slice(0, 60) : 'new')
          .then(function (np) {
            return c.from('vault_profiles').insert(profileToRow(np, user.id)).then(function (r) {
              if (r.error) throw r.error;
              return logEvent(c, user.id, user.email || '', 'profile.ensure', np).then(function () {
                return saveProfileRow(c, np, user.id).then(function () { return { ok: true, created: true, profile: np }; });
              });
            });
          });
      });
    });
  }

  function get(args) {
    args = args || {};
    return withDb('get', function (c, user) {
      return findProfile(c, user.id, args).then(function (p) {
        if (!p) return { ok: false, error: 'not_found', status: 404, message: 'No Vault profile matches.' };
        return { ok: true, profile: p };
      });
    });
  }

  function list(args) {
    args = args || {};
    return withDb('list', function (c, user) {
      return fetchAllProfiles(c, user.id).then(function (all) {
        var counts = { PROSPECT: 0, NOT_ANCHORED: 0, FAIL: 0 };
        all.forEach(function (p) { counts[deriveState(p)]++; });
        var out = all.slice();
        if (args.kind) out = out.filter(function (p) { return p.kind === String(args.kind); });
        if (args.state) out = out.filter(function (p) { return deriveState(p) === String(args.state); });
        out.sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
        return c.from('vault_events').select('*').eq('owner_id', user.id).order('ts', { ascending: false }).limit(50)
          .then(function (r) {
            var events = (r && !r.error && r.data) ? r.data.map(function (e) {
              return { ts: e.ts, actor: e.actor, action: e.action, profileId: e.profile_id, digest: e.digest };
            }) : [];
            return { ok: true, counts: counts, profiles: out.slice(0, 200), events: events };
          });
      });
    });
  }

  function link(args) {
    args = args || {};
    return withDb('link', function (c, user) {
      return findProfile(c, user.id, args).then(function (p) {
        if (!p) return { ok: false, error: 'not_found', status: 404, message: 'No Vault profile matches.' };
        ['loadIds', 'invoiceIds', 'podIds'].forEach(function (k) {
          var v = args[k.replace('Ids', 'Id')];
          if (v && p.externalIds[k].indexOf(String(v)) === -1) p.externalIds[k].push(String(v));
        });
        p.updatedAt = nowIso();
        return refreshDigest(p).then(function () {
          p.anchor.state = deriveState(p);
          return logEvent(c, user.id, user.email || '', 'profile.link', p).then(function () {
            return saveProfileRow(c, p, user.id).then(function () { return { ok: true, profile: p }; });
          });
        });
      });
    });
  }

  function seal(args) {
    args = args || {};
    var type = String(args.type || '').slice(0, 30);
    if (RECORD_TYPES.indexOf(type) === -1) return Promise.resolve({ ok: false, error: 'bad_request', message: 'Unknown record type.' });
    return withDb('seal', function (c, user) {
      return findProfile(c, user.id, args).then(function (p) {
        function doSeal(profile) {
          if (profile.records.length >= MAX_RECORDS) return { ok: false, error: 'full', message: 'That profile already holds the maximum records. Nothing was sealed.' };
          var payload = {
            profileId: profile.id, type: type, summary: String(args.summary || '').slice(0, 2000),
            meta: (args.meta && typeof args.meta === 'object') ? args.meta : {},
            fileId: args.fileId ? String(args.fileId).slice(0, 80) : null,
            fileDigest: args.fileDigest ? String(args.fileDigest).slice(0, 80) : null, at: nowIso()
          };
          return digestOf(payload).then(function (d) {
            var record = { id: rid('rec_'), type: type, digest: d, state: 'NOT_ANCHORED', fileId: payload.fileId, meta: payload.meta, payload: payload, at: payload.at };
            profile.records.push(record);
            if (type === 'pod' && payload.meta && payload.meta.loadId && profile.externalIds.podIds.indexOf(String(payload.meta.loadId)) === -1) profile.externalIds.podIds.push(String(payload.meta.loadId));
            if (type === 'invoice' && payload.meta && payload.meta.invoiceId && profile.externalIds.invoiceIds.indexOf(String(payload.meta.invoiceId)) === -1) profile.externalIds.invoiceIds.push(String(payload.meta.invoiceId));
            if (['credential', 'insurance', 'claim'].indexOf(type) !== -1) {
              var f = type === 'credential' ? 'identity' : type;
              if (profile.verification[f] === 'UNVERIFIED') profile.verification[f] = 'SUBMITTED';
            }
            profile.updatedAt = nowIso();
            return refreshDigest(profile).then(function () {
              profile.anchor.state = deriveState(profile);
              return c.from('vault_records').insert(recordToRow(record, profile, user.id)).then(function (r) {
                if (r.error) throw r.error;
                return logEvent(c, user.id, user.email || '', 'record.seal.' + type, profile, record.digest).then(function () {
                  return saveProfileRow(c, profile, user.id).then(function () { return { ok: true, profile: profile, record: record }; });
                });
              });
            });
          });
        }
        if (p) return doSeal(p);
        if (!args.createProfile) return { ok: false, error: 'not_found', status: 404, message: 'No Vault profile matches. Nothing was sealed.' };
        return newProfile(String(args.kind || 'business').slice(0, 30), args.displayName, String(args.source || 'manual').slice(0, 40), args.greatzLeadId ? { greatzLeadId: String(args.greatzLeadId) } : {}, 'new')
          .then(function (np) {
            return c.from('vault_profiles').insert(profileToRow(np, user.id)).then(function (r) {
              if (r.error) throw r.error;
              return doSeal(np);
            });
          });
      });
    });
  }

  function verify(args) {
    args = args || {};
    var field = String(args.field || ''), value = String(args.value || '');
    if (VERIFY_FIELDS.indexOf(field) === -1) return Promise.resolve({ ok: false, error: 'bad_request', message: 'Unknown verification field.' });
    if (VERIFY_VALUES.indexOf(value) === -1) return Promise.resolve({ ok: false, error: 'bad_request', message: 'Unknown verification state.' });
    return withDb('verify', function (c, user) {
      return findProfile(c, user.id, args).then(function (p) {
        if (!p) return { ok: false, error: 'not_found', status: 404, message: 'No Vault profile matches.' };
        p.verification[field] = value; p.updatedAt = nowIso();
        return refreshDigest(p).then(function () {
          p.anchor.state = deriveState(p);
          return logEvent(c, user.id, user.email || '', 'profile.verify.' + field + '=' + value, p).then(function () {
            return saveProfileRow(c, p, user.id).then(function () { return { ok: true, profile: p }; });
          });
        });
      });
    });
  }

  function recompute() {
    return withDb('recompute', function (c, user) {
      return fetchAllProfiles(c, user.id).then(function (all) {
        var chain = Promise.resolve(), results = [];
        all.forEach(function (p) {
          chain = chain.then(function () {
            var bad = false, updates = [];
            var rchain = Promise.resolve();
            p.records.forEach(function (r) {
              rchain = rchain.then(function () {
                return digestOf(r.payload).then(function (d) {
                  if (d !== r.digest) {
                    r.state = 'FAIL'; bad = true;
                    updates.push(c.from('vault_records').update({ state: 'FAIL' }).eq('id', r.id).then(function (x) { if (x.error) throw x.error; }));
                  }
                });
              });
            });
            return rchain.then(function () {
              return digestOf(profileDigestInput(p)).then(function (expect) {
                var digestOk = expect === p.anchor.digest;
                if (!digestOk || bad) p.integrityFail = true;
                p.anchor.state = deriveState(p);
                results.push({ id: p.id, digestOk: digestOk, recordsOk: !bad, state: p.anchor.state });
                return Promise.all(updates).then(function () { return saveProfileRow(c, p, user.id); });
              });
            });
          });
        });
        return chain.then(function () {
          return logEvent(c, user.id, user.email || '', 'vault.recompute', null, null)
            .then(function () { return { ok: true, results: results }; });
        });
      });
    });
  }

  window.FGV_SUPABASE = {
    health: health, ensure: ensure, get: get, list: list, link: link,
    seal: seal, verify: verify, recompute: recompute,
    _rules: { canon: canon, digestOf: digestOf, profileDigestInput: profileDigestInput, deriveState: deriveState }
  };
})();
