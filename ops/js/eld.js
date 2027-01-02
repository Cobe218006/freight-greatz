/* ELD adapters. Real clients. Missing token => NEEDS KEY. Never fake vehicle data. */
(function (root) {
  'use strict';

  function token(name) {
    var c = root.FG_RUNTIME && FG_RUNTIME.get ? FG_RUNTIME.get() : {};
    return name === 'motive' ? (c.motiveToken || '') : (c.samsaraToken || '');
  }

  async function call(vendor, path, fetchImpl) {
    var key = token(vendor);
    var at = new Date().toISOString();
    if (!key) {
      return { ok: false, status: 'NEEDS_KEY', vendor: vendor, at: at, message: 'NEEDS KEY — add a ' + vendor + ' API token in Settings. No vehicle data is invented.' };
    }
    var fetchFn = fetchImpl || root.fetch;
    var url = vendor === 'motive'
      ? 'https://api.gomotive.com/v1/' + path
      : 'https://api.samsara.com/' + path;
    try {
      var headers = vendor === 'motive'
        ? { 'X-Api-Key': key }
        : { Authorization: 'Bearer ' + key };
      var res = await fetchFn(url, { headers: headers });
      var json = null;
      try { json = await res.json(); } catch (e) { json = null; }
      if (!res.ok) return { ok: false, status: 'HTTP_' + res.status, vendor: vendor, at: at, message: vendor + ' answered HTTP ' + res.status + '. No vehicle data is invented.' };
      return { ok: true, status: 'LIVE', vendor: vendor, at: at, raw: json };
    } catch (e) {
      return { ok: false, status: 'UNREACHABLE', vendor: vendor, at: at, message: vendor + ' could not be reached. No vehicle data is invented.' };
    }
  }

  var api = {
    samsaraVehicles: function (fetchImpl) { return call('samsara', 'fleet/vehicles', fetchImpl); },
    motiveVehicles: function (fetchImpl) { return call('motive', 'vehicles', fetchImpl); }
  };
  root.FGEld = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
