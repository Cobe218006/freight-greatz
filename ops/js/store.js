/* Local-first store: IndexedDB in the browser, memory fallback for tests. */
(function (root) {
  'use strict';

  var DB_NAME = 'fg-ops-v1';
  var DB_VERSION = 2;
  var STORES = ['kv', 'loads', 'drivers', 'vault', 'audit', 'blobs', 'compliance', 'ai', 'finance', 'outbox', 'conflicts', 'metrics', 'webhooks', 'certs', 'corrections'];

  function memoryStore() {
    var data = {};
    STORES.forEach(function (s) { data[s] = {}; });
    return {
      kind: 'memory',
      async get(store, id) { return data[store][id] ? JSON.parse(JSON.stringify(data[store][id])) : null; },
      async put(store, id, value) { data[store][id] = JSON.parse(JSON.stringify(value)); return value; },
      async del(store, id) { delete data[store][id]; },
      async all(store) { return Object.keys(data[store]).map(function (k) { return data[store][k]; }); },
      async clear() { STORES.forEach(function (s) { data[s] = {}; }); }
    };
  }

  function idbStore() {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve, reject) {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function () {
          var db = req.result;
          STORES.forEach(function (s) {
            if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
          });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
      return dbp;
    }
    function tx(store, mode, fn) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction(store, mode);
          var s = t.objectStore(store);
          var req = fn(s);
          t.oncomplete = function () { resolve(req && req.result); };
          t.onerror = function () { reject(t.error); };
        });
      });
    }
    return {
      kind: 'indexeddb',
      get: function (store, id) { return tx(store, 'readonly', function (s) { return s.get(id); }).then(function (v) { return v == null ? null : v; }); },
      put: function (store, id, value) { return tx(store, 'readwrite', function (s) { s.put(value, id); return { result: value }; }); },
      del: function (store, id) { return tx(store, 'readwrite', function (s) { s.delete(id); }); },
      all: function (store) {
        return open().then(function (db) {
          return new Promise(function (resolve, reject) {
            var t = db.transaction(store, 'readonly');
            var req = t.objectStore(store).getAll();
            req.onsuccess = function () { resolve(req.result || []); };
            req.onerror = function () { reject(req.error); };
          });
        });
      },
      clear: function () {
        return Promise.all(STORES.map(function (s) {
          return tx(s, 'readwrite', function (st) { st.clear(); });
        }));
      }
    };
  }

  function create() {
    if (typeof indexedDB !== 'undefined') {
      try { return idbStore(); } catch (e) { return memoryStore(); }
    }
    return memoryStore();
  }

  async function exportAll(store) {
    var out = { v: 1, exportedAt: new Date().toISOString(), stores: {} };
    for (var i = 0; i < STORES.length; i++) {
      out.stores[STORES[i]] = await store.all(STORES[i]);
    }
    return out;
  }

  async function importAll(store, pack) {
    if (!pack || !pack.stores) throw new Error('Backup file is not a Freight Greatz ops pack.');
    await store.clear();
    var names = Object.keys(pack.stores);
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      var rows = pack.stores[name] || [];
      for (var j = 0; j < rows.length; j++) {
        var row = rows[j];
        var id = row.id || row.key || ('row-' + j);
        await store.put(name, id, row);
      }
    }
    return { ok: true };
  }

  var api = { create: create, memoryStore: memoryStore, exportAll: exportAll, importAll: importAll, STORES: STORES };
  root.FGStore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
