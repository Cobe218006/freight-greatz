'use strict';
/* Leads Bank + account sync (Supabase) — supabase/client/leads-supabase.js
 * and supabase/client/sync-supabase.js against the in-memory mock.
 *
 * What is being pinned down:
 *   - The bank reads ONLY the signed-in owner's rows and maps them into the
 *     app lead shape (bankKey set, so "My leads (Freight Greatz CRM)" picks
 *     them up; temperature carried from the record's own stamp).
 *   - No user -> not_signed_in; unknown/missing table -> not_connected.
 *     Nothing is faked in either case.
 *   - Writes are one-lead-one-record: a second upsert of the same id
 *     updates in place (created:false), never duplicates.
 *   - leadToRow never upgrades a temperature from a numeric score alone,
 *     folds an email into contact (the schema has no email column), keeps
 *     only http(s) source URLs in source_url, and refuses id-less leads.
 *   - app_state sync round-trips: save -> load returns the same state and
 *     savedAt; a second save overwrites the same single row (newest wins);
 *     load with no row answers state:null (not an error).
 */
const assert = require('assert');
const { createMockSupabase } = require('./mock-supabase');
const LEADS = require('../client/leads-supabase');
const SYNCSB = require('../client/sync-supabase');

const OWNER = { id: 'user-1', email: 'owner@example.com' };
const OTHER = { id: 'user-2', email: 'other@example.com' };

function seedLeads(client) {
  client._store.leads.push(
    { id: 'FG-20261229-001', owner_id: OWNER.id, name: 'Crossroads Courier', type: 'Courier overflow', source: 'Direct listing', source_url: null, city: 'Las Vegas', state: 'NV', reason: 'Hiring courier overflow', why: null, who: null, where_from: null, moving_freight: null, paying_good: null, clean_fit: null, phone: '(702) 912-5770', website: null, contact: null, heat: 70, temperature: 'HOT', stage: 'new', profile_id: null, lead_date: '2026-12-29', created_at: '2026-12-29T15:00:00Z', updated_at: '2026-12-29T15:00:00Z' },
    { id: 'crm-12', owner_id: OWNER.id, name: 'Pipeline Co', type: 'Delivery', source: 'https://example.com/post', source_url: 'https://example.com/post', city: 'Phoenix', state: 'AZ', reason: '', why: null, who: null, where_from: null, moving_freight: null, paying_good: null, clean_fit: null, phone: null, website: null, contact: null, heat: null, temperature: 'INCOMPLETE', stage: 'new', profile_id: null, lead_date: '2026-11-30', created_at: '2026-11-30T15:00:00Z', updated_at: '2026-11-30T15:00:00Z' },
    { id: 'FG-20261229-002', owner_id: OTHER.id, name: 'Not Yours LLC', type: 'Courier', source: 'x', source_url: null, city: 'Reno', state: 'NV', reason: '', why: null, who: null, where_from: null, moving_freight: null, paying_good: null, clean_fit: null, phone: null, website: null, contact: null, heat: 90, temperature: 'HOT', stage: 'new', profile_id: null, lead_date: '2026-12-29', created_at: '2026-12-29T15:00:00Z', updated_at: '2026-12-29T15:00:00Z' }
  );
}

