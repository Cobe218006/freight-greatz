(function () {
  var b = window.FG_BRAND;
  if (!b) return;
  b.applyDocument(document);
  document.querySelectorAll('[data-brand]').forEach(function (el) {
    var key = el.getAttribute('data-brand');
    var val = key.split('.').reduce(function (o, k) { return o && o[k]; }, b);
    if (val != null) el.textContent = val;
  });
  document.querySelectorAll('[data-brand-href]').forEach(function (el) {
    var key = el.getAttribute('data-brand-href');
    if (key === 'tel') el.setAttribute('href', 'tel:' + b.phoneTel);
    if (key === 'mailto') el.setAttribute('href', 'mailto:' + b.supportEmail);
    if (key === 'email') el.setAttribute('href', 'mailto:' + b.email);
  });
  document.querySelectorAll('[data-brand-src]').forEach(function (el) {
    el.setAttribute('src', b.logo.emblemSmall);
  });
})();
