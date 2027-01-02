/* Operating rules for the owner's own vehicle and service limits. */
(function (root) {
  'use strict';

  var MEDICAL = [
    'medical courier', 'specimen', 'blood sample', 'lab specimen', 'pathology',
    'biopsy', 'organ transport', 'pharma courier', 'hipaa courier', 'clinical sample'
  ];
  var SEMI = ['semi', '18-wheeler', '18 wheeler', 'tractor trailer', 'semi truck'];

  function brand() {
    return root.FG_BRAND || { vehicle: { ratedPayloadLb: 1300, driverAllowanceLb: 150, cargoMaxLb: 1150, cargoCuFtMax: 67, hasTrailer: false, networkTrailerCapLb: 15000 } };
  }

  function textOf(load) {
    return [load.cargo, load.item, load.notes, load.client, load.category]
      .map(function (x) { return String(x || '').toLowerCase(); })
      .join(' ');
  }

  function evaluate(load) {
    var v = brand().vehicle;
    var reasons = [];
    var warnings = [];
    var lb = Number(load.weightLb != null ? load.weightLb : load.lb || 0);
    var cu = load.volumeCuFt == null || load.volumeCuFt === '' ? null : Number(load.volumeCuFt);
    var blob = textOf(load);
    var cargoMax = v.cargoMaxLb != null ? v.cargoMaxLb : Math.max(0, (v.ratedPayloadLb || 1300) - (v.driverAllowanceLb || 150));

    if (load.medical === true || MEDICAL.some(function (k) { return blob.indexOf(k) >= 0; })) {
      reasons.push('Medical courier work is not offered.');
    }
    if (SEMI.some(function (k) { return blob.indexOf(k) >= 0; }) || load.equipment === 'semi') {
      reasons.push('Semi trucks and 18-wheelers are not offered.');
    }
    if (load.needsTrailer === true || load.equipment === 'trailer' || load.equipment === 'hotshot-trailer') {
      reasons.push('The own vehicle is a 2016 Toyota Sequoia with no trailer. Trailer loads are rejected on this Phase 1 board.');
    }
    if (!(lb > 0)) warnings.push('Weight is missing. Enter the load weight before dispatch.');
    if (lb > cargoMax) {
      reasons.push('Weight ' + lb + ' lb exceeds Sequoia cargo room of ' + cargoMax + ' lb (' + (v.ratedPayloadLb || 1300) + ' lb rated payload less ' + (v.driverAllowanceLb || 150) + ' lb driver).');
    }
    if (cu != null && cu > (v.cargoCuFtMax || 67)) {
      reasons.push('Volume ' + cu + ' cu ft exceeds Sequoia cargo volume of about ' + (v.cargoCuFtMax || 67) + ' cu ft.');
    }
    if (cu != null && cu > (v.cargoCuFtSeatsUp || 19)) {
      warnings.push('Volume is above seats-up cargo room (about ' + (v.cargoCuFtSeatsUp || 19) + ' cu ft). Confirm the load fits with seats folded.');
    }
    if (!load.bolNumber) warnings.push('BOL number is missing.');
    if (!load.rateCon) warnings.push('Rate confirmation is not marked on file.');

    return {
      ok: reasons.length === 0,
      reasons: reasons,
      warnings: warnings,
      cargoMaxLb: cargoMax,
      ratedPayloadLb: v.ratedPayloadLb || 1300
    };
  }

  var api = { evaluate: evaluate, MEDICAL: MEDICAL };
  root.FGRules = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
