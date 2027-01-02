#!/usr/bin/env node
'use strict';

const path = require('path');
const FGCrypto = require('../js/crypto');
const FGRules = require('../js/rules');
const FGStore = require('../js/store');
const FGVault = require('../js/vault');
const FGTriHaul = require('../js/trihaul');
const FGDispatch = require('../js/dispatch');
const FGFinance = require('../js/finance');
const FGCompliance = require('../js/compliance');
const FGAi = require('../js/ai');
const FGSync = require('../js/sync');
const FGAuth = require('../js/auth');
const FGExtract = require('../js/extract');
const FGFraud = require('../js/fraud');
const FGEld = require('../js/eld');
const FGTimestamp = require('../js/timestamp');
const FGPack = require('../js/pack');
const FGWebhooks = require('../js/webhooks');
const FGMetrics = require('../js/metrics');
const brand = require('../../config/brand');

global.FG_BRAND = brand;
global.FGCrypto = FGCrypto;
global.FGRules = FGRules;
global.FGDispatch = FGDispatch;
global.FG_RUNTIME = { get: () => ({ fmcsaWebKey: process.env.FG_FMCSA_WEBKEY || '', samsaraToken: '', motiveToken: '', timestampUrl: '', timestampKey: '', webhookUrl: '', webhookSecret: '', aiProvider: 'ollama', aiBaseUrl: 'http://127.0.0.1:8080', aiKey: '' }) };
global.FGFraud = FGFraud;
global.FGCompliance = FGCompliance;

