(function () {
  if (window.FG_BRAND) {
    FG_BRAND.applyDocument(document);
    document.getElementById('brandName').textContent = FG_BRAND.name + ' — verify a proof record';
  }
  var store = {
    all: async function () { return []; },
    put: async function () {},
    get: async function () { return null; }
  };
  document.getElementById('go').onclick = async function () {
    var out = document.getElementById('out');
    out.innerHTML = '';
    var raw = document.getElementById('json').value.trim();
    var want = document.getElementById('hash').value.trim().toLowerCase();
    if (!raw) { out.innerHTML = '<div class="banner bad">Paste a record or pack first.</div>'; return; }
    var data;
    try { data = JSON.parse(raw); } catch (e) {
      out.innerHTML = '<div class="banner bad">That is not valid JSON.</div>';
      return;
    }
    var vault = FGVault.create({ store: store, cryptoApi: FGCrypto });
    var records = data.records || (data.id && data.digest ? [data] : []);
    if (!records.length) {
      out.innerHTML = '<div class="banner bad">No sealed record found in that JSON.</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      var v = await vault.verifyRecord(rec);
      var hashOk = !want || rec.digest === want || rec.chainHash === want;
      html += '<div class="card"><div class="row"><b>' + (rec.id || 'record') + '</b>' +
        '<span class="pill ' + (v.ok && hashOk ? 'good' : 'bad') + '">' + (v.ok && hashOk ? 'UNCHANGED' : 'FAIL') + '</span></div>' +
        '<div class="muted">' + v.honesty + '</div>' +
        '<div class="hash">digest ' + (rec.digest || '') + '</div>' +
        '<div class="hash">recomputed ' + v.recomputedDigest + '</div>' +
        (want ? '<div class="muted">Compared hash: ' + (hashOk ? 'match' : 'does not match') + '</div>' : '') +
        '</div>';
    }
    out.innerHTML = html;
  };
})();
