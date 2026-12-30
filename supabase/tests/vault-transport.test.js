'use strict';
/* Vault transport tests — the v2 handler suite (14/14 in
 * ~/workspace/anchor-merge-v2/REPORT.md) ported to the Supabase transport
 * (supabase/client/vault-supabase.js) against the in-memory mock client.
 *
 * Port notes (honest): the v2 suite's "wrong-PIN 401" case tested the /api
 * handler's own auth layer. The Supabase transport has no PIN layer — auth
 * is Supabase Auth + RLS — so that case is replaced here by its transport
 * equivalent: every action answers not_connected (and writes nothing) when
 * the device is not configured. All other v2 cases map 1:1.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createMockSupabase } = require('./mock-supabase');

const OWNER = { id: '11111111-2222-3333-4444-555555555555', email: 'owner@example.com' };

function loadTransport(mock, configured) {
  const sandbox = {
    console, TextEncoder, crypto, Promise, Object, Array, JSON, String, Date, Math
  };
  sandbox.window = {
    FG_SUPABASE: {
      configured: () => configured,
      client: () => mock
    }
  };
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(__dirname, '..', 'client', 'vault-supabase.js'), 'utf8');
  vm.runInContext(src, sandbox, { filename: 'vault-supabase.js' });
  return sandbox.window.FGV_SUPABASE;
}

const cases = [];
function test(name, fn) { cases.push({ name, fn }); }
function eq(a, b, what) {
  if (a !== b) throw new Error((what || 'value') + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
}
function ok(v, what) { if (!v) throw new Error('expected truthy: ' + (what || '')); }

// Shared scenario state (cases run in order, like the v2 suite).
const mock = createMockSupabase(OWNER);
const V = loadTransport(mock, true);
let profile = null, digest0 = null;

test('canonical digest vector matches lib/vault.js (830c7b7f…1d44d)', async () => {
  const d = await V._rules.digestOf({ b: 1, a: { d: [1, 2], c: 'x' } });
  eq(d, '830c7b7f8c79059841a32e4738f35625c6e5bb256f2821b221cadaef7411d44d', 'digest vector');
  eq(V._rules.canon({ b: 1, a: { d: [1, 2], c: 'x' } }), '{"a":{"c":"x","d":[1,2]},"b":1}', 'canon');
});

test('health reports connected storage, mintedOnChain=false', async () => {
  const h = await V.health();
  eq(h.ok, true, 'health ok'); eq(h.storage, 'connected', 'health storage');
  eq(h.mintedOnChain, false, 'health mintedOnChain');
});

test('not configured -> not_connected, nothing written', async () => {
  const off = loadTransport(createMockSupabase(OWNER), false);
  const r = await off.ensure({ kind: 'lead', displayName: 'X', externalIds: { greatzLeadId: 'L-off' } });
  eq(r.ok, false, 'ok'); eq(r.error, 'not_connected', 'error');
  const h = await off.health(); eq(h.storage, 'not_connected', 'health storage off');
});

test('ensure creates a PROSPECT profile, mintedOnChain=false', async () => {
  const r = await V.ensure({ kind: 'lead', displayName: 'Acme Parts', source: 'test', externalIds: { greatzLeadId: 'lead-1' }, crmStage: 'new' });
  eq(r.ok, true, 'ok'); eq(r.created, true, 'created');
  profile = r.profile; digest0 = profile.anchor.digest;
  ok(/^prf_/.test(profile.id), 'profile id prefix');
  eq(profile.anchor.state, 'PROSPECT', 'state'); eq(profile.anchor.mintedOnChain, false, 'mintedOnChain');
  eq(profile.verification.identity, 'UNVERIFIED', 'identity default');
  eq(mock._store.vault_profiles.length, 1, 'one profile row');
  eq(mock._store.vault_profiles[0].minted_on_chain, false, 'row minted_on_chain');
});

test('ensure is idempotent by greatzLeadId', async () => {
  const r = await V.ensure({ kind: 'lead', displayName: 'Acme Parts', externalIds: { greatzLeadId: 'lead-1' }, crmStage: 'working' });
  eq(r.created, false, 'created'); eq(r.profile.id, profile.id, 'same profile');
  eq(r.profile.crm.stage, 'working', 'stage merged');
  eq(mock._store.vault_profiles.length, 1, 'still one row');
});

test('seal POD -> NOT_ANCHORED record, prevDigest chain, podIds link', async () => {
  const r = await V.seal({ greatzLeadId: 'lead-1', type: 'pod', summary: 'POD signed', meta: { loadId: 'LD-1' } });
  eq(r.ok, true, 'ok'); eq(r.record.state, 'NOT_ANCHORED', 'record state');
  eq(r.profile.anchor.prevDigest, digest0, 'prevDigest = previous profile digest');
  ok(r.profile.anchor.digest && r.profile.anchor.digest !== digest0, 'digest advanced');
  ok(r.profile.externalIds.podIds.includes('LD-1'), 'podIds linked');
  eq(mock._store.vault_records.length, 1, 'one record row');
  profile = r.profile;
});

test('seal invoice + invoiceIds link', async () => {
  const r = await V.seal({ id: profile.id, type: 'invoice', summary: 'Invoice INV-9', meta: { invoiceId: 'INV-9' } });
  eq(r.ok, true, 'ok');
  ok(r.profile.externalIds.invoiceIds.includes('INV-9'), 'invoiceIds linked');
  eq(r.profile.records.length, 2, 'two records');
  profile = r.profile;
});

test('seal insurance -> verification insurance SUBMITTED', async () => {
  const r = await V.seal({ id: profile.id, type: 'insurance', summary: 'COI uploaded', meta: {} });
  eq(r.profile.verification.insurance, 'SUBMITTED', 'insurance submitted');
  profile = r.profile;
});

test('verify FAILED -> profile state FAIL (visible)', async () => {
  const r = await V.verify({ id: profile.id, field: 'insurance', value: 'FAILED' });
  eq(r.profile.anchor.state, 'FAIL', 'state FAIL');
  eq(V._rules.deriveState(r.profile), 'FAIL', 'derived FAIL');
  profile = r.profile;
});

test('verify VERIFIED clears FAIL', async () => {
  const r = await V.verify({ id: profile.id, field: 'insurance', value: 'VERIFIED' });
  eq(r.profile.anchor.state, 'NOT_ANCHORED', 'state cleared to NOT_ANCHORED');
  profile = r.profile;
});

test('recompute on clean data -> all OK', async () => {
  const r = await V.recompute();
  eq(r.ok, true, 'ok');
  const mine = r.results.filter((x) => x.id === profile.id)[0];
  ok(mine, 'result present'); eq(mine.digestOk, true, 'digestOk'); eq(mine.recordsOk, true, 'recordsOk');
  eq(mine.state, 'NOT_ANCHORED', 'state');
});

test('tampered record payload -> recompute FAILs the record and the profile', async () => {
  const row = mock._store.vault_records.find((x) => x.profile_id === profile.id && x.type === 'pod');
  row.payload.summary = 'TAMPERED';
  const r = await V.recompute();
  const mine = r.results.filter((x) => x.id === profile.id)[0];
  eq(mine.recordsOk, false, 'recordsOk false'); eq(mine.state, 'FAIL', 'state FAIL');
  const stored = mock._store.vault_records.find((x) => x.id === row.id);
  eq(stored.state, 'FAIL', 'record row flipped to FAIL');
  const pr = mock._store.vault_profiles.find((x) => x.id === profile.id);
  eq(pr.integrity_fail, true, 'integrity_fail persisted'); eq(pr.anchor_state, 'FAIL', 'profile row FAIL');
});

test('list counts include FAIL; get by greatzLeadId finds the profile', async () => {
  const r = await V.list({});
  eq(r.counts.FAIL, 1, 'FAIL count'); eq(r.profiles.length, 1, 'profiles listed');
  ok(Array.isArray(r.events) && r.events.length > 0, 'events listed');
  const g = await V.get({ greatzLeadId: 'lead-1' });
  eq(g.ok, true, 'get ok'); eq(g.profile.id, profile.id, 'get id');
  eq(g.profile.records.filter((x) => x.state === 'FAIL').length, 1, 'FAIL record visible in profile');
});

test('own profile round trip: ensure person -> seal credential -> get shows it, NOT_ANCHORED', async () => {
  const e = await V.ensure({ kind: 'person', displayName: 'JC Majors', source: 'my-profile', externalIds: { greatzLeadId: '__self__' }, crmStage: 'active' });
  eq(e.ok, true, 'ensure ok'); eq(e.created, true, 'own profile created');
  eq(e.profile.kind, 'person', 'kind person'); eq(e.profile.anchor.mintedOnChain, false, 'mintedOnChain false');
  const s = await V.seal({ greatzLeadId: '__self__', type: 'credential', summary: 'USDOT operating authority', meta: { ownProfile: true, issuer: 'FMCSA' } });
  eq(s.ok, true, 'seal ok'); eq(s.record.type, 'credential', 'record type');
  eq(s.record.state, 'NOT_ANCHORED', 'credential NOT_ANCHORED');
  ok(/^[0-9a-f]{64}$/.test(s.record.digest), 'credential digest is SHA-256 hex');
  eq(s.profile.verification.identity, 'SUBMITTED', 'credential seal submits identity');
  const g = await V.get({ greatzLeadId: '__self__' });
  eq(g.ok, true, 'get ok'); eq(g.profile.records.length, 1, 'one record on the profile');
  eq(g.profile.records[0].payload.summary, 'USDOT operating authority', 'credential summary round-trips');
  eq(g.profile.anchor.state, 'NOT_ANCHORED', 'own profile NOT_ANCHORED — never upgraded');
  const e2 = await V.ensure({ kind: 'person', displayName: 'JC Majors', source: 'my-profile', externalIds: { greatzLeadId: '__self__' }, crmStage: 'active' });
  eq(e2.created, false, 'own ensure idempotent'); eq(e2.profile.id, e.profile.id, 'same own profile');
});

test('seal to a missing profile -> not_found, nothing sealed', async () => {
  const before = mock._store.vault_records.length;
  const r = await V.seal({ greatzLeadId: 'no-such-lead', type: 'pod', summary: 'x', meta: {} });
  eq(r.ok, false, 'ok'); eq(r.error, 'not_found', 'error');
  eq(mock._store.vault_records.length, before, 'no record written');
  const g = await V.get({ greatzLeadId: 'no-such-lead' });
  eq(g.ok, false, 'get missing ok'); eq(g.error, 'not_found', 'get missing error');
});

module.exports = { cases };