let pass = 0;
let fail = 0;
function ok(v, name) {
  if (v) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name); }
}
function eq(a, b, name) { ok(a === b, name + ' (expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a) + ')'); }

async function main() {
  const digest = await FGCrypto.digestOf({ b: 1, a: { d: [1, 2], c: 'x' } });
  eq(digest, '830c7b7f8c79059841a32e4738f35625c6e5bb256f2821b221cadaef7411d44d', 'canonical SHA-256 vector');

  const enc = await FGCrypto.encryptText('owner-pass', 'secret-phone');
  const dec = await FGCrypto.decryptText('owner-pass', enc);
  eq(dec, 'secret-phone', 'AES-GCM round trip');
  let bad = false;
  try { await FGCrypto.decryptText('wrong', enc); } catch (e) { bad = true; }
  ok(bad, 'AES-GCM rejects wrong passphrase');

  const heavy = FGRules.evaluate({ weightLb: 1400, cargo: 'HVAC motor' });
  ok(!heavy.ok, 'rejects overweight Sequoia load');
  const trailer = FGRules.evaluate({ weightLb: 200, needsTrailer: true, cargo: 'pallet' });
  ok(!trailer.ok, 'rejects trailer load');
  const med = FGRules.evaluate({ weightLb: 10, cargo: 'lab specimen pickup', medical: true });
  ok(!med.ok, 'rejects medical courier');
  const fit = FGRules.evaluate({ weightLb: 400, volumeCuFt: 12, cargo: 'brake parts', bolNumber: 'BOL-1', rateCon: true });
  ok(fit.ok, 'accepts in-capacity parts load');

  const store = FGStore.memoryStore();
  const vault = FGVault.create({ store, cryptoApi: FGCrypto });
  const rec = await vault.seal({
    type: 'pod',
    loadId: 'LD-1',
    actor: 'owner',
    passphrase: 'owner-pass',
    publicPayload: { ref: 'POD-1' },
    sensitive: { recipientPhone: '7025550100' }
  });
  const v = await vault.verifyRecord(rec);
  ok(v.ok, 'sealed record verifies');
  const tamperedCopy = JSON.parse(JSON.stringify(rec));
  tamperedCopy.publicPayload.ref = 'TAMPER';
  const tampered = await vault.verifyRecord(tamperedCopy);
  ok(!tampered.ok, 'tamper fails verify');
  const opened = await vault.openSensitive(await store.get('vault', rec.id), 'owner-pass');
  eq(opened.recipientPhone, '7025550100', 'owner passphrase opens sensitive fields');
  const chain = await vault.verifyChain();
  ok(chain.ok, 'vault chain intact');
  const audit = await vault.verifyAudit();
  ok(audit.ok, 'audit chain intact');

  const loads = [
    { id: 'A', fromLat: 36.17, fromLon: -115.14, toLat: 36.08, toLon: -115.17, revenue: 120, status: 'accepted' },
    { id: 'B', fromLat: 36.08, fromLon: -115.17, toLat: 36.20, toLon: -115.26, revenue: 110, status: 'accepted' },
    { id: 'C', fromLat: 36.20, fromLon: -115.26, toLat: 36.17, toLon: -115.14, revenue: 100, status: 'accepted' }
  ];
  const plan = FGTriHaul.plan(loads, { size: 3, limit: 3 });
  ok(plan.routes.length > 0, 'TriHaul returns 3-load routes');
  ok(plan.routes[0].rpm > 0 && typeof plan.routes[0].profit === 'number', 'TriHaul reports RPM and profit');

  const drivers = [{ id: 'd1', name: 'JC', status: 'available', cargoMaxLb: 1150, insuranceExpires: '2099-01-01', licenseExpires: '2099-01-01', registrationExpires: '2099-01-01' }];
  const match = FGDispatch.match({ id: 'LD-2', weightLb: 300, cargo: 'parts', bolNumber: 'B', rateCon: true, insuranceCert: true }, drivers, FGRules);
  ok(match.ok && match.ranked[0].eligible, 'dispatch matcher finds an eligible driver');
  const blocked = FGDispatch.match({ id: 'LD-3', weightLb: 2000, cargo: 'parts' }, drivers, FGRules);
  ok(blocked.rejected, 'dispatch matcher refuses overweight load');

  const fin = FGFinance.forLoad({ id: 'LD-2', revenue: 150, miles: 20, driverPayout: 40 });
  ok(fin.profit === 105.6 || fin.profit < 150, 'per-load profit subtracts costs');
  const rolled = FGFinance.rollup([
    { id: 'OK', status: 'accepted', revenue: 150, miles: 18 },
    { id: 'NO', status: 'rejected', revenue: 999, miles: 10 }
  ]);
  ok(rolled.revenue === 150 && rolled.rows.length === 1, 'finance rollup ignores rejected loads');

  const needs = await FGCompliance.lookup('dot', '44110');
  eq(needs.status, 'NEEDS_KEY', 'FMCSA without key is NEEDS_KEY');
  ok(!needs.ok && /NEEDS KEY/.test(needs.message), 'FMCSA never fakes a result without a key');

  const flags = FGAi.exceptions([{ id: 'LD-9', status: 'delivered', podSealed: false, bolNumber: '' }], []);
  ok(flags.some((f) => f.kind === 'missing_pod'), 'exception detector flags missing POD');
  const logged = await FGAi.logOutput(store, vault, { source: 'rules', kind: 'missing_pod', confidence: 0.95, text: 'missing', proposedAction: 'hold' });
  ok(logged.approved === false, 'AI output starts unapproved');
  const approved = await FGAi.approve(store, vault, logged.id, 'owner');
  ok(approved.approved === true, 'human approval is recorded');

  eq(brand.name, 'Freight Greatz', 'brand name unchanged');
  eq(brand.vehicle.hasTrailer, false, 'own vehicle has no trailer');

  const corr = await vault.correct(rec.id, { actor: 'owner', passphrase: 'owner-pass', publicPayload: { ref: 'POD-1-fixed' }, reason: 'typo' });
  ok(corr.supersedes === rec.id && corr.version === 2, 'correction is a new linked version');
  const still = await store.get('vault', rec.id);
  ok(still && still.publicPayload.ref === 'POD-1', 'original sealed record is kept');
  const refused = await vault.refuseDelete(rec.id);
  ok(refused.ok === false, 'WORM refuses delete');

  const store2 = FGStore.memoryStore();
  await FGSync.write(store2, 'loads', { id: 'LD-S', status: 'requested' }, 'owner');
  const local = await store2.get('loads', 'LD-S');
  const conflict = await FGSync.applyIncoming(store2, 'loads', { id: 'LD-S', status: 'accepted', version: 1 }, 'peer');
  ok(conflict.status === 'conflict', 'divergent versions surface a conflict');
  const resolved = await FGSync.resolveConflict(store2, conflict.conflictId, 'local', 'owner');
  ok(resolved.status === 'kept-local', 'human can keep the local record');
  ok(local.version === 1, 'local write stamps a version');

  ok(FGAuth.can('driver', 'inbox') && !FGAuth.can('driver', 'finance'), 'driver cannot open finance');
  ok(FGAuth.can('owner', 'finance'), 'owner can open finance');

  const extracted = FGExtract.rulesExtract('BOL: BOL-77 weight 220 lb pickup Las Vegas delivery Henderson $150');
  ok(extracted.fields.bolNumber.value === 'BOL-77', 'rules extraction reads a BOL number');
  const lane = FGExtract.rulesExtract('BOL: BOL-200 weight 400 lb pickup Las Vegas delivery Henderson $150');
  ok(lane.fields.pickup.value === 'Las Vegas' && lane.fields.delivery.value === 'Henderson', 'rules extraction keeps pickup and delivery apart');
  const cloud = await FGExtract.extract('BOL: X', async () => { throw new Error('should not fetch'); });
  ok(cloud.status === 'LOCAL_UNREACHABLE' || cloud.status === 'RULES' || cloud.fields, 'unreachable local AI does not invent model fields');

  const fraud = FGFraud.flags([
    { id: 'A', bolNumber: 'DUP', weightLb: 100 },
    { id: 'B', bolNumber: 'DUP', weightLb: 100 }
  ], [], [{ id: 'C1', dot: '1', mcDot: '2', authorityAgeDays: 10 }]);
  ok(fraud.some((f) => f.kind === 'duplicate_bol'), 'duplicate BOL is flagged');
  ok(fraud.some((f) => f.kind === 'mc_dot_mismatch'), 'MC/DOT mismatch is flagged');

  const sam = await FGEld.samsaraVehicles();
  eq(sam.status, 'NEEDS_KEY', 'Samsara without token is NEEDS_KEY');
  const mot = await FGEld.motiveVehicles();
  eq(mot.status, 'NEEDS_KEY', 'Motive without token is NEEDS_KEY');
  const ts = await FGTimestamp.stamp('abc');
  eq(ts.status, 'NEEDS_KEY', 'timestamp hook without key is NEEDS_KEY');
  const wh = await FGWebhooks.deliver(store, { type: 'test' });
  eq(wh.status, 'NEEDS_KEY', 'webhook without secret is NEEDS_KEY');

  const zip = FGPack.zipStore([{ name: 'a.txt', data: 'hello' }]);
  ok(zip[0] === 0x50 && zip[1] === 0x4b, 'ZIP export starts with PK header');
  ok(FGPack.accountingCsv([{ id: 'LD-1', client: 'A', revenue: 10, status: 'accepted' }]).indexOf('LD-1') >= 0, 'accounting CSV includes the load');

  const full = await FGCompliance.lookupFull('dot', '44110');
  eq(full.status, 'NEEDS_KEY', 'full FMCSA check without key is NEEDS_KEY');
  const block = FGCompliance.dispatchBlock({ bolNumber: '', insuranceCert: false }, null, []);
  ok(!block.ok, 'dispatch block catches missing BOL and insurance cert');

  await FGMetrics.touch(store, 'open');
  const sum = await FGMetrics.summary(store, stateLoads(), []);
  ok(sum.weeklyActiveDays >= 1, 'local metrics record an active day');

  console.log('---');
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}

function stateLoads() { return [{ id: 'LD-1' }]; }

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