const cases = [
  { name: 'leads: fetch returns only the owner\'s rows, mapped to the app shape', fn: async () => {
      const c = createMockSupabase(OWNER); seedLeads(c);
      const r = await LEADS.fetchLeads(c, OWNER.id);
      assert.strictEqual(r.ok, true);
      assert.strictEqual(r.leads.length, 2);
      const hot = r.leads.find((l) => l.id === 'FG-20261229-001');
      assert.strictEqual(hot.bankKey, 'FG-20261229-001');
      assert.strictEqual(hot.key, 'FG-20261229-001');
      assert.strictEqual(hot.temperature, 'HOT');
      assert.strictEqual(hot.score, 70);
      assert.strictEqual(hot.date, '2026-12-29');
      assert.strictEqual(hot.phone, '(702) 912-5770');
      const inc = r.leads.find((l) => l.id === 'crm-12');
      assert.strictEqual(inc.temperature, 'INCOMPLETE');
      assert.strictEqual(inc.score, null);
  } },
  { name: 'leads: fetch with no user is not_signed_in, reads nothing', fn: async () => {
      const c = createMockSupabase(null); seedLeads(c);
      const r = await LEADS.fetchLeads(c, null);
      assert.strictEqual(r.ok, false);
      assert.strictEqual(r.error, 'not_signed_in');
  } },
  { name: 'leads: missing table is not_connected, never a fake empty bank', fn: async () => {
      const c = createMockSupabase(OWNER);
      const realFrom = c.from.bind(c);
      c.from = (t) => { if (t === 'leads') throw new Error('relation "public.leads" does not exist'); return realFrom(t); };
      const r = await LEADS.fetchLeads(c, OWNER.id);
      assert.strictEqual(r.ok, false);
      assert.strictEqual(r.error, 'not_connected');
  } },
  { name: 'leads: upsert creates once, then updates the same record', fn: async () => {
      const c = createMockSupabase(OWNER);
      const lead = { bankKey: 'FG-20261230-001', name: 'New Co', city: 'Las Vegas', state: 'NV', heat: 'WARM', score: 55, reason: 'Overflow posted' };
      const a = await LEADS.upsertLead(c, OWNER.id, lead);
      assert.strictEqual(a.ok, true); assert.strictEqual(a.created, true);
      const b = await LEADS.upsertLead(c, OWNER.id, Object.assign({}, lead, { stage: 'Quoted' }));
      assert.strictEqual(b.ok, true); assert.strictEqual(b.created, false);
      assert.strictEqual(c._store.leads.length, 1);
      assert.strictEqual(c._store.leads[0].stage, 'Quoted');
      assert.strictEqual(c._store.leads[0].owner_id, OWNER.id);
      assert.strictEqual(c._store.leads[0].temperature, 'WARM');
      assert.strictEqual(c._store.leads[0].heat, 55);
  } },
  { name: 'leads: leadToRow never upgrades temperature from a score alone', fn: async () => {
      const row = LEADS.leadToRow({ bankKey: 'x1', name: 'Scored', score: 95 }, OWNER.id);
      assert.strictEqual(row.temperature, 'INCOMPLETE');
      assert.strictEqual(row.heat, 95);
      const stamped = LEADS.leadToRow({ bankKey: 'x2', name: 'Stamped', score: 95, heat: 'HOT' }, OWNER.id);
      assert.strictEqual(stamped.temperature, 'HOT');
  } },
  { name: 'leads: leadToRow folds email into contact and gates source_url to http(s)', fn: async () => {
      const row = LEADS.leadToRow({ bankKey: 'x3', name: 'Fold', contact: 'Sam', email: 'sam@example.com', sourceUrl: 'Glassdoor board (prose, not a URL)' }, OWNER.id);
      assert.strictEqual(row.contact, 'Sam · sam@example.com');
      assert.strictEqual(row.source_url, null);
      const row2 = LEADS.leadToRow({ bankKey: 'x4', name: 'Fold2', sourceUrl: 'https://example.com/jobs' }, OWNER.id);
      assert.strictEqual(row2.source_url, 'https://example.com/jobs');
  } },
  { name: 'leads: id-less lead is refused, not written', fn: async () => {
      const c = createMockSupabase(OWNER);
      const r = await LEADS.upsertLead(c, OWNER.id, { name: 'No Id Co' });
      assert.strictEqual(r.ok, false);
      assert.strictEqual(r.error, 'no_id');
      assert.strictEqual(c._store.leads.length, 0);
  } },
  { name: 'leads: import counts created vs already-on-file honestly', fn: async () => {
      const c = createMockSupabase(OWNER); seedLeads(c);
      const r = await LEADS.importLeads(c, OWNER.id, [
        { bankKey: 'FG-20261229-001', name: 'Crossroads Courier' },
        { bankKey: 'FG-20261230-009', name: 'Fresh Co', heat: 'HOT', score: 80 }
      ]);
      assert.strictEqual(r.ok, true);
      assert.strictEqual(r.imported, 1);
      assert.strictEqual(r.existing, 1);
      assert.strictEqual(r.failed, 0);
      assert.strictEqual(c._store.leads.filter((x) => x.owner_id === OWNER.id).length, 3);
  } },
  { name: 'sync: save then load round-trips the state, one row, newest wins', fn: async () => {
      const c = createMockSupabase(OWNER);
      const s1 = await SYNCSB.saveState(c, OWNER.id, { profile: { name: 'JC' }, n: 1 });
      assert.strictEqual(s1.r.ok, true);
      assert.ok(s1.j.savedAt);
      const l1 = await SYNCSB.loadState(c, OWNER.id);
      assert.strictEqual(l1.r.ok, true);
      assert.deepStrictEqual(l1.j.state, { profile: { name: 'JC' }, n: 1 });
      assert.strictEqual(l1.j.hasState, true);
      const s2 = await SYNCSB.saveState(c, OWNER.id, { profile: { name: 'JC' }, n: 2 });
      assert.strictEqual(s2.r.ok, true);
      assert.strictEqual(c._store.app_state.length, 1);
      const l2 = await SYNCSB.loadState(c, OWNER.id);
      assert.strictEqual(l2.j.state.n, 2);
  } },
  { name: 'sync: load with no saved copy answers state:null, not an error', fn: async () => {
      const c = createMockSupabase(OWNER);
      const l = await SYNCSB.loadState(c, OWNER.id);
      assert.strictEqual(l.r.ok, true);
      assert.strictEqual(l.j.state, null);
      assert.strictEqual(l.j.hasState, false);
  } },
  { name: 'sync: no user is a truthful 401; missing table is not_connected with the fix named', fn: async () => {
      const c = createMockSupabase(null);
      const s = await SYNCSB.saveState(c, null, {});
      assert.strictEqual(s.r.ok, false);
      assert.strictEqual(s.r.status, 401);
      const c2 = createMockSupabase(OWNER);
      const realFrom = c2.from.bind(c2);
      c2.from = (t) => { if (t === 'app_state') throw new Error('relation "public.app_state" does not exist'); return realFrom(t); };
      const s2 = await SYNCSB.saveState(c2, OWNER.id, {});
      assert.strictEqual(s2.r.ok, false);
      assert.strictEqual(s2.j.error, 'not_connected');
      assert.ok(/0003/.test(s2.j.message));
  } }
];

module.exports = { cases };
