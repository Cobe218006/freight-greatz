/* Local adoption metrics. Not a claim of real pilot results. */
(function (root) {
  'use strict';

  async function touch(store, kind) {
    var day = new Date().toISOString().slice(0, 10);
    var id = 'M-' + day;
    var row = (await store.get('metrics', id)) || { id: id, day: day, events: {}, firstAt: new Date().toISOString() };
    row.events[kind] = (row.events[kind] || 0) + 1;
    row.lastAt = new Date().toISOString();
    await store.put('metrics', id, row);
    return row;
  }

  async function summary(store, loads, records) {
    var days = await store.all('metrics');
    var weekAgo = Date.now() - 7 * 86400000;
    var wau = days.filter(function (d) { return Date.parse(d.lastAt || d.day) >= weekAgo; }).length;
    var pods = (records || []).filter(function (r) { return r.type === 'pod'; });
    var disputes = (loads || []).filter(function (l) { return l.dispute; }).length;
    return {
      weeklyActiveDays: wau,
      podCount: pods.length,
      disputeCount: disputes,
      loadCount: (loads || []).length,
      note: 'These figures are from this device only. They are not pilot results.'
    };
  }

  var api = { touch: touch, summary: summary };
  root.FGMetrics = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
