/* Rule-based fraud and exception flags. No autonomous action. */
(function (root) {
  'use strict';

  function flags(loads, drivers, carriers) {
    var out = [];
    var bols = {};
    (loads || []).forEach(function (l) {
      if (l.status === 'delivered' && !l.podSealed) {
        out.push(flag('missing_pod', l.id, 0.95, 'Delivered load has no sealed POD.', 'Hold invoice until POD is sealed.'));
      }
      if (l.weightLb && l.podWeightLb && Number(l.weightLb) !== Number(l.podWeightLb)) {
        out.push(flag('weight_mismatch', l.id, 0.9, 'POD weight does not match the load weight.', 'Human review before billing.'));
      }
      var cap = (root.FG_BRAND && FG_BRAND.vehicle && FG_BRAND.vehicle.cargoMaxLb) || 1150;
      if (Number(l.weightLb || 0) > cap) {
        out.push(flag('over_sequoia', l.id, 0.99, 'Weight exceeds the Sequoia cargo cap.', 'Reject or reassign. Do not force the load.'));
      }
      if (!l.bolNumber) {
        out.push(flag('missing_bol', l.id, 0.99, 'BOL number is missing.', 'Do not dispatch until a BOL is recorded.'));
      } else {
        bols[l.bolNumber] = (bols[l.bolNumber] || []).concat([l.id]);
      }
      if (l.pickedUpAt && l.deliveredAt) {
        var hours = (Date.parse(l.deliveredAt) - Date.parse(l.pickedUpAt)) / 36e5;
        if (hours > 8) out.push(flag('detention_risk', l.id, 0.7, 'Pickup-to-delivery span is over 8 hours.', 'Review detention before invoicing.'));
      }
      if (l.payeeChanged) out.push(flag('payee_changed', l.id, 0.85, 'Payee details changed on this load.', 'Confirm the payee by phone before any payout.'));
      if (l.contactChanged) out.push(flag('contact_changed', l.id, 0.8, 'Contact details changed on this load.', 'Confirm the contact before dispatch.'));
    });
    Object.keys(bols).forEach(function (bol) {
      if (bols[bol].length > 1) out.push(flag('duplicate_bol', bols[bol].join(','), 0.95, 'BOL ' + bol + ' is used on more than one load.', 'Human review for duplicate or double-brokered freight.'));
    });
    (drivers || []).forEach(function (d) {
      var days = root.FGDispatch ? FGDispatch.daysUntil(d.insuranceExpires) : null;
      if (days != null && days < 0) out.push(flag('insurance_lapse', d.id, 0.99, d.name + ' insurance is expired.', 'Block assignment until a current certificate is on file.'));
      if (d.licenseExpires && root.FGDispatch && FGDispatch.daysUntil(d.licenseExpires) < 0) {
        out.push(flag('license_expired', d.id, 0.99, d.name + ' license is expired.', 'Block assignment.'));
      }
    });
    (carriers || []).forEach(function (c) {
      if (c.dot && c.mcDot && String(c.dot) !== String(c.mcDot)) {
        out.push(flag('mc_dot_mismatch', c.id || c.name, 0.9, 'MC lookup DOT does not match the DOT on file.', 'Do not dispatch until FMCSA records agree.'));
      }
      if (c.authorityAgeDays != null && c.authorityAgeDays < 90) {
        out.push(flag('new_authority', c.id || c.name, 0.75, 'Operating authority is newer than 90 days.', 'Human review for double-brokering risk.'));
      }
    });
    return out;
  }

  function flag(kind, ref, confidence, text, action) {
    return { id: 'EX-' + kind + '-' + ref, kind: kind, ref: ref, confidence: confidence, source: 'rules', text: text, action: action };
  }

  var api = { flags: flags };
  root.FGFraud = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
