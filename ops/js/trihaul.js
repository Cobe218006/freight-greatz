/* TriHaul — 3 and 4 load routes with deadhead, RPM, and profit. */
(function (root) {
  'use strict';

  function miles(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return Number(a && b && a.milesTo && a.milesTo[b.id]) || 0;
    var R = 3958.8;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLon = (b.lon - a.lon) * Math.PI / 180;
    var la1 = a.lat * Math.PI / 180;
    var la2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 1.2);
  }

  function point(load, end) {
    if (end === 'from') return { lat: load.fromLat, lon: load.fromLon, name: load.from };
    return { lat: load.toLat, lon: load.toLon, name: load.to };
  }

  function permutations(arr) {
    if (arr.length <= 1) return [arr.slice()];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var rest = arr.slice(0, i).concat(arr.slice(i + 1));
      permutations(rest).forEach(function (p) { out.push([arr[i]].concat(p)); });
    }
    return out;
  }

  function scoreRoute(loads, costPerMile) {
    var loaded = 0;
    var deadhead = 0;
    var revenue = 0;
    var legs = [];
    var cursor = point(loads[0], 'from');
    loads.forEach(function (load, idx) {
      var pickup = point(load, 'from');
      var drop = point(load, 'to');
      var dh = idx === 0 ? 0 : miles(cursor, pickup);
      var ld = miles(pickup, drop);
      deadhead += dh;
      loaded += ld;
      revenue += Number(load.revenue || load.rate || 0);
      legs.push({ loadId: load.id, deadheadMi: dh, loadedMi: ld, from: load.from, to: load.to });
      cursor = drop;
    });
    var total = loaded + deadhead;
    var cost = total * (costPerMile || 0.65);
    var profit = revenue - cost;
    var rpm = total ? revenue / total : 0;
    return {
      loadIds: loads.map(function (l) { return l.id; }),
      legs: legs,
      loadedMi: loaded,
      deadheadMi: deadhead,
      totalMi: total,
      revenue: revenue,
      cost: Math.round(cost * 100) / 100,
      profit: Math.round(profit * 100) / 100,
      rpm: Math.round(rpm * 100) / 100,
      deadheadPct: total ? Math.round((deadhead / total) * 1000) / 10 : 0
    };
  }

  function plan(loads, opts) {
    opts = opts || {};
    var eligible = (loads || []).filter(function (l) { return l && l.status !== 'rejected' && l.status !== 'cancelled'; });
    var size = opts.size || 3;
    var cost = opts.costPerMile || 0.65;
    var routes = [];
    if (eligible.length < size) return { routes: [], note: 'Need at least ' + size + ' open loads.' };
    var combos = [];
    function pick(start, acc) {
      if (acc.length === size) { combos.push(acc.slice()); return; }
      for (var i = start; i < eligible.length; i++) {
        acc.push(eligible[i]);
        pick(i + 1, acc);
        acc.pop();
      }
    }
    pick(0, []);
    combos.forEach(function (combo) {
      permutations(combo).forEach(function (order) {
        routes.push(scoreRoute(order, cost));
      });
    });
    routes.sort(function (a, b) { return b.profit - a.profit || a.deadheadMi - b.deadheadMi; });
    var top = routes.slice(0, opts.limit || 5);
    return { routes: top, considered: routes.length, costPerMile: cost };
  }

  var api = { plan: plan, scoreRoute: scoreRoute, miles: miles };
  root.FGTriHaul = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
