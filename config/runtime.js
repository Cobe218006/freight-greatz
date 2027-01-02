/* Freight Greatz — runtime keys and project config.
 *
 * NEVER put real secret values in this committed file.
 * Placeholders only. The owner pastes live values on the device
 * (ops Settings / Profile) or supplies them from the environment
 * on a server. See docs/SECRETS-TO-ROTATE.md.
 */
(function (root) {
  'use strict';

  var PLACEHOLDERS = {
    supabaseUrl: '',
    supabaseAnonKey: '',
    fmcsaWebKey: '',
    mapboxToken: '',
    googleMapsKey: '',
    samsaraToken: '',
    motiveToken: '',
    timestampUrl: '',
    timestampKey: '',
    aiProvider: 'ollama',
    aiBaseUrl: 'http://127.0.0.1:8080',
    aiKey: '',
    aiModel: 'local',
    webhookUrl: '',
    webhookSecret: ''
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
    var out = {};
    Object.keys(PLACEHOLDERS).forEach(function (k) {
      out[k] = clean(d[k] || PLACEHOLDERS[k]);
    });
    if (!out.aiProvider) out.aiProvider = 'ollama';
    if (!out.aiBaseUrl) out.aiBaseUrl = 'http://127.0.0.1:8080';
    return out;
  }

  function save(partial) {
    var cur = get();
    var next = {};
    Object.keys(PLACEHOLDERS).forEach(function (k) {
      next[k] = clean(partial && partial[k] != null ? partial[k] : cur[k]);
    });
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
