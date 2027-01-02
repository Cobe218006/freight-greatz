/* Freight Greatz — runtime keys and project config.
 *
 * NEVER put real secret values in this committed file.
 * Placeholders only. The owner pastes live values on the device
 * (ops Settings / Profile) or supplies them from the environment
 * on a server. See docs/SECRETS-TO-ROTATE.md.
 *
 * Resolution order for each value:
 *   1. Device localStorage (fg_runtime_cfg) — this browser only
 *   2. Values in this file, if the owner later fills a local uncommitted copy
 *   3. Empty → the feature honestly reads NEEDS KEY / NOT CONNECTED
 */
(function (root) {
  'use strict';

  var PLACEHOLDERS = {
    supabaseUrl: '',
    supabaseAnonKey: '',
    fmcsaWebKey: '',
    mapboxToken: '',
    googleMapsKey: ''
  };

  var LS = 'fg_runtime_cfg';

  function readDevice() {
    try {
      if (typeof localStorage === 'undefined') return {};
      var raw = localStorage.getItem(LS);
      if (!raw) return {};
      var j = JSON.parse(raw);
      return j && typeof j === 'object' ? j : {};
    } catch (e) {
      return {};
    }
  }

  function clean(v) {
    return String(v == null ? '' : v).trim();
  }

  function get() {
    var d = readDevice();
    return {
      supabaseUrl: clean(d.supabaseUrl || PLACEHOLDERS.supabaseUrl),
      supabaseAnonKey: clean(d.supabaseAnonKey || PLACEHOLDERS.supabaseAnonKey),
      fmcsaWebKey: clean(d.fmcsaWebKey || PLACEHOLDERS.fmcsaWebKey),
      mapboxToken: clean(d.mapboxToken || PLACEHOLDERS.mapboxToken),
      googleMapsKey: clean(d.googleMapsKey || PLACEHOLDERS.googleMapsKey)
    };
  }

  function save( partial ) {
    var cur = readDevice();
    var next = {
      supabaseUrl: clean(partial && partial.supabaseUrl != null ? partial.supabaseUrl : cur.supabaseUrl),
      supabaseAnonKey: clean(partial && partial.supabaseAnonKey != null ? partial.supabaseAnonKey : cur.supabaseAnonKey),
      fmcsaWebKey: clean(partial && partial.fmcsaWebKey != null ? partial.fmcsaWebKey : cur.fmcsaWebKey),
      mapboxToken: clean(partial && partial.mapboxToken != null ? partial.mapboxToken : cur.mapboxToken),
      googleMapsKey: clean(partial && partial.googleMapsKey != null ? partial.googleMapsKey : cur.googleMapsKey)
    };
    try {
      localStorage.setItem(LS, JSON.stringify(next));
    } catch (e) {
      return { ok: false, message: 'This device could not save the setting.' };
    }
    return { ok: true, config: get() };
  }

  function clear() {
    try { localStorage.removeItem(LS); } catch (e) {}
    return { ok: true };
  }

  var api = {
    placeholders: PLACEHOLDERS,
    get: get,
    save: save,
    clear: clear,
    hasFmcsaKey: function () { return !!get().fmcsaWebKey; },
    hasSupabase: function () {
      var c = get();
      return !!(c.supabaseUrl && c.supabaseAnonKey);
    }
  };

  root.FG_RUNTIME = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
