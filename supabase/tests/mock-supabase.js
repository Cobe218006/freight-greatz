'use strict';
/* In-memory mock of the supabase-js client surface that
 * supabase/client/vault-supabase.js uses:
 *   client.auth.getUser()
 *   client.from(table).select(cols[, {count, head}]) / .insert(row) / .update(patch)
 *     .eq(col, val) .order(col, {ascending}) .limit(n) .maybeSingle() .single()
 * Builders are thenable, like supabase-js. Rows are deep-copied in and out so
 * a test that mutates the store directly (the tamper case) is the ONLY way
 * stored data changes — mirroring a real database.
 */
function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

class QB {
  constructor(store, table) {
    this.store = store; this.table = table;
    this.op = 'select'; this.cols = '*'; this.opts = null;
    this.row = null; this.patch = null; this.filters = [];
    this.ord = null; this.lim = null; this.singleMode = null;
  }
  select(cols, opts) { this.op = 'select'; this.cols = cols || '*'; this.opts = opts || null; return this; }
  insert(row) { this.op = 'insert'; this.row = row; return this; }
  update(patch) { this.op = 'update'; this.patch = patch; return this; }
  eq(col, val) { this.filters.push([col, val]); return this; }
  order(col, o) { this.ord = [col, !o || o.ascending !== false]; return this; }
  limit(n) { this.lim = n; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }
  single() { this.singleMode = 'single'; return this; }
  _rows() {
    return this.store[this.table].filter((r) => this.filters.every(([c, v]) => r[c] === v));
  }
  _exec() {
    try {
      if (this.op === 'insert') {
        const row = clone(this.row);
        if (row.id != null && this.store[this.table].some((r) => r.id === row.id)) {
          return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
        }
        this.store[this.table].push(row);
        return { data: [clone(row)], error: null };
      }
      if (this.op === 'update') {
        const hit = this._rows();
        hit.forEach((r) => Object.assign(r, clone(this.patch)));
        return { data: hit.map(clone), error: null };
      }
      // select
      let rows = this._rows();
      if (this.ord) {
        const [c, asc] = this.ord;
        rows = rows.slice().sort((a, b) => {
          const x = String(a[c] == null ? '' : a[c]), y = String(b[c] == null ? '' : b[c]);
          return asc ? x.localeCompare(y) : y.localeCompare(x);
        });
      }
      if (this.lim != null) rows = rows.slice(0, this.lim);
      if (this.opts && this.opts.head) return { data: null, error: null, count: rows.length };
      if (this.singleMode === 'maybe') return { data: rows.length ? clone(rows[0]) : null, error: null };
      if (this.singleMode === 'single') {
        return rows.length === 1 ? { data: clone(rows[0]), error: null } : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } };
      }
      const out = { data: rows.map(clone), error: null };
      if (this.opts && this.opts.count) out.count = rows.length;
      return out;
    } catch (e) {
      return { data: null, error: { message: String((e && e.message) || e) } };
    }
  }
  then(res, rej) { return Promise.resolve().then(() => this._exec()).then(res, rej); }
  catch(rej) { return this.then(undefined, rej); }
}

function createMockSupabase(user) {
  const store = { vault_profiles: [], vault_records: [], vault_events: [], leads: [], app_state: [], public_profiles: [], public_profile_directory: [] };
  const client = {
    _store: store,
    auth: {
      getUser: async () => ({ data: { user: user || null }, error: null }),
      getSession: async () => ({ data: { session: user ? { user } : null }, error: null })
    },
    from(table) {
      if (!Object.prototype.hasOwnProperty.call(store, table)) throw new Error('mock: unknown table ' + table);
      return new QB(store, table);
    }
  };
  return client;
}

module.exports = { createMockSupabase };
