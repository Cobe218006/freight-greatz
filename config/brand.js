/* Freight Greatz — the ONE brand config.
 *
 * A future rebrand is a one-file change: edit this file only.
 * Do not rename the brand until the owner decides. Current name stays
 * Freight Greatz.
 *
 * Loaded by greatz.html, ops/, verify.html, and the brand boot helper.
 * Other AIs working on this repo: read branding from FG_BRAND, do not
 * hard-code a second copy of the name, domain, logo, colors, or phone.
 */
(function (root) {
  'use strict';

  var BRAND = {
    name: 'Freight Greatz',
    shortName: 'Greatz',
    legalName: 'Freight Greatz',
    slogan: 'Under Promising. Over Delivering.',
    ownerName: 'JC Majors',
    ownerTitle: 'AI Logistics Manager',
    phoneDisplay: '(702) 279-7682',
    phoneTel: '+17022797682',
    phoneE164: '+1 (702) 279-7682',
    whatsapp: 'https://wa.me/17022797682',
    email: 'jc@freightgreatz.com',
    supportEmail: 'dispatch@freightgreatz.com',
    supportResponseHours: 4,
    supportUrgentMinutes: 30,
    domain: 'freightgreatz.com',
    siteUrl: 'https://freightgreatz.com/',
    legacySiteUrl: 'https://freight-greatz-map-jc-majors.vercel.app/',
    baseCity: 'Las Vegas',
    baseRegion: 'NV',
    basePostal: '89147',
    baseCountry: 'US',
    serviceRadiusHours: 4,
    serviceRadiusMi: 220,
    logo: {
      full: 'assets/logo-full.png',
      emblem: 'assets/emblem.png',
      emblemSmall: 'assets/emblem-96.png',
      favicon: 'assets/favicon.png',
      icon512: 'assets/icon-512.png'
    },
    colors: {
      bg: '#0A0C10',
      panel: '#12161E',
      panel2: '#171C26',
      ink: '#E8ECF4',
      muted: '#8B95A8',
      line: '#2A3344',
      accent: '#3DB8F5',
      accentInk: '#061018',
      brand: '#C69A51',
      ai: '#7C5CFC',
      good: '#12B886',
      warn: '#F59F00',
      bad: '#E03131',
      theme: '#080B14'
    },
    vehicle: {
      name: '2016 Toyota Sequoia',
      year: 2016,
      make: 'Toyota',
      model: 'Sequoia',
      hasTrailer: false,
      ratedPayloadLb: 1300,
      driverAllowanceLb: 150,
      cargoMaxLb: 1150,
      cargoCuFtSeatsUp: 19,
      cargoCuFtMax: 67,
      networkTrailerCapLb: 15000
    },
    rules: {
      medicalCourier: false,
      semis: false,
      ownVehicleHasTrailer: false
    }
  };

  function applyCss(doc) {
    if (!doc || !doc.documentElement) return;
    var c = BRAND.colors;
    var r = doc.documentElement.style;
    r.setProperty('--bg', c.bg);
    r.setProperty('--panel', c.panel);
    r.setProperty('--panel2', c.panel2);
    r.setProperty('--ink', c.ink);
    r.setProperty('--muted', c.muted);
    r.setProperty('--line', c.line);
    r.setProperty('--accent', c.accent);
    r.setProperty('--accent-ink', c.accentInk);
    r.setProperty('--brand', c.brand);
    r.setProperty('--ai', c.ai);
    r.setProperty('--good', c.good);
    r.setProperty('--warn', c.warn);
    r.setProperty('--bad', c.bad);
    var theme = doc.querySelector('meta[name="theme-color"]');
    if (theme) theme.setAttribute('content', c.theme);
  }

  function applyDocument(doc) {
    if (!doc) return;
    applyCss(doc);
    if (doc.title && BRAND.name) {
      doc.title = doc.title.replace(/Freight Greatz/g, BRAND.name);
    }
    var logos = doc.querySelectorAll('img[src*="logo-full"], img[src*="emblem"], img[src*="favicon"], img[src*="icon-512"]');
    for (var i = 0; i < logos.length; i++) {
      var src = logos[i].getAttribute('src') || '';
      if (src.indexOf('logo-full') >= 0) logos[i].setAttribute('src', BRAND.logo.full);
      else if (src.indexOf('emblem-96') >= 0) logos[i].setAttribute('src', BRAND.logo.emblemSmall);
      else if (src.indexOf('emblem') >= 0) logos[i].setAttribute('src', BRAND.logo.emblem);
      else if (src.indexOf('favicon') >= 0) logos[i].setAttribute('src', BRAND.logo.favicon);
      else if (src.indexOf('icon-512') >= 0) logos[i].setAttribute('src', BRAND.logo.icon512);
    }
  }

  BRAND.applyCss = applyCss;
  BRAND.applyDocument = applyDocument;

  root.FG_BRAND = BRAND;
  if (typeof module === 'object' && module.exports) module.exports = BRAND;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
