#!/usr/bin/env node
'use strict';
/* Runner for the Supabase client test suites.
 * Usage: node supabase/tests/run-tests.js
 * Prints one line per case and a per-suite PASS/FAIL count; exit 1 on any fail.
 */
const suites = [
  ['vault transport', require('./vault-transport.test').cases],
  ['profile directory', require('./profile-directory.test').cases],
  ['leads bank + sync', require('./leads-sync.test').cases]
];

(async () => {
  let totalFail = 0;
  for (const [name, cases] of suites) {
    let pass = 0, fail = 0;
    for (const c of cases) {
      try {
        await c.fn();
        pass++;
        console.log('PASS  ' + c.name);
      } catch (e) {
        fail++;
        console.log('FAIL  ' + c.name + ' — ' + String((e && e.message) || e));
      }
    }
    console.log('---');
    console.log(name + ': ' + pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' total');
    totalFail += fail;
  }
  process.exit(totalFail ? 1 : 0);
})().catch((e) => { console.error('RUNNER ERROR:', e); process.exit(1); });
