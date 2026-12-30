// Proof Vault record layer (server) — DeepSeek integration design, section 2.
// The Vault is NOT a destination: it is the record layer behind every Greatz object.
// One shared profile object per business/lead/customer/carrier, stored as one JSON
// document in the same private Blob store as the Leads Bank (key vault/profiles.json),
// reached only through this handler (api/vault.js).
//
// Proof honesty, enforced here: a SHA-256 digest proves INTEGRITY ONLY — never truth,
// legality, ownership, identity or enforceability. anchor.mintedOnChain is always
// false in this build; anchor.state is PROSPECT, NOT_ANCHORED or FAIL (ANCHORED is
// reserved for a confirmed external anchor and never issued here). FAIL is data,
// never hidden: a recomputed digest that does not match flips the record to FAIL.
//
// Auth mirrors lib/files.js exactly: account email + PIN, or a live sign-in session
// (lib/auth.js). The site access code does NOT gate the Vault (it gates only the
// Leads Bank, load-board owner actions, server-key AI and HubSpot send).
const crypto = require('crypto');
const syncMod = require('./sync.js');
const J = (status, json) => ({ status, json });
const KEY = 'vault/profiles.json';
const MAX_PROFILES = 2000, MAX_RECORDS = 200, MAX_EVENTS = 1000;

// ---------- canonical JSON + SHA-256 (same rules as the client canon()) ----------
function canon(o) {
  if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
  if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}';
  return JSON.stringify(o === undefined ? null : o);
}
const sha256 = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const digestOf = (payload) => sha256(canon(payload));
const nowIso = () => new Date().toISOString();
const rid = (p) => p + crypto.randomBytes(6).toString('hex');

