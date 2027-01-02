/* Dispatch matcher — capacity, documents, availability, compliance flags. */
(function (root) {
  'use strict';

  function daysUntil(iso) {
    if (!iso) return null;
    var t = Date.parse(iso);
    if (!t) return null;
    return Math.ceil((t - Date.now()) / 86400000);
  }

  function driverAlerts(driver) {
    var alerts = [];
    [
      ['licenseExpires', 'Driver license'],
      ['insuranceExpires', 'Insurance certificate'],
      ['medicalCardExpires', 'Medical card'],
      ['registrationExpires', 'Vehicle registration']
    ].forEach(function (pair) {
      var d = daysUntil(driver[pair[0]]);
      if (d == null) alerts.push({ level: 'warn', text: pair[1] + ' expiry is not on file.' });
      else if (d < 0) alerts.push({ level: 'bad', text: pair[1] + ' expired ' + Math.abs(d) + ' day(s) ago.' });
      else if (d <= 30) alerts.push({ level: 'warn', text: pair[1] + ' expires in ' + d + ' day(s).' });
    });
    return alerts;
  }

  function match(load, drivers, rulesApi, checks) {
    var rules = (rulesApi || root.FGRules).evaluate(load);
    if (!rules.ok) {
      return { ok: false, rejected: true, reasons: rules.reasons, warnings: rules.warnings, ranked: [] };
    }
    if (root.FGCompliance && FGCompliance.dispatchBlock) {
      var block = FGCompliance.dispatchBlock(load, null, checks || []);
      if (!block.ok) {
        return { ok: false, rejected: true, reasons: block.reasons, warnings: rules.warnings, ranked: [] };
      }
    }
    var ranked = (drivers || []).map(function (d) {
      var alerts = driverAlerts(d);
      var score = 100;
      var reasons = [];
      if (d.status && d.status !== 'available') { score -= 40; reasons.push('Driver is ' + d.status + '.'); }
      if (d.hasTrailer) { score -= 100; reasons.push('Own-run matcher does not assign trailer equipment.'); }
      var cap = Number(d.cargoMaxLb || (root.FG_BRAND && FG_BRAND.vehicle.cargoMaxLb) || 1150);
      if (Number(load.weightLb || 0) > cap) { score -= 100; reasons.push('Load exceeds this driver vehicle cargo room.'); }
      alerts.forEach(function (a) {
        if (a.level === 'bad') { score -= 50; reasons.push(a.text); }
        else { score -= 10; reasons.push(a.text); }
      });
      if (d.serviceArea && load.area && String(d.serviceArea).toLowerCase().indexOf(String(load.area).toLowerCase()) < 0) {
        score -= 15; reasons.push('Load area is outside the driver service area on file.');
      }
      return { driver: d, score: score, reasons: reasons, alerts: alerts, eligible: score >= 40 };
    }).sort(function (a, b) { return b.score - a.score; });
    return { ok: ranked.some(function (r) { return r.eligible; }), rejected: false, reasons: [], warnings: rules.warnings, ranked: ranked };
  }

  var api = { match: match, driverAlerts: driverAlerts, daysUntil: daysUntil };
  root.FGDispatch = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
