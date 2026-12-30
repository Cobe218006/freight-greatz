#!/usr/bin/env node
'use strict';
/* Runner for the Supabase Vault transport tests.
 * Usage: node supabase/tests/run-tests.js
 * Prints one line per case and a final PASS/FAIL count; exit 1 on any fail.
 */
const { cases } = require('./vault-transport.test');

(async () => {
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
  console.log('vault transport: ' + pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' total');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('RUNNER ERROR:', e); process.exit(1); });
