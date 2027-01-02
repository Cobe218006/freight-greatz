/* Evidence, accounting, and factoring exports. ZIP uses stored (uncompressed) entries. */
(function (root) {
  'use strict';

  function crc32(bytes) {
    var c = ~0;
    for (var i = 0; i < bytes.length; i++) {
      c ^= bytes[i];
      for (var k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  }

  function u16(n) { return [n & 255, (n >>> 8) & 255]; }
  function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }

  function zipStore(files) {
    var chunks = [];
    var central = [];
    var offset = 0;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name);
      var data = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data;
      var crc = crc32(data);
      var local = [].concat([0x50, 0x4b, 0x03, 0x04], u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      chunks.push(new Uint8Array(local), name, data);
      var cen = [].concat([0x50, 0x4b, 0x01, 0x02], u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset));
      central.push(new Uint8Array(cen), name);
      offset += local.length + name.length + data.length;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array([].concat([0x50, 0x4b, 0x05, 0x06], u16(0), u16(0), u16(files.length), u16(files.length), u32(centralSize), u32(offset), u16(0)));
    var total = offset + centralSize + end.length;
    var out = new Uint8Array(total);
    var p = 0;
    chunks.concat(central).concat([end]).forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  function csvEscape(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function accountingCsv(loads) {
    var rows = [['InvoiceNo', 'Customer', 'LoadId', 'Amount', 'Status', 'Date']];
    (loads || []).filter(function (l) { return l.status !== 'rejected'; }).forEach(function (l) {
      rows.push([l.invoiceId || l.id, l.client || '', l.id, l.revenue || 0, l.invoiceStatus || l.status, (l.createdAt || '').slice(0, 10)]);
    });
    return rows.map(function (r) { return r.map(csvEscape).join(','); }).join('\n');
  }

  function factoringPacket(loads, records) {
    return {
      kind: 'freight-greatz-factoring-packet',
      exportedAt: new Date().toISOString(),
      honesty: 'This packet prepares documents. Freight Greatz is not a lender or factor. No funding is executed here.',
      loads: (loads || []).filter(function (l) { return l.status !== 'rejected'; }),
      proof: (records || []).map(function (r) { return { id: r.id, type: r.type, loadId: r.loadId, digest: r.digest, chainHash: r.chainHash }; })
    };
  }

  function printableHtml(pack, brand) {
    var name = (brand && brand.name) || 'Freight Greatz';
    var rows = (pack.records || []).map(function (r) {
      return '<tr><td>' + r.id + '</td><td>' + r.type + '</td><td>' + (r.loadId || '') + '</td><td>' + r.digest + '</td></tr>';
    }).join('');
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + name + ' evidence pack</title></head><body>' +
      '<h1>' + name + ' evidence pack</h1>' +
      '<p>Hashes prove integrity only. Records are NOT ANCHORED and NOT MINTED ON-CHAIN.</p>' +
      '<p>Exported ' + pack.exportedAt + '</p>' +
      '<table border="1" cellpadding="6"><thead><tr><th>ID</th><th>Type</th><th>Load</th><th>SHA-256</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p>Chain intact: ' + (pack.chain && pack.chain.ok ? 'yes' : 'no') + '</p>' +
      '</body></html>';
  }

  async function evidenceZip(pack, brand) {
    var json = JSON.stringify(pack, null, 2);
    var html = printableHtml(pack, brand);
    var digest = await root.FGCrypto.sha256Text(json);
    return zipStore([
      { name: 'evidence.json', data: json },
      { name: 'evidence.html', data: html },
      { name: 'SHA256.txt', data: digest + '  evidence.json\n' }
    ]);
  }

  var api = { zipStore: zipStore, accountingCsv: accountingCsv, factoringPacket: factoringPacket, printableHtml: printableHtml, evidenceZip: evidenceZip };
  root.FGPack = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
