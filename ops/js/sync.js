/* Outbox + conflict-safe sync. Local writes always succeed.
 * Remote sync stays NOT CONNECTED until a peer pack or Supabase config exists.
 * Conflicts are never auto-resolved.
 */
(function (root) {
  'use strict';

  function rid() {
    return 'OB-' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2, 8);
  }

  function stamp(record, actor) {
    var next = Object.assign({}, record);
    next.version = Number(record.version || 0) + 1;
    next.updatedAt = new Date().toISOString();
    next.updatedBy = actor || 'owner';
    return next;
  }

  async function enqueue(store, change) {
    var row = {
      id: rid(),
      at: new Date().toISOString(),
      store: change.store,
      recordId: change.recordId,
      op: change.op || 'put',
      baseVersion: change.baseVersion || 0,
      payload: change.payload || null,
      actor: change.actor || 'owner',
      status: 'queued'
    };
    await store.put('outbox', row.id, row);
    return row;
  }

  async function write(store, storeName, record, actor) {
    var current = record.id ? await store.get(storeName, record.id) : null;
    var next = stamp(Object.assign({}, current || {}, record), actor);
    await store.put(storeName, next.id, next);
    await enqueue(store, {
      store: storeName,
      recordId: next.id,
      op: 'put',
      baseVersion: current ? current.version || 0 : 0,
      payload: next,
      actor: actor
    });
    return next;
  }

  function differs(a, b) {
    return JSON.stringify(a) !== JSON.stringify(b);
  }

  async function applyIncoming(store, storeName, incoming, actor) {
    var local = await store.get(storeName, incoming.id);
    if (!local) {
      await store.put(storeName, incoming.id, incoming);
      return { status: 'accepted', id: incoming.id };
    }
    var localVer = Number(local.version || 0);
    var remoteVer = Number(incoming.version || 0);
    if (localVer === remoteVer && !differs(local, incoming)) {
      return { status: 'same', id: incoming.id };
    }
    if (remoteVer > localVer && Number(incoming.baseVersion || remoteVer - 1) >= localVer) {
      await store.put(storeName, incoming.id, incoming);
      await store.put('audit-local-skip', incoming.id, incoming);
      return { status: 'fast-forward', id: incoming.id };
    }
    var conflict = {
      id: 'CF-' + incoming.id + '-' + Date.now().toString(16),
      at: new Date().toISOString(),
      store: storeName,
      recordId: incoming.id,
      local: local,
      remote: incoming,
      status: 'open',
      actor: actor || 'system'
    };
    await store.put('conflicts', conflict.id, conflict);
    return { status: 'conflict', id: incoming.id, conflictId: conflict.id };
  }

  async function resolveConflict(store, conflictId, choice, actor) {
    var c = await store.get('conflicts', conflictId);
    if (!c) throw new Error('Conflict not found.');
    if (choice === 'local') {
      c.status = 'kept-local';
    } else if (choice === 'remote') {
      await store.put(c.store, c.recordId, c.remote);
      c.status = 'kept-remote';
    } else if (choice === 'both') {
      var copy = Object.assign({}, c.remote, { id: c.recordId + '-remote', conflictOf: c.recordId });
      await store.put(c.store, copy.id, copy);
      c.status = 'kept-both';
    } else {
      throw new Error('Choose local, remote, or both.');
    }
    c.resolvedAt = new Date().toISOString();
    c.resolvedBy = actor || 'owner';
    await store.put('conflicts', c.id, c);
    return c;
  }

  async function syncPeerPack(store, pack, actor) {
    if (!pack || !pack.stores) {
      return { ok: false, status: 'NOT_CONNECTED', message: 'No peer pack. Remote sync is NOT CONNECTED until a pack or Supabase config is present.' };
    }
    var results = [];
    var names = ['loads', 'drivers', 'vault'];
    for (var i = 0; i < names.length; i++) {
      var rows = pack.stores[names[i]] || [];
      for (var j = 0; j < rows.length; j++) {
        results.push(await applyIncoming(store, names[i], rows[j], actor));
      }
    }
    return {
      ok: true,
      results: results,
      conflicts: results.filter(function (r) { return r.status === 'conflict'; }).length
    };
  }

  async function pending(store) {
    return (await store.all('outbox')).filter(function (r) { return r.status === 'queued'; });
  }

  var api = { stamp: stamp, enqueue: enqueue, write: write, applyIncoming: applyIncoming, resolveConflict: resolveConflict, syncPeerPack: syncPeerPack, pending: pending };
  root.FGSync = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
