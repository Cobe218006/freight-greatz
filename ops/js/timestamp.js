/* Optional RFC 3161-style timestamp hook. No TSA URL/key => NEEDS KEY. Never fake a timestamp. */
(function (root) {
  'use strict';

  async function stamp(digest, fetchImpl) {
    var c = root.FG_RUNTIME && FG_RUNTIME.get ? FG_RUNTIME.get() : {};
    var at = new Date().toISOString();
    if (!c.timestampUrl || !c.timestampKey) {
      return { ok: false, status: 'NEEDS_KEY', at: at, message: 'NEEDS KEY — add a timestamp authority URL and key in Settings. No trusted timestamp is invented.' };
    }
    var fetchFn = fetchImpl || root.fetch;
    try {
      var res = await fetchFn(c.timestampUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.timestampKey },
        body: JSON.stringify({ digest: digest, alg: 'SHA-256' })
      });
      var json = null;
      try { json = await res.json(); } catch (e) { json = null; }
      if (!res.ok) return { ok: false, status: 'HTTP_' + res.status, at: at, message: 'Timestamp authority answered HTTP ' + res.status + '.' };
      return { ok: true, status: 'STAMPED', at: at, raw: json };
    } catch (e) {
      return { ok: false, status: 'UNREACHABLE', at: at, message: 'Timestamp authority could not be reached. No timestamp is invented.' };
    }
  }

  var api = { stamp: stamp };
  root.FGTimestamp = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
