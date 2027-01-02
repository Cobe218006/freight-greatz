/* Document extraction. Provider-agnostic. Never invents field values.
 * Default endpoint: local OpenAI-compatible server at http://127.0.0.1:8080
 */
(function (root) {
  'use strict';

  var FIELDS = ['bolNumber', 'shipper', 'consignee', 'weightLb', 'pieces', 'pickup', 'delivery', 'rate', 'carrier'];

  function cfg() {
    if (root.FG_RUNTIME && FG_RUNTIME.get) return FG_RUNTIME.get();
    return { aiProvider: 'ollama', aiBaseUrl: 'http://127.0.0.1:8080', aiKey: '', aiModel: 'local' };
  }

  function rulesExtract(text) {
    var src = String(text || '');
    var fields = {};
    function grab(name, re, conf) {
      var m = src.match(re);
      fields[name] = m ? { value: m[1].trim(), confidence: conf, source: 'rules' } : { value: null, confidence: 0, source: 'rules' };
    }
    grab('bolNumber', /\b(?:BOL|B\/L|bill of lading)[:\s#-]*([A-Z0-9-]{3,})/i, 0.7);
    grab('weightLb', /\b(\d{2,5})\s*(?:lb|lbs|pounds)\b/i, 0.65);
    grab('rate', /\$\s*(\d+(?:\.\d{2})?)/, 0.55);
    grab('pickup', /(?:pickup|origin)[:\s]+(.+?)(?=\s+(?:delivery|destination|\$)|$)/i, 0.5);
    grab('delivery', /(?:delivery|destination)[:\s]+(.+?)(?=\s+\$|$)/i, 0.5);
    FIELDS.forEach(function (f) {
      if (!fields[f]) fields[f] = { value: null, confidence: 0, source: 'rules' };
    });
    return {
      ok: true,
      status: 'RULES',
      provider: 'rules',
      model: 'local-rules',
      fields: fields,
      note: 'Rules extraction only. A human must review every field before it is written to a load.'
    };
  }

  async function promptHash(text) {
    return root.FGCrypto.sha256Text(String(text || ''));
  }

  async function extract(text, fetchImpl) {
    var c = cfg();
    var provider = c.aiProvider || 'ollama';
    var base = (c.aiBaseUrl || 'http://127.0.0.1:8080').replace(/\/+$/, '');
    var needsKey = provider !== 'ollama' && provider !== 'llamacpp' && !c.aiKey;
    if (needsKey) {
      return {
        ok: false,
        status: 'NEEDS_KEY',
        provider: provider,
        message: 'NEEDS KEY — add an AI provider key in Settings. No extracted fields are invented.',
        fields: null
      };
    }
    var fetchFn = fetchImpl || root.fetch;
    var prompt = 'Extract freight document fields as JSON with keys bolNumber, shipper, consignee, weightLb, pieces, pickup, delivery, rate, carrier. Use null when a field is not present. Do not guess.\n\nDOCUMENT:\n' + String(text || '');
    var hash = await promptHash(prompt);
    if (!fetchFn) {
      var fallback = rulesExtract(text);
      fallback.promptHash = hash;
      fallback.status = 'NOT_CONNECTED';
      fallback.message = 'No fetch in this environment. Rules extraction only.';
      return fallback;
    }
    try {
      var headers = { 'Content-Type': 'application/json' };
      if (c.aiKey) headers.Authorization = 'Bearer ' + c.aiKey;
      var res = await fetchFn(base + '/v1/chat/completions', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          model: c.aiModel || 'local',
          temperature: 0,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      if (!res.ok) {
        var rules = rulesExtract(text);
        rules.promptHash = hash;
        rules.status = 'PROVIDER_HTTP_' + res.status;
        rules.message = 'The AI endpoint answered HTTP ' + res.status + '. Rules extraction is shown for review. No model fields are invented.';
        return rules;
      }
      var json = await res.json();
      var content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
      var parsed = null;
      try { parsed = JSON.parse(content); } catch (e) { parsed = null; }
      if (!parsed) {
        var rules2 = rulesExtract(text);
        rules2.promptHash = hash;
        rules2.status = 'UNPARSED';
        rules2.message = 'The model reply was not JSON. Rules extraction is shown for review.';
        return rules2;
      }
      var fields = {};
      FIELDS.forEach(function (f) {
        var v = parsed[f];
        fields[f] = { value: v == null || v === '' ? null : v, confidence: v == null || v === '' ? 0 : 0.6, source: provider };
      });
      return { ok: true, status: 'MODEL', provider: provider, model: c.aiModel || 'local', promptHash: hash, fields: fields };
    } catch (e) {
      var rules3 = rulesExtract(text);
      rules3.promptHash = hash;
      rules3.status = provider === 'ollama' || provider === 'llamacpp' ? 'LOCAL_UNREACHABLE' : 'UNREACHABLE';
      rules3.message = 'The AI endpoint could not be reached. Rules extraction is shown for review. No model fields are invented.';
      return rules3;
    }
  }

  var api = { extract: extract, rulesExtract: rulesExtract, FIELDS: FIELDS };
  root.FGExtract = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