// ---------- blob file adapter (mirrors lib/loads.js store pattern) ----------
let vb; const vlib = () => vb || (vb = require('@vercel/blob'));
function precondition() { const e = new Error('precondition failed'); e.name = 'PreconditionFailed'; return e; }
let _testStore = null;
const store = {
  configured: () => (process.env.FG_HOST === 'netlify' ? true : (!!process.env.BLOB_READ_WRITE_TOKEN || !!process.env.BLOB_STORE_ID)),
  async read(key) {
    if (_testStore) return _testStore.read(key);
    if (process.env.FG_HOST === 'netlify') {
      const { getStore } = await import('@netlify/blobs');
      const s = getStore('leads-bank', { consistency: 'strong' });
      const e = await s.getWithMetadata(key, { type: 'text' });
      return e ? { text: e.data, etag: e.etag } : null;
    }
    const b = vlib();
    let h = null; try { h = await b.head(key); } catch (e) {}
    if (!h) return null;
    if (typeof b.get === 'function') {
      const r = await b.get(key, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return { text: await new Response(r.stream).text(), etag: h.etag };
    }
    const rr = await fetch(h.url + '?cache=0', { headers: { authorization: 'Bearer ' + process.env.BLOB_READ_WRITE_TOKEN } });
    return rr.ok ? { text: await rr.text(), etag: h.etag } : null;
  },
  async write(key, text, etag) {
    if (_testStore) return _testStore.write(key, text, etag);
    if (process.env.FG_HOST === 'netlify') {
      const { getStore } = await import('@netlify/blobs');
      const s = getStore('leads-bank', { consistency: 'strong' });
      const r = etag ? await s.set(key, text, { onlyIfMatch: etag }) : await s.set(key, text);
      if (r && r.modified === false) throw precondition();
      return;
    }
    const o = { access: 'private', addRandomSuffix: false, contentType: 'application/json' };
    if (etag) o.ifMatch = etag; else o.allowOverwrite = true;
    try { await vlib().put(key, text, o); }
    catch (e) { if (/precondition|etag|match/i.test(String(e && (e.name + ' ' + e.message)))) throw precondition(); throw e; }
  }
};
function emptyDoc() { return { version: 1, profiles: {}, events: [], updatedAt: null }; }
async function readDoc() {
  const r = await store.read(KEY);
  if (!r) return { doc: emptyDoc(), etag: null };
  try { const d = JSON.parse(r.text); if (!d || typeof d.profiles !== 'object' || !Array.isArray(d.events)) return { doc: emptyDoc(), etag: r.etag }; return { doc: d, etag: r.etag }; }
  catch (e) { return { doc: emptyDoc(), etag: r.etag }; }
}
async function updateDoc(fn) {
  let last;
  for (let i = 0; i < 4; i++) {
    const { doc, etag } = await readDoc();
    const out = await fn(doc);
    if (out && out.__skipWrite) return out;
    doc.updatedAt = nowIso();
    try { await store.write(KEY, JSON.stringify(doc), etag); return out; } catch (e) { last = e; if (e.name !== 'PreconditionFailed') throw e; }
  }
  throw last;
}

// ---------- profile model ----------
function profileDigestInput(p) {
  return {
    id: p.id, kind: p.kind, displayName: p.displayName, source: p.source,
    externalIds: p.externalIds,
    records: p.records.map((r) => ({ id: r.id, type: r.type, digest: r.digest, state: r.state })),
    verification: p.verification, prevDigest: p.anchor.prevDigest
  };
}
function refreshDigest(p) {
  p.anchor.prevDigest = p.anchor.digest || null;
  p.anchor.digest = digestOf(profileDigestInput(p));
  p.anchor.computedAt = nowIso();
}
function deriveState(p) {
  if (p.integrityFail) return 'FAIL';
  const vs = Object.values(p.verification || {});
  if (vs.includes('FAILED')) return 'FAIL';
  if (p.kind === 'lead' && (!p.records.length) && (!p.crm || !p.crm.stage || p.crm.stage === 'new')) return 'PROSPECT';
  return 'NOT_ANCHORED';
}
function newProfile(kind, displayName, source, externalIds, crmStage) {
  const t = nowIso();
  const p = {
    id: rid('prf_'), kind: kind || 'business', displayName: String(displayName || '').slice(0, 200),
    source: source || 'manual',
    externalIds: Object.assign({ greatzLeadId: null, loadIds: [], invoiceIds: [], podIds: [] }, externalIds || {}),
    anchor: { state: 'PROSPECT', algorithm: 'SHA-256', digest: null, prevDigest: null, computedAt: t, mintedOnChain: false, chainRef: null },
    verification: { identity: 'UNVERIFIED', insurance: 'UNVERIFIED', authority: 'UNVERIFIED' },
    records: [], crm: { stage: crmStage || 'new', owner: '', updatedAt: t },
    audit: [], integrityFail: false, createdAt: t, updatedAt: t
  };
  p.anchor.digest = digestOf(profileDigestInput(p));
  p.anchor.state = deriveState(p);
  return p;
}
function findByExternal(doc, externalIds) {
  const all = Object.values(doc.profiles);
  if (externalIds.greatzLeadId) { const f = all.find((p) => p.externalIds.greatzLeadId === externalIds.greatzLeadId); if (f) return f; }
  for (const k of ['loadIds', 'invoiceIds', 'podIds']) {
    const vals = externalIds[k] || [];
    for (const v of vals) { const f = all.find((p) => (p.externalIds[k] || []).includes(v)); if (f) return f; }
  }
  return null;
}
function logEvent(doc, actor, action, p, digest) {
  doc.events.unshift({ ts: nowIso(), actor: actor || '', action, profileId: p ? p.id : null, digest: digest || (p ? p.anchor.digest : null) });
  if (doc.events.length > MAX_EVENTS) doc.events.length = MAX_EVENTS;
  if (p) { p.audit.push({ ts: nowIso(), actor: actor || '', action, digest: p.anchor.digest }); if (p.audit.length > 200) p.audit = p.audit.slice(-200); }
}
const pub = (p) => p; // profiles are returned whole: the record layer hides nothing, FAIL included.

// ---------- handler ----------
async function vault(ctx) {
  const q = ctx.query || {};
  const action = String(q.action || '');
  if (ctx.method === 'GET' && action === 'health') {
    return J(200, { ok: true, service: 'proof-vault', storage: store.configured() ? 'connected' : 'not_connected', algorithm: 'SHA-256', mintedOnChain: false, labels: ['PROSPECT', 'NOT_ANCHORED', 'FAIL', 'NOT MINTED ON-CHAIN'] });
  }
  if (ctx.method !== 'POST') return J(405, { error: 'method', message: 'Use POST (GET only for action=health).' });
  if (!store.configured()) return J(503, { error: 'no_storage', message: 'Connect storage to this project (see README). Vault records are not being written.' });
  let j = {}; try { j = JSON.parse(ctx.body || '{}'); } catch (e) {}
  const act = String(j.action || action || '');
  const email = syncMod._acct.normEmail(j.email), pin = String(j.pin == null ? '' : j.pin);
  const sessionTok = String(j.session == null ? '' : j.session).slice(0, 200);
  if (!syncMod._acct.emailOk(email)) return J(400, { error: 'bad_request', message: 'Enter a valid email address.' });
  if (!sessionTok && (pin.length < 4 || pin.length > 100)) return J(400, { error: 'bad_request', message: 'PIN must be 4 to 100 characters.' });
  try {
    const { rec } = await syncMod._acct.readAcct(email);
    const auth = require('./auth.js'); // lazy: no load cycle (auth reads sync's _acct)
    const pinGood = !!rec && syncMod._acct.pinOk(rec, pin);
    const sess = rec ? auth.verifySession(rec, sessionTok) : null;
    if (!rec || (!pinGood && !sess)) return J(401, { error: 'denied', message: 'Email or PIN did not match.' });
    if (rec.totp && rec.totp.enc && !sess) return J(401, { error: 'totp_required', message: 'Two-step verification is on for this account. Finish signing in first.' });

    if (act === 'ensure') {
      const externalIds = (j.externalIds && typeof j.externalIds === 'object') ? j.externalIds : {};
      if (j.greatzLeadId && !externalIds.greatzLeadId) externalIds.greatzLeadId = String(j.greatzLeadId);
      const out = await updateDoc(async (doc) => {
        let p = findByExternal(doc, externalIds);
        if (p) {
          // idempotent: merge new external ids / stage, never duplicate the profile
          for (const k of ['loadIds', 'invoiceIds', 'podIds']) for (const v of (externalIds[k] || [])) if (!p.externalIds[k].includes(v)) p.externalIds[k].push(v);
          if (externalIds.greatzLeadId && !p.externalIds.greatzLeadId) p.externalIds.greatzLeadId = externalIds.greatzLeadId;
          if (j.crmStage && j.crmStage !== p.crm.stage) { p.crm.stage = String(j.crmStage).slice(0, 60); p.crm.updatedAt = nowIso(); }
          if (j.displayName && !p.displayName) p.displayName = String(j.displayName).slice(0, 200);
          p.updatedAt = nowIso(); p.anchor.state = deriveState(p);
          return { profile: pub(p), created: false };
        }
        if (Object.keys(doc.profiles).length >= MAX_PROFILES) return { __skipWrite: true, full: true };
        p = newProfile(String(j.kind || 'lead').slice(0, 30), j.displayName, String(j.source || 'manual').slice(0, 40), externalIds, j.crmStage ? String(j.crmStage).slice(0, 60) : 'new');
        doc.profiles[p.id] = p;
        logEvent(doc, email, 'profile.ensure', p);
        return { profile: pub(p), created: true };
      });
      if (out.full) return J(507, { error: 'full', message: 'Profile store is full. Nothing was saved.' });
      return J(200, { ok: true, created: out.created, profile: out.profile });
    }

    if (act === 'get') {
      const { doc } = await readDoc();
      let p = j.id ? doc.profiles[String(j.id)] : null;
      if (!p && j.greatzLeadId) p = findByExternal(doc, { greatzLeadId: String(j.greatzLeadId) });
      if (!p) return J(404, { error: 'not_found', message: 'No Vault profile matches.' });
      return J(200, { ok: true, profile: pub(p) });
    }

    if (act === 'list') {
      const { doc } = await readDoc();
      let all = Object.values(doc.profiles);
      if (j.kind) all = all.filter((p) => p.kind === String(j.kind));
      if (j.state) all = all.filter((p) => deriveState(p) === String(j.state));
      all.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      const counts = { PROSPECT: 0, NOT_ANCHORED: 0, FAIL: 0 };
      for (const p of Object.values(doc.profiles)) counts[deriveState(p)]++;
      return J(200, { ok: true, counts, profiles: all.slice(0, 200).map(pub), events: doc.events.slice(0, 50) });
    }

    if (act === 'link') {
      const out = await updateDoc(async (doc) => {
        const p = j.id ? doc.profiles[String(j.id)] : (j.greatzLeadId ? findByExternal(doc, { greatzLeadId: String(j.greatzLeadId) }) : null);
        if (!p) return { __skipWrite: true, missing: true };
        for (const k of ['loadIds', 'invoiceIds', 'podIds']) { const v = j[k.replace('Ids', 'Id')]; if (v && !p.externalIds[k].includes(String(v))) p.externalIds[k].push(String(v)); }
        p.updatedAt = nowIso(); refreshDigest(p); p.anchor.state = deriveState(p);
        logEvent(doc, email, 'profile.link', p);
        return { profile: pub(p) };
      });
      if (out.missing) return J(404, { error: 'not_found', message: 'No Vault profile matches.' });
      return J(200, { ok: true, profile: out.profile });
    }

    if (act === 'seal') {
      const type = String(j.type || '').slice(0, 30);
      if (!['credential', 'insurance', 'claim', 'invoice', 'payment', 'contract', 'pod', 'form', 'document'].includes(type)) return J(400, { error: 'bad_request', message: 'Unknown record type.' });
      const out = await updateDoc(async (doc) => {
        let p = j.id ? doc.profiles[String(j.id)] : (j.greatzLeadId ? findByExternal(doc, { greatzLeadId: String(j.greatzLeadId) }) : null);
        if (!p && j.createProfile) {
          p = newProfile(String(j.kind || 'business').slice(0, 30), j.displayName, String(j.source || 'manual').slice(0, 40), j.greatzLeadId ? { greatzLeadId: String(j.greatzLeadId) } : {}, 'new');
          doc.profiles[p.id] = p;
        }
        if (!p) return { __skipWrite: true, missing: true };
        if (p.records.length >= MAX_RECORDS) return { __skipWrite: true, full: true };
        const payload = { profileId: p.id, type, summary: String(j.summary || '').slice(0, 2000), meta: (j.meta && typeof j.meta === 'object') ? j.meta : {}, fileId: j.fileId ? String(j.fileId).slice(0, 80) : null, fileDigest: j.fileDigest ? String(j.fileDigest).slice(0, 80) : null, at: nowIso() };
        const record = { id: rid('rec_'), type, digest: digestOf(payload), state: 'NOT_ANCHORED', fileId: payload.fileId, meta: payload.meta, payload, at: payload.at };
        p.records.push(record);
        if (type === 'pod' && payload.meta && payload.meta.loadId && !p.externalIds.podIds.includes(String(payload.meta.loadId))) p.externalIds.podIds.push(String(payload.meta.loadId));
        if (type === 'invoice' && payload.meta && payload.meta.invoiceId && !p.externalIds.invoiceIds.includes(String(payload.meta.invoiceId))) p.externalIds.invoiceIds.push(String(payload.meta.invoiceId));
        if (['credential', 'insurance', 'claim'].includes(type)) { const f = type === 'credential' ? 'identity' : type; if (p.verification[f] === 'UNVERIFIED') p.verification[f] = 'SUBMITTED'; }
        p.updatedAt = nowIso(); refreshDigest(p); p.anchor.state = deriveState(p);
        logEvent(doc, email, 'record.seal.' + type, p, record.digest);
        return { profile: pub(p), record };
      });
      if (out.missing) return J(404, { error: 'not_found', message: 'No Vault profile matches. Nothing was sealed.' });
      if (out.full) return J(507, { error: 'full', message: 'That profile already holds the maximum records. Nothing was sealed.' });
      return J(201, { ok: true, profile: out.profile, record: out.record });
    }

    if (act === 'verify') {
      const field = String(j.field || '');
      const value = String(j.value || '');
      if (!['identity', 'insurance', 'authority'].includes(field)) return J(400, { error: 'bad_request', message: 'Unknown verification field.' });
      if (!['SUBMITTED', 'VERIFIED', 'FAILED', 'UNVERIFIED'].includes(value)) return J(400, { error: 'bad_request', message: 'Unknown verification state.' });
      const out = await updateDoc(async (doc) => {
        const p = j.id ? doc.profiles[String(j.id)] : (j.greatzLeadId ? findByExternal(doc, { greatzLeadId: String(j.greatzLeadId) }) : null);
        if (!p) return { __skipWrite: true, missing: true };
        p.verification[field] = value; p.updatedAt = nowIso(); refreshDigest(p); p.anchor.state = deriveState(p);
        logEvent(doc, email, 'profile.verify.' + field + '=' + value, p);
        return { profile: pub(p) };
      });
      if (out.missing) return J(404, { error: 'not_found', message: 'No Vault profile matches.' });
      return J(200, { ok: true, profile: out.profile });
    }

    if (act === 'recompute') {
      const out = await updateDoc(async (doc) => {
        const results = [];
        for (const p of Object.values(doc.profiles)) {
          let bad = false;
          for (const r of p.records) { const d = digestOf(r.payload); if (d !== r.digest) { r.state = 'FAIL'; bad = true; } }
          const expect = digestOf(profileDigestInput(p));
          const digestOk = expect === p.anchor.digest;
          if (!digestOk || bad) p.integrityFail = true;
          p.anchor.state = deriveState(p);
          results.push({ id: p.id, digestOk, recordsOk: !bad, state: p.anchor.state });
        }
        logEvent(doc, email, 'vault.recompute', null, null);
        return { results };
      });
      return J(200, { ok: true, results: out.results });
    }

    return J(400, { error: 'bad_request', message: 'Unknown vault action.' });
  } catch (e) {
    return J(500, { error: 'server', message: 'Vault write failed: ' + String(e && e.message || e).slice(0, 200) });
  }
}

module.exports = { vault, canon, digestOf, _test: { setStore: (s) => { _testStore = s; }, newProfile, deriveState } };
