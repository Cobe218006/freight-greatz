/* Proof Vault client layer (v2) — DeepSeek integration design, sections 2-3.
   The Vault is the record layer behind every Greatz object, not a destination:
   lead filed -> profile ensured (PROSPECT); POD saved -> sealed pod record;
   invoice issued -> sealed invoice record. Trust state renders back inside
   Greatz: badges on lead cards and map popups, seal status on load detail,
   a profile context panel in Cloud9 / lead detail, and the Vault center.

   Honesty rules: a digest proves INTEGRITY ONLY. States are PROSPECT /
   NOT ANCHORED / FAIL, mintedOnChain is always false, and every surface keeps
   the literal labels NOT ANCHORED / NOT MINTED ON-CHAIN. FAIL is always shown.

   Server first (api/vault.js), on-device fallback: when the server store is
   not connected the same profile model runs on-device (localStorage) and the
   Vault center says so plainly — SERVER STORAGE NOT CONNECTED. Failed server
   writes queue locally and retry on boot; a Vault failure never blocks a
   Greatz save. */
(function () {
  'use strict';
  var LS_CACHE = 'fgv.cache.v1', LS_LOCAL = 'fgv.local.v1', LS_QUEUE = 'fgv.queue.v1';
  var FGV = { ready: false, serverStorage: null, cache: { byLead: {}, profiles: {}, counts: { PROSPECT: 0, NOT_ANCHORED: 0, FAIL: 0 }, events: [] }, tab: 'trust', sel: null, verifyOut: null };
  window.FGV = FGV;

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function escS(s) { return (window.esc ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; })); }
  function canonF(o) { return window.canon ? canon(o) : JSON.stringify(o); }
  function shaF(t) { return window.sha ? sha(t) : Promise.reject(new Error('sha unavailable')); }

  // ---------- transport ----------
  function vApi(action, extra) {
    var body = { action: action };
    if (window.SYNC && SYNC.email) { body.email = SYNC.email; body.pin = SYNC.pin || ''; if (SYNC.session) body.session = SYNC.session; }
    if (extra) Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    return fetch('/api/vault', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); });
  }
  function signedIn() { return !!(window.SYNC && SYNC.email); }

  // ---------- Supabase transport (project config baked into the app) ----------
  // The freight-greatz project config (publishable key, public by design,
  // RLS-gated) is baked into supabase/client/supabase-client.js, and a
  // per-device saved config in Profile overrides it. Whenever supabase-js
  // is loaded, Vault actions go to FGV_SUPABASE (supabase/client/
  // vault-supabase.js, migration-0001 tables). Only if the library itself
  // fails to load does vCall delegate to vApi unchanged — the /api attempt
  // and the on-device fallback behave exactly as they did in v2.
  function sbConfigured() { try { return !!(window.FGV_SUPABASE && window.FG_SUPABASE && FG_SUPABASE.configured && FG_SUPABASE.configured()); } catch (e) { return false; } }
  function vCall(action, args) {
    if (sbConfigured() && typeof FGV_SUPABASE[action] === 'function') {
      return FGV_SUPABASE[action](args || {}).then(function (j) {
        var status = (j && j.ok) ? 200 : ((j && j.status) || (j && j.error === 'not_connected' ? 503 : 400));
        return { r: { status: status, ok: !!(j && j.ok) }, j: j };
      });
    }
    return vApi(action, args);
  }
  function canServer() { return (signedIn() || sbConfigured()) && FGV.serverStorage !== false; }

  // ---------- local (on-device) profile store ----------
  function localDoc() { return lsGet(LS_LOCAL, { profiles: {} }); }
  function saveLocalDoc(d) { lsSet(LS_LOCAL, d); }
  function localDigestInput(p) {
    return { id: p.id, kind: p.kind, displayName: p.displayName, externalIds: p.externalIds, records: p.records.map(function (r) { return { id: r.id, type: r.type, digest: r.digest, state: r.state }; }), verification: p.verification, prevDigest: p.anchor.prevDigest };
  }
  function deriveState(p) {
    if (p.integrityFail) return 'FAIL';
    var vs = Object.keys(p.verification || {}).map(function (k) { return p.verification[k]; });
    if (vs.indexOf('FAILED') >= 0) return 'FAIL';
    if (p.kind === 'lead' && !p.records.length && (!p.crm || !p.crm.stage || p.crm.stage === 'new')) return 'PROSPECT';
    return 'NOT_ANCHORED';
  }
  async function localRefreshDigest(p) { p.anchor.prevDigest = p.anchor.digest || null; p.anchor.digest = await shaF(canonF(localDigestInput(p))); p.anchor.computedAt = new Date().toISOString(); p.anchor.state = deriveState(p); }
  async function localEnsure(kind, displayName, source, externalIds, crmStage) {
    var d = localDoc(), key = (externalIds && externalIds.greatzLeadId) || null, p = null;
    Object.keys(d.profiles).forEach(function (id) { var q = d.profiles[id]; if (key && q.externalIds.greatzLeadId === key) p = q; });
    if (!p) {
      var t = new Date().toISOString();
      p = { id: 'loc_' + Math.random().toString(36).slice(2, 10), kind: kind || 'business', displayName: String(displayName || '').slice(0, 200), source: source || 'manual', externalIds: Object.assign({ greatzLeadId: null, loadIds: [], invoiceIds: [], podIds: [] }, externalIds || {}), anchor: { state: 'PROSPECT', algorithm: 'SHA-256', digest: null, prevDigest: null, computedAt: t, mintedOnChain: false, chainRef: null }, verification: { identity: 'UNVERIFIED', insurance: 'UNVERIFIED', authority: 'UNVERIFIED' }, records: [], crm: { stage: crmStage || 'new', owner: '', updatedAt: t }, audit: [], integrityFail: false, createdAt: t, updatedAt: t, localOnly: true };
      p.anchor.digest = await shaF(canonF(localDigestInput(p))); p.anchor.state = deriveState(p);
      d.profiles[p.id] = p;
    } else {
      if (crmStage && crmStage !== p.crm.stage) { p.crm.stage = crmStage; p.crm.updatedAt = new Date().toISOString(); }
      p.updatedAt = new Date().toISOString(); p.anchor.state = deriveState(p);
    }
    saveLocalDoc(d); cacheLocalProfile(p); return p;
  }
  async function localSeal(profileKey, type, summary, meta, fileDigest) {
    var d = localDoc(), p = null;
    Object.keys(d.profiles).forEach(function (id) { var q = d.profiles[id]; if (q.id === profileKey || q.externalIds.greatzLeadId === profileKey) p = q; });
    if (!p) return null;
    var payload = { profileId: p.id, type: type, summary: String(summary || '').slice(0, 2000), meta: meta || {}, fileId: null, fileDigest: fileDigest || null, at: new Date().toISOString() };
    var rec = { id: 'rec_' + Math.random().toString(36).slice(2, 10), type: type, digest: await shaF(canonF(payload)), state: 'NOT_ANCHORED', fileId: null, meta: payload.meta, payload: payload, at: payload.at };
    p.records.push(rec); p.updatedAt = payload.at;
    await localRefreshDigest(p);
    saveLocalDoc(d); cacheLocalProfile(p); return rec;
  }
  function cacheLocalProfile(p) {
    if (p.externalIds && p.externalIds.greatzLeadId) FGV.cache.byLead[p.externalIds.greatzLeadId] = p;
    FGV.cache.profiles[p.id] = p; recount();
  }
  function recount() {
    var c = { PROSPECT: 0, NOT_ANCHORED: 0, FAIL: 0 };
    Object.keys(FGV.cache.profiles).forEach(function (id) { var p = FGV.cache.profiles[id]; c[deriveState(p)]++; });
    FGV.cache.counts = c;
  }

  // ---------- retry queue (a Vault failure never blocks a Greatz save) ----------
  function queue(item) { var q = lsGet(LS_QUEUE, []); q.push(item); lsSet(LS_QUEUE, q.slice(-100)); }
  FGV.flushQueue = function () {
    if ((!signedIn() && !sbConfigured()) || FGV.serverStorage === false) return;
    var q = lsGet(LS_QUEUE, []); if (!q.length) return;
    lsSet(LS_QUEUE, []);
    q.forEach(function (item) { FGV._replay(item); });
  };
  FGV._replay = function (item) {
    if (item.op === 'ensure') vCall('ensure', item.args).then(function (x) { if (x.j && x.j.profile) cacheServerProfile(x.j.profile); }).catch(function () { queue(item); });
    if (item.op === 'seal') vCall('seal', item.args).then(function (x) { if (x.j && x.j.profile) cacheServerProfile(x.j.profile); }).catch(function () { queue(item); });
  };
  function cacheServerProfile(p) { cacheLocalProfile(p); lsSet(LS_CACHE, { byLead: FGV.cache.byLead, profiles: FGV.cache.profiles, counts: FGV.cache.counts }); }

  // ---------- public write hooks (called from greatz.html save paths) ----------
  FGV.ensureLead = function (l) {
    try {
      if (!l || !window.leadKey) return;
      var key = leadKey(l); if (!key) return;
      var stage = window.leadStageOf ? leadStageOf(l) : 'new';
      var args = { kind: 'lead', displayName: l.name || key, source: 'greatz-app', externalIds: { greatzLeadId: key }, crmStage: String(stage || 'new') };
      localEnsure('lead', args.displayName, 'greatz-app', args.externalIds, args.crmStage);
      if (canServer()) {
        vCall('ensure', args).then(function (x) {
          if (x.r.status === 503) { FGV.serverStorage = false; return; }
          if (x.j && x.j.profile) cacheServerProfile(x.j.profile);
        }).catch(function () { queue({ op: 'ensure', args: args }); });
      }
    } catch (e) {}
  };
  FGV.sealRecord = function (ref, type, summary, meta) {
    try {
      var leadK = ref && ref.leadKey ? ref.leadKey : null;
      var args = { type: type, summary: summary, meta: meta || {}, createProfile: !!leadK };
      if (leadK) args.greatzLeadId = leadK;
      if (leadK) localSeal(leadK, type, summary, meta || {});
      if (canServer()) {
        vCall('seal', args).then(function (x) {
          if (x.r.status === 503) { FGV.serverStorage = false; return; }
          if (x.j && x.j.profile) cacheServerProfile(x.j.profile);
        }).catch(function () { queue({ op: 'seal', args: args }); });
      }
    } catch (e) {}
  };
  FGV.sealForLoad = function (loadId, type, summary, meta) {
    try {
      if (!loadId) return;
      var m = Object.assign({}, meta || {}, { loadId: loadId });
      // on-device: ensure a load-linked profile, then seal against it
      localEnsure('customer', 'Load ' + loadId, 'load-board', { loadIds: [loadId] }, 'active').then(function (p) { if (p) localSeal(p.id, type, summary, m); });
      if (canServer()) {
        vCall('ensure', { kind: 'customer', displayName: 'Load ' + loadId, source: 'load-board', externalIds: { loadIds: [loadId] }, crmStage: 'active' })
          .then(function (x) {
            if (x.r.status === 503) { FGV.serverStorage = false; return; }
            if (x.j && x.j.profile) { cacheServerProfile(x.j.profile); return vCall('seal', { id: x.j.profile.id, type: type, summary: summary, meta: m }); }
          })
          .then(function (x) { if (x && x.j && x.j.profile) cacheServerProfile(x.j.profile); })
          .catch(function () { queue({ op: 'seal', args: { type: type, summary: summary, meta: m, createProfile: false } }); });
      }
    } catch (e) {}
  };
  FGV.ensureBusiness = function () {
    var name = (window.S && S.company && (S.company.name || S.company.bizName)) || 'Freight Greatz';
    localEnsure('business', name, 'onboarding', {}, 'active').then(function () { if (window.render) render(); });
    if (canServer()) vCall('ensure', { kind: 'business', displayName: name, source: 'onboarding', crmStage: 'active' }).then(function (x) { if (x.j && x.j.profile) { cacheServerProfile(x.j.profile); if (window.render) render(); } }).catch(function () {});
    if (window.toast) toast('Business profile ensured in the Vault — PROSPECT / NOT ANCHORED until records are sealed.');
  };

  // ---------- the signed-in user's own profile (LinkedIn-style page) ----------
  // The owner's own public-facing profile is a vault profile like any
  // other, keyed by the reserved greatzLeadId below so ensure/seal stay
  // idempotent on BOTH transports, with the same hashing and the same
  // honesty states. Page fields (headline, city, phone…) live in the app
  // state; the vault profile carries the identity and the credentials.
  var SELF_KEY = '__self__';
  FGV.SELF_KEY = SELF_KEY;
  FGV.stateOf = deriveState;
  FGV.ownProfile = function () {
    var out = null;
    Object.keys(FGV.cache.profiles).forEach(function (id) { var p = FGV.cache.profiles[id]; if (p.externalIds && p.externalIds.greatzLeadId === SELF_KEY) out = p; });
    return out;
  };
  FGV.ensureOwnProfile = function (displayName, kind) {
    var name = String(displayName || '').slice(0, 200), kd = kind || 'business';
    var args = { kind: kd, displayName: name, source: 'my-profile', externalIds: { greatzLeadId: SELF_KEY }, crmStage: 'active' };
    var done = localEnsure(kd, name, 'my-profile', { greatzLeadId: SELF_KEY }, 'active').then(function (p) {
      // localEnsure never renames an existing profile (v2 rule); the
      // owner's own page must carry the current name, so patch + re-digest.
      if (p && (p.displayName !== name || p.kind !== kd)) {
        var d = localDoc(), q = d.profiles[p.id];
        if (q) { q.displayName = name; q.kind = kd; q.updatedAt = new Date().toISOString(); return localRefreshDigest(q).then(function () { saveLocalDoc(d); cacheLocalProfile(q); return q; }); }
      }
      return p;
    });
    if (canServer()) {
      vCall('ensure', args).then(function (x) {
        if (x.r.status === 503) { FGV.serverStorage = false; return; }
        if (x.j && x.j.profile) cacheServerProfile(x.j.profile);
      }).catch(function () { queue({ op: 'ensure', args: args }); });
    }
    return done;
  };
  FGV.sealOwnCredential = function (title, issuer, note) {
    var summary = String(title || '').slice(0, 300);
    var meta = { ownProfile: true };
    if (issuer) meta.issuer = String(issuer).slice(0, 200);
    if (note) meta.note = String(note).slice(0, 500);
    var local = FGV.ownProfile() ? localSeal(SELF_KEY, 'credential', summary, meta) : Promise.resolve(null);
    if (canServer()) {
      var own = FGV.ownProfile();
      vCall('seal', { type: 'credential', summary: summary, meta: meta, createProfile: true, greatzLeadId: SELF_KEY, kind: (own && own.kind) || 'business', displayName: (own && own.displayName) || '', source: 'my-profile' })
        .then(function (x) { if (x.r.status === 503) { FGV.serverStorage = false; return; } if (x.j && x.j.profile) cacheServerProfile(x.j.profile); })
        .catch(function () { queue({ op: 'seal', args: { type: 'credential', summary: summary, meta: meta, createProfile: true, greatzLeadId: SELF_KEY } }); });
    }
    return local;
  };

  // ---------- read surfaces ----------
  var STATE_LABEL = { PROSPECT: 'PROSPECT', NOT_ANCHORED: 'NOT ANCHORED', FAIL: 'FAIL' };
  var STATE_CLASS = { PROSPECT: 'background:#8a6d1f;color:#fff', NOT_ANCHORED: 'background:#2456a6;color:#fff', FAIL: 'background:#b3261e;color:#fff' };
  FGV.badgeHtml = function (key) {
    var p = key ? FGV.cache.byLead[key] : null;
    if (!p) return '';
    var st = deriveState(p);
    return ' <span class="pill" title="Proof Vault profile · integrity hash ' + escS(String(p.anchor.digest || '').slice(0, 12)) + '… · NOT ANCHORED · NOT MINTED ON-CHAIN" style="' + STATE_CLASS[st] + ';font-size:10px;padding:1px 7px;border-radius:9px">' + STATE_LABEL[st] + '</span>';
  };
  FGV.profileFor = function (key) { return key ? (FGV.cache.byLead[key] || null) : null; };
  FGV.panelHtml = function (l) {
    if (!l || !window.leadKey) return '';
    var key = leadKey(l), p = FGV.profileFor(key);
    var h = '<div class="card" style="border-color:var(--accent)"><div class="t2" style="letter-spacing:.14em"><b>PROOF VAULT — PROFILE CONTEXT</b></div>';
    if (!p) { h += '<div class="t2">No Vault profile yet for this lead. Filing or qualifying it creates one (PROSPECT). <button class="btn sm" data-fgv="ensure" data-id="' + escS(key) + '">Create profile now</button></div></div>'; return h; }
    h += '<div class="t2">State: <b>' + STATE_LABEL[deriveState(p)] + '</b> · CRM stage: ' + escS(p.crm && p.crm.stage || 'new') + ' · Records sealed: ' + p.records.length + '</div>'
      + '<div class="t2">Verification — identity: ' + escS(p.verification.identity) + ' · insurance: ' + escS(p.verification.insurance) + ' · authority: ' + escS(p.verification.authority) + '</div>'
      + '<div class="t2">Integrity hash (SHA-256): ' + escS(String(p.anchor.digest || '').slice(0, 24)) + '… · NOT ANCHORED · NOT MINTED ON-CHAIN</div>'
      + '<div class="acts"><button class="btn sm" data-act="nav" data-id="vault">Open in Vault center</button></div></div>';
    return h;
  };
  FGV.openLead = function (key) {
    var l = window.leadByKey ? leadByKey(key) : null;
    if (l && window.setWorkLead) { setWorkLead(l); if (window.save) save(); if (window.nav) nav('lead'); }
  };
  FGV.stripHtml = function () {
    var c = FGV.cache.counts;
    var h = '<div class="card" data-fgv="strip" style="border-color:var(--accent)"><div class="t2" style="letter-spacing:.14em"><b>PROOF VAULT — TRUST STRIP</b></div>'
      + '<div class="tiles">'
      + '<button class="tile" data-act="nav" data-id="vault"><b>' + c.PROSPECT + '</b><span>PROSPECT profiles</span></button>'
      + '<button class="tile" data-act="nav" data-id="vault"><b>' + c.NOT_ANCHORED + '</b><span>NOT ANCHORED</span></button>'
      + '<button class="tile" data-act="nav" data-id="vault"><b style="color:' + (c.FAIL ? '#ff7b72' : 'inherit') + '">' + c.FAIL + '</b><span>FAIL — always shown</span></button>'
      + '</div>'
      + '<div class="t2">Every lead, load and document lives on a cryptographic profile. A hash proves a record is unchanged — never that it is true. ' + (FGV.serverStorage === false ? '<b>Server storage NOT CONNECTED — profiles are on-device only right now.</b>' : '') + '</div></div>';
    // Today's Leads (bottom-sheet content, in the panel over the map)
    try {
      var leads = (window.leadsList ? leadsList() : []).slice(0, 8);
      if (leads.length) {
        h += '<div class="h2">Today\'s leads</div><div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:6px">' + leads.map(function (l) {
          var k = window.leadKey ? leadKey(l) : '';
          return '<button class="card" style="min-width:210px;text-align:left" data-fgv="openlead" data-id="' + escS(k) + '"><b>' + escS(l.name || k) + '</b><div class="t2">' + escS(window.leadLoc ? leadLoc(l) : '') + '</div><div class="t2">Stage: ' + escS(window.leadStageOf ? String(leadStageOf(l)) : 'new') + '</div>' + FGV.badgeHtml(k) + '</button>';
        }).join('') + '</div>';
      }
      var act = (window.S && S.loads ? S.loads : []).filter(function (x) { return ['POSTED', 'OFFERED', 'MATCHED', 'ASSIGNED', 'PICKED', 'IN TRANSIT', 'EN ROUTE'].indexOf(String(x.status || '').toUpperCase()) >= 0; }).slice(0, 6);
      if (act.length) {
        h += '<div class="h2">Active loads</div>' + act.map(function (x) {
          return '<button class="card" style="display:block;width:100%;text-align:left;margin-bottom:8px" data-act="openLoad" data-id="' + escS(x.id) + '"><b>' + escS(x.id) + '</b> · ' + escS(x.from && x.from.city || x.from || '') + ' → ' + escS(x.to && x.to.city || x.to || '') + '<div class="t2">Status: ' + escS(x.status) + ' · POD/invoice seal state lives on the load\'s Vault profile</div></button>';
        }).join('');
      }
    } catch (e) {}
    return h;
  };

  // ---------- Vault center view ----------
  function profRow(p) {
    var st = deriveState(p);
    return '<button class="card" style="display:block;width:100%;text-align:left;margin-bottom:8px" data-fgv="selprof" data-id="' + escS(p.id) + '"><b>' + escS(p.displayName || p.id) + '</b> <span class="pill" style="' + STATE_CLASS[st] + ';font-size:10px;padding:1px 7px;border-radius:9px">' + STATE_LABEL[st] + '</span>'
      + '<div class="t2">' + escS(p.kind) + ' · stage ' + escS(p.crm && p.crm.stage || 'new') + ' · ' + p.records.length + ' sealed record' + (p.records.length === 1 ? '' : 's') + (p.localOnly ? ' · on-device only' : '') + '</div>'
      + '<div class="t2">SHA-256 ' + escS(String(p.anchor.digest || '').slice(0, 20)) + '… · NOT ANCHORED · NOT MINTED ON-CHAIN</div></button>';
  }
  function recRows(types) {
    var out = [];
    Object.keys(FGV.cache.profiles).forEach(function (id) { var p = FGV.cache.profiles[id]; p.records.forEach(function (r) { if (!types || types.indexOf(r.type) >= 0) out.push({ p: p, r: r }); }); });
    // plus the app's on-device seal chain (S.vault) for the Proof section
    return out;
  }
  window.vVault = function () {
    var tab = FGV.tab;
    var h = '<div class="h2">Proof Vault — the record layer</div>'
      + '<p class="sub">The Vault is not a place records visit. Every lead, load, customer and document in this app lives on a cryptographic profile here. A hash proves a record is unchanged — never that it is true, legal, owned or verified. FAIL stays visible. Everything is NOT ANCHORED · NOT MINTED ON-CHAIN until a real external anchor exists.</p>'
      + '<div class="note ' + (FGV.serverStorage === false ? 'bad' : 'info') + '">' + (FGV.serverStorage === false ? 'SERVER STORAGE NOT CONNECTED — Vault profiles are being kept ON-DEVICE only. Sign-in sync and server sealing return when storage is connected to this project; nothing here is pretending otherwise.' : (FGV.serverStorage === true ? 'Server storage connected. Profiles sync to the Vault record layer.' : 'Server storage state not checked yet on this device.')) + '</div>'
      + '<div class="acts">' + [['trust', 'Trust'], ['money', 'Money'], ['contracts', 'Contracts'], ['proof', 'Proof']].map(function (t) { return '<button class="btn sm' + (tab === t[0] ? ' p' : '') + '" data-fgv="tab" data-id="' + t[0] + '">' + t[1] + '</button>'; }).join('')
      + '<button class="btn sm" data-fgv="refresh">Refresh from server</button>'
      + '<button class="btn sm" data-fgv="workbench">Open Anchor workbenches</button></div>';
    var profiles = Object.keys(FGV.cache.profiles).map(function (id) { return FGV.cache.profiles[id]; });
    if (tab === 'trust') {
      h += '<div class="h2">Trust — profiles, credentials, integrity</div>';
      h += profiles.length ? profiles.map(profRow).join('') : '<div class="note info">No profiles yet. File or qualify a lead and its profile appears here as PROSPECT.</div>';
      h += '<div class="acts"><button class="btn sm" data-fgv="ensurebiz">Create / refresh my business profile</button><button class="btn sm" data-fgv="recompute">Recompute digests (integrity check)</button></div>';
      if (FGV.verifyOut) h += '<div class="note info">' + FGV.verifyOut + '</div>';
      var sel = FGV.sel ? FGV.cache.profiles[FGV.sel] : null;
      if (sel) {
        h += '<div class="card"><b>' + escS(sel.displayName || sel.id) + '</b><div class="t2">State: ' + STATE_LABEL[deriveState(sel)] + ' · Verification — identity: ' + escS(sel.verification.identity) + ' · insurance: ' + escS(sel.verification.insurance) + ' · authority: ' + escS(sel.verification.authority) + '</div>'
          + '<div class="t2">Full integrity hash: ' + escS(sel.anchor.digest || '') + '</div>'
          + '<div class="t2">Previous hash: ' + escS(sel.anchor.prevDigest || '—') + ' · Local hash chain — not a blockchain.</div>'
          + '<div class="t2">Sealed records: ' + (sel.records.map(function (r) { return r.type + ' (' + r.state + ')'; }).join(', ') || 'none') + '</div></div>';
      }
      h += '<div class="h2">Integrity Log</div>';
      var ev = FGV.cache.events || [];
      h += ev.length ? ev.slice(0, 20).map(function (e) { return '<div class="t2">' + escS(e.ts) + ' · ' + escS(e.action) + ' · ' + escS(e.profileId || '') + '</div>'; }).join('') : '<div class="t2">No server events on this device yet. On-device seals are listed under Proof.</div>';
    }
    if (tab === 'money') {
      var rows = recRows(['invoice', 'payment']);
      h += '<div class="h2">Money — financing, invoicing, payments, sealing</div>'
        + '<p class="sub">The Vault is the system of record for money documents. A load shows its sealed-invoice link; the invoice itself lives here as a sealed record (FG-NFT-INV · NOT MINTED ON-CHAIN · NOT LISTED).</p>'
        + '<div class="acts"><button class="btn sm" data-act="nav" data-id="invoices">Open Invoices</button><button class="btn sm" data-act="nav" data-id="capital">Capital & factoring</button></div>'
        + (rows.length ? rows.map(function (x) { return '<div class="card"><b>' + escS(x.r.type) + '</b> · ' + escS(x.p.displayName || x.p.id) + '<div class="t2">' + escS(x.r.payload && x.r.payload.summary || '') + '</div><div class="t2">SHA-256 ' + escS(String(x.r.digest).slice(0, 20)) + '… · ' + escS(x.r.state) + ' · NOT MINTED ON-CHAIN</div></div>'; }).join('') : '<div class="note info">No sealed invoices or payments yet. Issue an invoice from a load and it seals here automatically.</div>');
    }
    if (tab === 'contracts') {
      var rows2 = recRows(['contract', 'form', 'document', 'credential', 'insurance', 'claim']);
      h += '<div class="h2">Contracts — smart contracts, forms, tokenization</div>'
        + '<p class="sub">Contracts and tokenization records are stored as hashed documents — they are NOT executable smart contracts and NOT minted tokens in this build. Labels say so.</p>'
        + '<div class="acts"><button class="btn sm" data-act="nav" data-id="forms">Open Forms & contracts</button><button class="btn sm" data-act="nav" data-id="docs">Open Documents</button></div>'
        + (rows2.length ? rows2.map(function (x) { return '<div class="card"><b>' + escS(x.r.type) + '</b> · ' + escS(x.p.displayName || x.p.id) + '<div class="t2">' + escS(x.r.payload && x.r.payload.summary || '') + '</div><div class="t2">SHA-256 ' + escS(String(x.r.digest).slice(0, 20)) + '… · ' + escS(x.r.state) + '</div></div>'; }).join('') : '<div class="note info">No sealed contracts, forms or credential records yet.</div>');
    }
    if (tab === 'proof') {
      var pods = recRows(['pod']);
      h += '<div class="h2">Proof — PODs, sealed records, verification receipts</div>'
        + (pods.length ? pods.map(function (x) { return '<div class="card"><b>POD</b> · ' + escS(x.p.displayName || x.p.id) + '<div class="t2">' + escS(x.r.payload && x.r.payload.summary || '') + '</div><div class="t2">SHA-256 ' + escS(String(x.r.digest).slice(0, 20)) + '… · ' + escS(x.r.state) + ' · NOT ANCHORED</div></div>'; }).join('') : '<div class="note info">No sealed PODs yet. Save a POD on a load and it seals here automatically.</div>')
        + '<div class="acts"><button class="btn sm" data-act="nav" data-id="pod">Open POD</button><button class="btn sm" data-act="nav" data-id="podverify">Verify a POD</button><button class="btn sm" data-fgv="verifychain">Verify on-device seal chain</button></div>'
        + (FGV.chainOut ? '<div class="note info">' + FGV.chainOut + '</div>' : '');
    }
    return h;
  };

  // ---------- refresh / boot ----------
  FGV.refresh = function () {
    // local profiles always load
    var d = localDoc();
    Object.keys(d.profiles).forEach(function (id) { cacheLocalProfile(d.profiles[id]); });
    var cached = lsGet(LS_CACHE, null);
    if (cached && cached.profiles) { Object.keys(cached.profiles).forEach(function (id) { if (!FGV.cache.profiles[id]) FGV.cache.profiles[id] = cached.profiles[id]; }); FGV.cache.byLead = Object.assign(cached.byLead || {}, FGV.cache.byLead); recount(); }
    if (sbConfigured()) {
      FGV_SUPABASE.health().then(function (j) { FGV.serverStorage = !!(j && j.storage === 'connected'); }).catch(function () { FGV.serverStorage = false; });
    } else {
      fetch('/api/vault?action=health').then(function (r) { return r.json(); }).then(function (j) { FGV.serverStorage = !!(j && j.storage === 'connected'); }).catch(function () { FGV.serverStorage = false; });
    }
    if (signedIn() || sbConfigured()) {
      vCall('list', {}).then(function (x) {
        if (x.r.status === 503) { FGV.serverStorage = false; return; }
        if (x.j && x.j.profiles) { x.j.profiles.forEach(cacheServerProfile); FGV.cache.events = x.j.events || []; }
      }).catch(function () {});
    }
    FGV.flushQueue();
    // Lazy backfill (blueprint step 4): profiles for existing leads are ensured
    // on-device immediately and on the server when signed in — capped per boot,
    // idempotent by greatzLeadId, so re-runs never duplicate a profile.
    try {
      if (window.leadsList && window.leadKey) {
        leadsList().slice(0, 10).forEach(function (l) { FGV.ensureLead(l); });
      }
    } catch (e) {}
  };

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-fgv]') : null;
    if (!b) return;
    var act = b.getAttribute('data-fgv'), id = b.getAttribute('data-id');
    if (act === 'tab') { FGV.tab = id; if (window.render) render(); }
    if (act === 'selprof') { FGV.sel = id; FGV.tab = 'trust'; if (window.render) render(); }
    if (act === 'openlead') FGV.openLead(id);
    if (act === 'ensure') { var l = window.leadByKey ? leadByKey(id) : null; if (l) { FGV.ensureLead(l); setTimeout(function () { if (window.render) render(); }, 350); } }
    if (act === 'ensurebiz') FGV.ensureBusiness();
    if (act === 'refresh') { FGV.refresh(); setTimeout(function () { if (window.render) render(); }, 450); }
    if (act === 'workbench') { if (window.openStudio) openStudio('modules/vault/adds.html', 'Proof Vault workbenches'); }
    if (act === 'recompute') {
      FGV.verifyOut = 'Recomputing…';
      if ((signedIn() || sbConfigured()) && FGV.serverStorage) {
        vCall('recompute', {}).then(function (x) { FGV.verifyOut = (x.j && x.j.results) ? x.j.results.map(function (r) { return escS(r.id) + ': digest ' + (r.digestOk ? 'OK' : 'FAIL') + ' · records ' + (r.recordsOk ? 'OK' : 'FAIL') + ' · state ' + escS(r.state); }).join('<br>') : 'Recompute failed — server did not answer.'; if (window.render) render(); }).catch(function () { FGV.verifyOut = 'Recompute failed — could not reach the server.'; if (window.render) render(); });
      } else { FGV.verifyOut = 'Server storage NOT CONNECTED — server recompute unavailable. Use "Verify on-device seal chain" under Proof for the on-device chain.'; }
      if (window.render) render();
    }
    if (act === 'verifychain') {
      FGV.chainOut = 'Verifying…'; if (window.render) render();
      if (window.verifyVault) verifyVault().then(function (out) {
        var bad = out.filter(function (x) { return !x.digest || !x.chain; });
        FGV.chainOut = 'On-device seal chain: ' + out.length + ' records · ' + (bad.length ? ('FAIL on ' + bad.map(function (x) { return x.id; }).join(', ') + ' — shown, never hidden.') : 'all digests and chain links OK') + ' · NOT ANCHORED · NOT MINTED ON-CHAIN';
        if (window.render) render();
      });
    }
  });

  // register the Vault center once the shell's VIEWS exists
  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    if (window.VIEWS && window.SYNC !== undefined) {
      clearInterval(iv);
      VIEWS.vault = ['Proof Vault', function () { return window.vVault(); }];
      FGV.ready = true;
      FGV.refresh();
      if ((location.hash || '') === '#vault' && window.nav) nav('vault');
    }
    if (tries > 120) clearInterval(iv);
  }, 250);
})();
