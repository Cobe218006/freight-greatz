'use strict';
/* Public profile directory tests — supabase/client/profile-directory.js
 * against the in-memory mock client (migration 0002's tables).
 *
 * The mock's public_profile_directory array stands in for the SQL view's
 * output rows (listed cards only), exactly as Postgres would return them.
 * The points under test: publish writes ONLY the owner's public card,
 * search returns ONLY whitelisted public fields, and a project where
 * migration 0002 has not been run answers not_connected — never a fake
 * directory.
 */
const { createMockSupabase } = require('./mock-supabase');
const DIR = require('../client/profile-directory');

const OWNER = { id: '11111111-2222-3333-4444-555555555555', email: 'owner@example.com' };

const cases = [];
function test(name, fn) { cases.push({ name, fn }); }
function eq(a, b, what) {
  if (a !== b) throw new Error((what || 'value') + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
}
function ok(v, what) { if (!v) throw new Error('expected truthy: ' + (what || '')); }

const mock = createMockSupabase(OWNER);
const CARD = {
  vault_profile_id: 'prf_abc', profile_type: 'both', person_name: 'JC Majors',
  company_name: 'Freight Greatz', headline: 'Same-day light freight — Las Vegas',
  city: 'Las Vegas', service_area: 'Las Vegas · Henderson', phone: '(702) 279-7682',
  website: 'https://freightgreatz.com', photo_ref: null, logo_ref: null,
  credential_count: 2, trust_state: 'NOT_ANCHORED', is_public: true
};

test('publish inserts the owner card with public fields only', async () => {
  const r = await DIR.publish(mock, OWNER.id, Object.assign({ secret_note: 'never publish this' }, CARD));
  eq(r.ok, true, 'publish ok'); eq(r.listed, true, 'listed');
  eq(mock._store.public_profiles.length, 1, 'one card row');
  const row = mock._store.public_profiles[0];
  eq(row.owner_id, OWNER.id, 'owner on the row');
  eq(row.company_name, 'Freight Greatz', 'company on the card');
  eq(row.secret_note, undefined, 'non-public field stripped');
  eq(row.trust_state, 'NOT_ANCHORED', 'trust state as-is');
});

test('publish again updates the same card (no duplicate)', async () => {
  const r = await DIR.publish(mock, OWNER.id, Object.assign({}, CARD, { credential_count: 3, headline: 'Emergency light freight — Las Vegas' }));
  eq(r.ok, true, 'publish ok');
  eq(mock._store.public_profiles.length, 1, 'still one card row');
  eq(mock._store.public_profiles[0].credential_count, 3, 'count updated');
  eq(mock._store.public_profiles[0].headline, 'Emergency light freight — Las Vegas', 'headline updated');
});

test('publish clamps an invented trust state back to NOT_ANCHORED', async () => {
  const r = await DIR.publish(mock, OWNER.id, Object.assign({}, CARD, { trust_state: 'ANCHORED' }));
  eq(r.ok, true, 'publish ok');
  eq(mock._store.public_profiles[0].trust_state, 'NOT_ANCHORED', 'ANCHORED is never issued');
});

test('search returns listed rows, whitelisted fields only, query-filtered', async () => {
  mock._store.public_profile_directory.push(
    { vault_profile_id: 'prf_abc', profile_type: 'both', person_name: 'JC Majors', company_name: 'Freight Greatz', headline: 'Emergency light freight — Las Vegas', city: 'Las Vegas', service_area: 'Las Vegas · Henderson', phone: '(702) 279-7682', website: '', photo_ref: null, logo_ref: null, credential_count: 3, trust_state: 'NOT_ANCHORED', updated_at: '2026-12-30T00:00:00Z', owner_id: 'MUST-NOT-LEAK', is_public: true },
    { vault_profile_id: 'prf_xyz', profile_type: 'company', person_name: '', company_name: 'Desert Movers', headline: 'Household moves', city: 'Phoenix', service_area: 'Phoenix', phone: '', website: '', photo_ref: null, logo_ref: null, credential_count: 0, trust_state: 'PROSPECT', updated_at: '2026-12-30T00:00:00Z', owner_id: 'MUST-NOT-LEAK', is_public: true }
  );
  const all = await DIR.search(mock, '');
  eq(all.ok, true, 'search ok'); eq(all.rows.length, 2, 'both listed rows');
  eq(all.rows[0].owner_id, undefined, 'owner_id stripped by the whitelist');
  eq(all.rows[0].is_public, undefined, 'is_public stripped by the whitelist');
  const lv = await DIR.search(mock, 'las vegas');
  eq(lv.rows.length, 1, 'city filter'); eq(lv.rows[0].company_name, 'Freight Greatz', 'the Vegas row');
  const none = await DIR.search(mock, 'no-such-place');
  eq(none.rows.length, 0, 'no invented matches');
});

test('migration not run -> search and publish answer not_connected', async () => {
  const bare = createMockSupabase(OWNER);
  delete bare._store.public_profile_directory;
  delete bare._store.public_profiles;
  const s = await DIR.search(bare, 'x');
  eq(s.ok, false, 'search not ok'); eq(s.error, 'not_connected', 'search not_connected');
  const p = await DIR.publish(bare, OWNER.id, CARD);
  eq(p.ok, false, 'publish not ok'); eq(p.error, 'not_connected', 'publish not_connected');
});

module.exports = { cases };
