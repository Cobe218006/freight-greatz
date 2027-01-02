/* Live FMCSA QCMobile client + local compliance checks.
 * Never invents a carrier result. Missing webKey => NEEDS KEY.
 * API: https://mobile.fmcsa.dot.gov/qc/services/
 */
(function (root) {
  'use strict';

  var BASE = 'https://mobile.fmcsa.dot.gov/qc/services/';

  function webKey() {
    if (root.FG_RUNTIME && typeof FG_RUNTIME.get === 'function') return FG_RUNTIME.get().fmcsaWebKey || '';
    if (typeof process !== 'undefined' && process.env && process.env.FG_FMCSA_WEBKEY) return process.env.FG_FMCSA_WEBKEY;
    return '';
  }

  function urlFor(kind, value, key) {
    var q = encodeURIComponent(value);
    var k = encodeURIComponent(key);
    if (kind === 'mc') return BASE + 'carriers/docket-number/' + q + '?webKey=' + k;
    if (kind === 'name') return BASE + 'carriers/name/' + q + '?webKey=' + k;
    return BASE + 'carriers/' + q + '?webKey=' + k;
  }

  function cacheKey(kind, value) {
    return 'fmcsa:' + kind + ':' + String(value || '').trim();
  }

  async function fetchJson(url, fetchImpl) {
    var fetchFn = fetchImpl || root.fetch;
    var res = await fetchFn(url, { method: 'GET' });
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) { json = null; }
    return { ok: res.ok, status: res.status, json: json };
  }

  async function lookupFull(kind, value, fetchImpl, store) {
    var base = await lookup(kind, value, fetchImpl);
    if (!base.ok) return base;
    var key = webKey();
    var dot = value;
    if (kind === 'mc') {
      var content = base.raw && (base.raw.content || base.raw);
      var carrier = content && (content.carrier || (Array.isArray(content) ? content[0] : content));
      dot = (carrier && (carrier.dotNumber || carrier.dot)) || value;
    }
    var extras = {};
    var paths = [
      ['authority', 'carriers/' + encodeURIComponent(dot) + '/authority'],
      ['oos', 'carriers/' + encodeURIComponent(dot) + '/oos'],
      ['basics', 'carriers/' + encodeURIComponent(dot) + '/basics']
    ];
    for (var i = 0; i < paths.length; i++) {
      try {
        extras[paths[i][0]] = await fetchJson(BASE + paths[i][1] + '?webKey=' + encodeURIComponent(key), fetchImpl);
      } catch (e) {
        extras[paths[i][0]] = { ok: false, status: 'UNREACHABLE', message: 'This FMCSA sub-check could not be reached. No result is invented.' };
      }
    }
    var full = Object.assign({}, base, { extras: extras, dot: dot });
    if (store) {
      await store.put('kv', cacheKey(kind, value), { id: cacheKey(kind, value), at: full.at, result: full });
    }
    return full;
  }

  async function cached(store, kind, value) {
    if (!store) return null;
    return store.get('kv', cacheKey(kind, value));
  }

  function dispatchBlock(load, driver, checks) {
    var reasons = [];
    if (!load.bolNumber) reasons.push('BOL number is missing.');
    if (driver && root.FGDispatch) {
      var days = FGDispatch.daysUntil(driver.insuranceExpires);
      if (days != null && days < 0) reasons.push('Driver insurance is expired.');
      if (days == null) reasons.push('Driver insurance expiry is not on file.');
    }
    if (!load.insuranceCert && !(driver && driver.insuranceCertId)) reasons.push('Insurance certificate is not on file.');
    (checks || []).forEach(function (c) {
      if (c && c.ok && c.raw) {
        var carrier = c.raw.content && c.raw.content.carrier ? c.raw.content.carrier : c.raw.carrier;
        if (carrier && (carrier.allowedToOperate === 'N' || carrier.outOfService === 'Y')) {
          reasons.push('FMCSA record shows the carrier is not allowed to operate or is out of service.');
        }
      }
    });
    return { ok: reasons.length === 0, reasons: reasons };
  }

  async function lookup(kind, value, fetchImpl) {
    var key = webKey();
    var at = new Date().toISOString();
    if (!key) {
      return {
        ok: false,
        status: 'NEEDS_KEY',
        message: 'NEEDS KEY — add an FMCSA QCMobile webKey in Settings. No carrier result is shown without a live check.',
        at: at,
        query: { kind: kind, value: value }
      };
    }
    if (!value) {
      return { ok: false, status: 'BAD_QUERY', message: 'Enter a DOT or MC number.', at: at };
    }
    var fetchFn = fetchImpl || root.fetch;
    if (!fetchFn) {
      return { ok: false, status: 'NO_FETCH', message: 'This environment cannot reach FMCSA.', at: at };
    }
    var url = urlFor(kind, value, key);
    try {
      var res = await fetchFn(url, { method: 'GET' });
      var text = await res.text();
      var json = null;
      try { json = JSON.parse(text); } catch (e) { json = null; }
      if (!res.ok) {
        return {
          ok: false,
          status: 'FMCSA_HTTP_' + res.status,
          message: 'FMCSA answered HTTP ' + res.status + '. No result is invented.',
          at: at,
          httpStatus: res.status,
          body: json
        };
      }
      return {
        ok: true,
        status: 'LIVE',
        at: at,
        source: 'FMCSA QCMobile',
        query: { kind: kind, value: value },
        raw: json
      };
    } catch (e) {
      return {
        ok: false,
        status: 'UNREACHABLE',
        message: 'The FMCSA QCMobile service could not be reached from this browser (network or CORS). No result is invented. ' + String(e && e.message ? e.message : e),
        at: at
      };
    }
  }

  function insuranceAlerts(drivers, loads) {
    var alerts = [];
    (drivers || []).forEach(function (d) {
      var days = root.FGDispatch ? FGDispatch.daysUntil(d.insuranceExpires) : null;
      if (days == null) alerts.push({ level: 'warn', who: d.name, text: 'Insurance expiry is not on file.' });
      else if (days < 0) alerts.push({ level: 'bad', who: d.name, text: 'Insurance expired.' });
      else if (days <= 30) alerts.push({ level: 'warn', who: d.name, text: 'Insurance expires in ' + days + ' day(s).' });
    });
    (loads || []).forEach(function (l) {
      if (!l.bolNumber) alerts.push({ level: 'warn', who: l.id, text: 'BOL number missing.' });
      if (!l.insuranceCert) alerts.push({ level: 'warn', who: l.id, text: 'Insurance certificate not marked on file.' });
    });
    return alerts;
  }

  async function recordCheck(store, vault, result, actor, role) {
    var row = {
      id: 'CHK-' + Date.now().toString(16),
      at: result.at || new Date().toISOString(),
      kind: 'fmcsa',
      status: result.status,
      query: result.query || null,
      message: result.message || null,
      ok: !!result.ok
    };
    await store.put('compliance', row.id, row);
    if (vault) {
      await vault.appendAudit({
        actor: actor || 'owner',
        role: role || 'owner',
        action: 'compliance.fmcsa',
        ref: row.id,
        detail: { status: row.status, query: row.query }
      });
    }
    return row;
  }

  var api = { lookup: lookup, lookupFull: lookupFull, cached: cached, dispatchBlock: dispatchBlock, insuranceAlerts: insuranceAlerts, recordCheck: recordCheck, urlFor: urlFor, BASE: BASE };
  root.FGCompliance = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
