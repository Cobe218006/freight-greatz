/* Outbound webhooks with HMAC-SHA-256 signatures and a retry log.
 * No URL/secret => NEEDS KEY. Payloads are never sent unsigned.
 */
(function (root) {
  'use strict';

  async function hmac(secret, body) {
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    var sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
    return root.FGCrypto.toHex(sig);
  }

  async function deliver(store, event, fetchImpl) {
    var c = root.FG_RUNTIME && FG_RUNTIME.get ? FG_RUNTIME.get() : {};
    var at = new Date().toISOString();
    var id = 'WH-' + Date.now().toString(16);
    if (!c.webhookUrl || !c.webhookSecret) {
      var blocked = { id: id, at: at, status: 'NEEDS_KEY', event: event, message: 'NEEDS KEY — add a webhook URL and signing secret. Nothing was sent.' };
      if (store) await store.put('webhooks', id, blocked);
      return blocked;
    }
    var body = JSON.stringify({ id: id, at: at, event: event });
    var sig = await hmac(c.webhookSecret, body);
    var fetchFn = fetchImpl || root.fetch;
    var row = { id: id, at: at, event: event, signature: sig, attempts: 1, status: 'queued' };
    try {
      var res = await fetchFn(c.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FG-Signature': sig },
        body: body
      });
      row.status = res.ok ? 'delivered' : 'HTTP_' + res.status;
    } catch (e) {
      row.status = 'UNREACHABLE';
      row.message = 'Webhook endpoint could not be reached. The retry log keeps the signed payload.';
    }
    if (store) await store.put('webhooks', id, row);
    return row;
  }

  async function retry(store, id, fetchImpl) {
    var row = await store.get('webhooks', id);
    if (!row) throw new Error('Webhook log row not found.');
    var again = await deliver(store, row.event, fetchImpl);
    again.attempts = (row.attempts || 1) + 1;
    again.retryOf = id;
    await store.put('webhooks', again.id, again);
    return again;
  }

  var api = { hmac: hmac, deliver: deliver, retry: retry };
  root.FGWebhooks = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
