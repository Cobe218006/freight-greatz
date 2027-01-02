/* Per-load financials. No published price list — figures come from the load. */
(function (root) {
  'use strict';

  function money(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function forLoad(load, opts) {
    opts = opts || {};
    var revenue = Number(load.revenue || load.rate || 0);
    var miles = Number(load.miles || 0);
    var fuel = Number(load.fuelCost != null ? load.fuelCost : miles * (opts.fuelPerMile || 0.22));
    var driver = Number(load.driverPayout || 0);
    var other = Number(load.otherCost || 0);
    var cost = fuel + driver + other;
    var profit = revenue - cost;
    return {
      loadId: load.id,
      revenue: money(revenue),
      fuelCost: money(fuel),
      driverPayout: money(driver),
      otherCost: money(other),
      cost: money(cost),
      profit: money(profit),
      marginPct: revenue ? money((profit / revenue) * 100) : 0,
      rpm: miles ? money(revenue / miles) : 0,
      invoiceStatus: load.invoiceStatus || 'unbilled'
    };
  }

  function billable(load) {
    return load && load.status !== 'rejected' && load.status !== 'cancelled';
  }

  function rollup(loads, opts) {
    var rows = (loads || []).filter(billable).map(function (l) { return forLoad(l, opts); });
    return {
      rows: rows,
      revenue: money(rows.reduce(function (s, r) { return s + r.revenue; }, 0)),
      cost: money(rows.reduce(function (s, r) { return s + r.cost; }, 0)),
      profit: money(rows.reduce(function (s, r) { return s + r.profit; }, 0)),
      unbilled: rows.filter(function (r) { return r.invoiceStatus !== 'paid'; }).length
    };
  }

  var api = { forLoad: forLoad, rollup: rollup, billable: billable };
  root.FGFinance = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
