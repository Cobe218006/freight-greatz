/* Freight Greatz Phase 1 ops console — local-first, role views. */
(function () {
  'use strict';

  var store = FGStore.create();
  var vault = FGVault.create({ store: store, cryptoApi: FGCrypto });
  var state = {
    role: localStorage.getItem('fg_ops_role') || 'owner',
    tab: 'command',
    passphrase: sessionStorage.getItem('fg_ops_pass') || '',
    loads: [],
    drivers: [],
    records: [],
    audit: [],
    compliance: [],
    ai: [],
    msg: ''
  };

  var LIFE = ['requested', 'quoted', 'accepted', 'assigned', 'picked_up', 'in_transit', 'delivered', 'invoiced'];

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function brand() { return window.FG_BRAND || { name: 'Freight Greatz', phoneDisplay: '(702) 279-7682' }; }

  async function refresh() {
    state.loads = await store.all('loads');
    state.drivers = await store.all('drivers');
    state.records = await store.all('vault');
    state.audit = await store.all('audit');
    state.compliance = await store.all('compliance');
    state.ai = await store.all('ai');
    if (!state.drivers.length) {
      var ownerDriver = {
        id: 'drv-owner',
        name: brand().ownerName || 'JC Majors',
        status: 'available',
        vehicle: (brand().vehicle && brand().vehicle.name) || '2016 Toyota Sequoia',
        hasTrailer: false,
        cargoMaxLb: (brand().vehicle && brand().vehicle.cargoMaxLb) || 1150,
        serviceArea: 'Las Vegas',
        licenseExpires: '',
        insuranceExpires: '',
        registrationExpires: ''
      };
      await store.put('drivers', ownerDriver.id, ownerDriver);
      state.drivers = [ownerDriver];
    }
  }

  function setMsg(t) { state.msg = t || ''; render(); }

  function nav() {
    var tabs = state.role === 'driver'
      ? [['inbox', 'Job inbox'], ['vault', 'Capture'], ['settings', 'Settings']]
      : state.role === 'dispatcher'
        ? [['loads', 'Load board'], ['dispatch', 'Dispatch'], ['trihaul', 'TriHaul'], ['vault', 'Proof Vault'], ['settings', 'Settings']]
        : [['command', 'Command'], ['loads', 'Loads'], ['dispatch', 'Dispatch'], ['trihaul', 'TriHaul'], ['vault', 'Proof Vault'], ['compliance', 'Compliance'], ['finance', 'Finance'], ['drivers', 'Drivers'], ['ai', 'AI log'], ['settings', 'Settings']];
    $('tabs').innerHTML = tabs.map(function (t) {
      return '<button type="button" data-tab="' + t[0] + '" aria-current="' + (state.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('');
  }

  function commandView() {
    var open = state.loads.filter(function (l) { return l.status !== 'delivered' && l.status !== 'invoiced' && l.status !== 'rejected'; });
    var unassigned = open.filter(function (l) { return !l.driverId; });
    var delayed = open.filter(function (l) { return l.delayed; });
    var fin = FGFinance.rollup(state.loads);
    var alerts = FGCompliance.insuranceAlerts(state.drivers, state.loads);
    var flags = FGAi.exceptions(state.loads, state.drivers);
    return '<div class="banner">Proof Vault is the core. A hash proves a record is unchanged. It does not prove a claim is true. Records are NOT ANCHORED.</div>' +
      '<div class="grid">' +
      kpi('Open loads', open.length) + kpi('Unassigned', unassigned.length) + kpi('Delayed', delayed.length) +
      kpi('Vault records', state.records.length) + kpi('Profit on file', '$' + fin.profit) + kpi('Exceptions', flags.length) +
      '</div>' +
      '<div class="card"><h2>Compliance and document alerts</h2>' +
      (alerts.length ? alerts.map(function (a) { return '<div class="muted">' + esc(a.who) + ' — ' + esc(a.text) + '</div>'; }).join('') : '<div class="muted">No alerts from the records on this device.</div>') +
      '</div>' +
      '<div class="card"><h2>Drivers available</h2>' +
      state.drivers.map(function (d) { return '<div>' + esc(d.name) + ' · ' + esc(d.status) + ' · ' + esc(d.vehicle) + '</div>'; }).join('') +
      '</div>';
  }

  function kpi(label, value) {
    return '<div class="card"><div class="muted">' + esc(label) + '</div><div class="kpi">' + esc(value) + '</div></div>';
  }

  function loadsView() {
    var rows = state.loads.map(function (l) {
      var ev = FGRules.evaluate(l);
      return '<tr><td>' + esc(l.id) + '<div class="muted">' + esc(l.client) + '</div></td><td>' + esc(l.from) + ' → ' + esc(l.to) + '</td><td>' + esc(l.weightLb) + ' lb</td><td><span class="pill">' + esc(l.status) + '</span></td><td>' +
        (ev.ok ? '<span class="pill good">Fits Sequoia rules</span>' : '<span class="pill bad">Rejected</span><div class="muted">' + ev.reasons.map(esc).join(' ') + '</div>') +
        '</td></tr>';
    }).join('');
    return '<div class="card"><h2>Post a load</h2>' +
      '<div class="grid">' +
      field('client', 'Client') + field('from', 'Pickup') + field('to', 'Delivery') +
      field('weightLb', 'Weight lb', 'number') + field('volumeCuFt', 'Volume cu ft', 'number') +
      field('revenue', 'Quoted revenue', 'number') + field('miles', 'Miles', 'number') +
      field('bolNumber', 'BOL number') + field('cargo', 'Cargo description') +
      '</div>' +
      '<label class="fld"><span>Needs a trailer</span><select id="needsTrailer"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
      '<label class="fld"><span>Medical courier</span><select id="medical"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
      '<button class="btn p" type="button" id="addLoad">Save load</button></div>' +
      '<div class="card"><h2>Lifecycle board</h2><p class="muted">requested → quoted → accepted → assigned → picked up → in transit → delivered → invoiced</p>' +
      '<table><thead><tr><th>Load</th><th>Lane</th><th>Weight</th><th>Status</th><th>Rules</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="muted">No loads on this device yet.</td></tr>') +
      '</tbody></table>' +
      state.loads.map(function (l) {
        return '<div class="row" style="margin-top:8px"><b>' + esc(l.id) + '</b>' +
          LIFE.map(function (s) { return '<button class="btn" type="button" data-life="' + l.id + '" data-status="' + s + '">' + s + '</button>'; }).join('') +
          '</div>';
      }).join('') +
      '</div>';
  }

  function field(id, label, type) {
    return '<label class="fld">' + esc(label) + '<input id="' + id + '" type="' + (type || 'text') + '"></label>';
  }

  function dispatchView() {
    return '<div class="card"><h2>Dispatch matcher</h2><p class="muted">Ranks drivers by availability, Sequoia capacity, document expiry, and service area. Rejected loads cannot be assigned.</p>' +
      state.loads.filter(function (l) { return l.status !== 'rejected'; }).map(function (l) {
        var m = FGDispatch.match(l, state.drivers, FGRules);
        return '<div class="card"><b>' + esc(l.id) + '</b> ' + esc(l.from) + ' → ' + esc(l.to) +
          (m.rejected ? '<div class="banner bad">' + m.reasons.map(esc).join(' ') + '</div>' :
            m.ranked.map(function (r) {
              return '<div class="row"><span>' + esc(r.driver.name) + ' · score ' + r.score + '</span>' +
                (r.eligible ? '<button class="btn p" type="button" data-assign="' + l.id + '" data-driver="' + r.driver.id + '">Assign</button>' : '<span class="pill warn">Not eligible</span>') +
                '<span class="muted">' + r.reasons.map(esc).join(' · ') + '</span></div>';
            }).join('')) +
          '</div>';
      }).join('') + '</div>';
  }

  function trihaulView() {
    var open = state.loads.filter(function (l) { return l.status !== 'rejected' && l.fromLat != null; });
    var three = FGTriHaul.plan(open, { size: 3, limit: 5 });
    var four = FGTriHaul.plan(open, { size: 4, limit: 5 });
    function block(title, plan) {
      if (!plan.routes.length) return '<div class="card"><h2>' + title + '</h2><div class="muted">' + esc(plan.note || 'No routes.') + ' Loads need pickup and delivery coordinates.</div></div>';
      return '<div class="card"><h2>' + title + '</h2>' + plan.routes.map(function (r) {
        return '<div class="card"><b>' + r.loadIds.join(' → ') + '</b><div class="muted">Loaded ' + r.loadedMi + ' mi · deadhead ' + r.deadheadMi + ' mi (' + r.deadheadPct + '%) · RPM $' + r.rpm + ' · profit $' + r.profit + '</div></div>';
      }).join('') + '</div>';
    }
    return block('3-load routes', three) + block('4-load routes', four);
  }

  function vaultView() {
    return '<div class="card"><h2>Seal a proof record</h2>' +
      '<label class="fld">Load<select id="vLoad">' + state.loads.filter(function (l) { return l.status !== 'rejected' && l.status !== 'cancelled'; }).map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.id) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld">Type<select id="vType"><option value="bol">BOL</option><option value="pod">POD</option><option value="rate_con">Rate confirmation</option><option value="insurance">Insurance</option><option value="signature">Signature</option><option value="photo">Photo / doc</option></select></label>' +
      field('vRef', 'Reference / BOL / POD number') +
      field('vPublic', 'Public note') +
      field('vPhone', 'Recipient phone (encrypted)') +
      field('vPolicy', 'Policy number (encrypted)') +
      '<label class="fld">Photo or document<input id="vFile" type="file" accept="image/*,.pdf" capture="environment"></label>' +
      '<div class="muted">Signature</div><canvas class="sig" id="sig" width="600" height="140"></canvas>' +
      '<div class="row"><button class="btn" type="button" id="sigClear">Clear signature</button><button class="btn p" type="button" id="sealRec">Seal record</button></div>' +
      '<p class="muted">Sensitive fields use AES-GCM with the owner passphrase from Settings. Photos stay on this device and are hashed with SHA-256.</p></div>' +
      '<div class="card"><h2>Sealed records</h2>' +
      (state.records.slice().reverse().map(function (r) {
        return '<div class="card"><div class="row"><b>' + esc(r.id) + '</b><span class="pill">' + esc(r.type) + '</span><span class="pill warn">NOT ANCHORED</span></div>' +
          '<div class="muted">' + esc(r.loadId || '') + ' · ' + esc(r.at) + '</div>' +
          '<div class="hash">SHA-256 ' + esc(r.digest) + '</div>' +
          '<div class="hash">chain ' + esc(r.chainHash) + '</div></div>';
      }).join('') || '<div class="muted">No sealed records yet.</div>') +
      '<div class="row"><button class="btn" type="button" id="verifyChain">Verify chain</button><button class="btn" type="button" id="exportPack">Export evidence pack</button><button class="btn" type="button" id="printPack">Print pack</button></div>' +
      '<div id="chainOut" class="muted"></div></div>';
  }

  function complianceView() {
    var key = FG_RUNTIME.get().fmcsaWebKey;
    return '<div class="banner ' + (key ? '' : 'warn') + '">' + (key ? 'FMCSA webKey is on this device. Checks call QCMobile live.' : 'NEEDS KEY — add an FMCSA QCMobile webKey in Settings. This screen will not invent a carrier result.') + '</div>' +
      '<div class="card"><h2>FMCSA lookup</h2>' +
      '<label class="fld">Search by<select id="fKind"><option value="dot">DOT number</option><option value="mc">MC number</option></select></label>' +
      field('fVal', 'Number') +
      '<button class="btn p" type="button" id="fmcsaGo">Run live check</button>' +
      '<div id="fmcsaOut" class="muted" style="margin-top:8px"></div></div>' +
      '<div class="card"><h2>Check history</h2>' +
      (state.compliance.slice().reverse().map(function (c) {
        return '<div class="muted">' + esc(c.at) + ' · ' + esc(c.status) + ' · ' + esc((c.query && (c.query.kind + ' ' + c.query.value)) || '') + '</div>';
      }).join('') || '<div class="muted">No checks recorded yet. Every check writes an audit row.</div>') +
      '</div>';
  }

  function financeView() {
    var roll = FGFinance.rollup(state.loads);
    return '<div class="grid">' + kpi('Revenue', '$' + roll.revenue) + kpi('Cost', '$' + roll.cost) + kpi('Profit', '$' + roll.profit) + kpi('Unbilled', roll.unbilled) + '</div>' +
      '<div class="card"><h2>Per-load financials</h2><table><thead><tr><th>Load</th><th>Revenue</th><th>Cost</th><th>Profit</th><th>RPM</th><th>Margin</th></tr></thead><tbody>' +
      (roll.rows.map(function (r) {
        return '<tr><td>' + esc(r.loadId) + '</td><td>$' + r.revenue + '</td><td>$' + r.cost + '</td><td>$' + r.profit + '</td><td>$' + r.rpm + '</td><td>' + r.marginPct + '%</td></tr>';
      }).join('') || '<tr><td colspan="6" class="muted">No loads yet.</td></tr>') +
      '</tbody></table><p class="muted">Figures use the amounts entered on each load. This app publishes no price list.</p></div>';
  }

  function driversView() {
    return '<div class="card"><h2>Add or update a driver</h2>' +
      field('dName', 'Name') + field('dLic', 'License expires', 'date') + field('dIns', 'Insurance expires', 'date') + field('dReg', 'Registration expires', 'date') +
      '<button class="btn p" type="button" id="saveDriver">Save driver</button></div>' +
      state.drivers.map(function (d) {
        var alerts = FGDispatch.driverAlerts(d);
        return '<div class="card"><b>' + esc(d.name) + '</b><div class="muted">' + esc(d.vehicle) + ' · ' + esc(d.status) + '</div>' +
          alerts.map(function (a) { return '<div class="pill ' + a.level + '">' + esc(a.text) + '</div> '; }).join('') + '</div>';
      }).join('');
  }

  function aiView() {
    var flags = FGAi.exceptions(state.loads, state.drivers);
    return '<div class="card"><h2>Rules exceptions</h2><p class="muted">These flags come from rules, not a model. Confidence is shown. Nothing is acted on until a human approves.</p>' +
      (flags.map(function (f) {
        return '<div class="card"><b>' + esc(f.kind) + '</b> <span class="pill">confidence ' + f.confidence + '</span><div>' + esc(f.text) + '</div><div class="muted">' + esc(f.action) + '</div>' +
          '<button class="btn" type="button" data-flag="' + esc(f.id) + '">Log for review</button></div>';
      }).join('') || '<div class="muted">No exceptions on the current records.</div>') +
      '</div><div class="card"><h2>AI / assist log</h2>' +
      (state.ai.slice().reverse().map(function (r) {
        return '<div class="card"><div class="row"><b>' + esc(r.id) + '</b><span class="pill">' + esc(r.source) + '</span><span class="pill">confidence ' + esc(r.confidence) + '</span>' +
          (r.approved ? '<span class="pill good">Approved</span>' : '<span class="pill warn">Needs human approval</span>') + '</div>' +
          '<div>' + esc(r.text) + '</div>' +
          (r.approved ? '' : '<button class="btn p" type="button" data-approve="' + esc(r.id) + '">Approve</button>') +
          '</div>';
      }).join('') || '<div class="muted">No logged outputs yet.</div>') + '</div>';
  }

  function inboxView() {
    var mine = state.loads.filter(function (l) { return l.status !== 'rejected' && l.status !== 'cancelled' && (l.driverId === 'drv-owner' || !l.driverId); });
    var next = mine.filter(function (l) { return l.status !== 'delivered' && l.status !== 'invoiced' && l.status !== 'rejected'; })[0];
    return '<div class="card"><h2>Driver inbox</h2>' +
      (next ? '<div class="driver-next">Next: ' + esc(next.id) + ' · ' + esc(next.from) + ' → ' + esc(next.to) + '</div><div class="muted">Status ' + esc(next.status) + ' · ' + esc(next.weightLb) + ' lb</div>' +
        '<button class="btn p" type="button" data-life="' + next.id + '" data-status="' + nextStatus(next.status) + '">Mark ' + nextStatus(next.status) + '</button>'
        : '<div class="muted">No open job on this device.</div>') +
      '</div>' +
      mine.map(function (l) { return '<div class="card"><b>' + esc(l.id) + '</b> · ' + esc(l.status) + '<div class="muted">' + esc(l.cargo || '') + '</div></div>'; }).join('');
  }

  function nextStatus(s) {
    var i = LIFE.indexOf(s);
    return LIFE[Math.min(LIFE.length - 1, i + 1)] || 'picked_up';
  }

  function settingsView() {
    var cfg = FG_RUNTIME.get();
    return '<div class="card"><h2>Role view</h2><p class="muted">This switch changes the screens on this device. It is not server access control.</p>' +
      '<label class="fld">Role<select id="roleSel"><option value="owner">Owner</option><option value="dispatcher">Dispatcher</option><option value="driver">Driver</option></select></label></div>' +
      '<div class="card"><h2>Owner passphrase</h2><p class="muted">Used only on this device to encrypt sensitive vault fields. It is kept in session storage, not in the backup file as plaintext records.</p>' +
      '<label class="fld">Passphrase<input id="pass" type="password" value="' + esc(state.passphrase) + '"></label>' +
      '<button class="btn p" type="button" id="savePass">Use passphrase this session</button></div>' +
      '<div class="card"><h2>Keys</h2><p class="muted">Placeholders only in the repo. Paste keys here; they stay in this browser.</p>' +
      '<label class="fld">FMCSA webKey<input id="kFmcsa" type="password" value="' + esc(cfg.fmcsaWebKey) + '"></label>' +
      '<label class="fld">Supabase URL<input id="kSbUrl" value="' + esc(cfg.supabaseUrl) + '"></label>' +
      '<label class="fld">Supabase publishable key<input id="kSbKey" type="password" value="' + esc(cfg.supabaseAnonKey) + '"></label>' +
      '<button class="btn p" type="button" id="saveKeys">Save keys on this device</button></div>' +
      '<div class="card"><h2>Backup</h2><div class="row"><button class="btn" type="button" id="exportAll">Export backup</button><label class="btn">Import backup<input id="importAll" type="file" accept="application/json" hidden></label></div></div>' +
      '<div class="card"><h2>Public verify</h2><p class="muted"><a href="../verify.html">Open the public verify page</a></p></div>';
  }

  function render() {
    nav();
    var html = state.msg ? '<div class="banner">' + esc(state.msg) + '</div>' : '';
    if (state.role === 'driver' && state.tab === 'command') state.tab = 'inbox';
    if (state.tab === 'command') html += commandView();
    else if (state.tab === 'loads') html += loadsView();
    else if (state.tab === 'dispatch') html += dispatchView();
    else if (state.tab === 'trihaul') html += trihaulView();
    else if (state.tab === 'vault') html += vaultView();
    else if (state.tab === 'compliance') html += complianceView();
    else if (state.tab === 'finance') html += financeView();
    else if (state.tab === 'drivers') html += driversView();
    else if (state.tab === 'ai') html += aiView();
    else if (state.tab === 'inbox') html += inboxView();
    else html += settingsView();
    $('main').innerHTML = html;
    bind();
    if (state.tab === 'vault') setupSig();
    if ($('roleSel')) $('roleSel').value = state.role;
  }

  function setupSig() {
    var c = $('sig');
    if (!c) return;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    var draw = false;
    function pos(e) {
      var r = c.getBoundingClientRect();
      var t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * (c.width / r.width), y: (t.clientY - r.top) * (c.height / r.height) };
    }
    function start(e) { draw = true; var p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); }
    function move(e) { if (!draw) return; var p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault(); }
    function end() { draw = false; }
    c.onmousedown = start; c.onmousemove = move; c.onmouseup = end; c.onmouseleave = end;
    c.ontouchstart = start; c.ontouchmove = move; c.ontouchend = end;
  }

  function bind() {
    $('tabs').onclick = function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      state.tab = b.getAttribute('data-tab');
      state.msg = '';
      render();
    };
    var add = $('addLoad');
    if (add) add.onclick = onAddLoad;
    document.querySelectorAll('[data-life]').forEach(function (b) {
      b.onclick = async function () {
        var load = await store.get('loads', b.getAttribute('data-life'));
        if (!load) return;
        load.status = b.getAttribute('data-status');
        await store.put('loads', load.id, load);
        await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.status', ref: load.id, detail: { status: load.status } });
        await refresh(); render();
      };
    });
    document.querySelectorAll('[data-assign]').forEach(function (b) {
      b.onclick = async function () {
        var load = await store.get('loads', b.getAttribute('data-assign'));
        var m = FGDispatch.match(load, state.drivers, FGRules);
        if (m.rejected) { setMsg(m.reasons.join(' ')); return; }
        load.driverId = b.getAttribute('data-driver');
        load.status = 'assigned';
        await store.put('loads', load.id, load);
        await vault.appendAudit({ actor: state.role, role: state.role, action: 'dispatch.assign', ref: load.id, detail: { driverId: load.driverId } });
        await refresh(); setMsg('Assigned ' + load.id);
      };
    });
    if ($('sealRec')) $('sealRec').onclick = onSeal;
    if ($('sigClear')) $('sigClear').onclick = function () { setupSig(); };
    if ($('verifyChain')) $('verifyChain').onclick = async function () {
      var v = await vault.verifyChain();
      var a = await vault.verifyAudit();
      $('chainOut').textContent = (v.ok && a.ok) ? ('Chain intact · ' + v.count + ' records · audit ' + a.count) : 'CHAIN FAIL';
    };
    if ($('exportPack')) $('exportPack').onclick = downloadPack;
    if ($('printPack')) $('printPack').onclick = function () { window.print(); };
    if ($('fmcsaGo')) $('fmcsaGo').onclick = onFmcsa;
    if ($('saveDriver')) $('saveDriver').onclick = onSaveDriver;
    if ($('roleSel')) $('roleSel').onchange = function () {
      state.role = $('roleSel').value;
      localStorage.setItem('fg_ops_role', state.role);
      state.tab = state.role === 'driver' ? 'inbox' : 'command';
      render();
    };
    if ($('savePass')) $('savePass').onclick = function () {
      state.passphrase = $('pass').value;
      sessionStorage.setItem('fg_ops_pass', state.passphrase);
      setMsg('Passphrase held for this session only.');
    };
    if ($('saveKeys')) $('saveKeys').onclick = function () {
      FG_RUNTIME.save({ fmcsaWebKey: $('kFmcsa').value, supabaseUrl: $('kSbUrl').value, supabaseAnonKey: $('kSbKey').value });
      setMsg('Keys saved on this device only.');
    };
    if ($('exportAll')) $('exportAll').onclick = async function () {
      var pack = await FGStore.exportAll(store);
      download('fg-ops-backup.json', JSON.stringify(pack, null, 2));
    };
    if ($('importAll')) $('importAll').onchange = async function () {
      var f = $('importAll').files[0];
      if (!f) return;
      var pack = JSON.parse(await f.text());
      await FGStore.importAll(store, pack);
      await refresh(); setMsg('Backup imported.');
    };
    document.querySelectorAll('[data-flag]').forEach(function (b) {
      b.onclick = async function () {
        var flags = FGAi.exceptions(state.loads, state.drivers);
        var f = flags.filter(function (x) { return x.id === b.getAttribute('data-flag'); })[0];
        if (!f) return;
        await FGAi.logOutput(store, vault, { source: 'rules', kind: f.kind, confidence: f.confidence, text: f.text, proposedAction: f.action, actor: state.role, role: state.role });
        await refresh(); setMsg('Logged for human review. No action was taken.');
      };
    });
    document.querySelectorAll('[data-approve]').forEach(function (b) {
      b.onclick = async function () {
        await FGAi.approve(store, vault, b.getAttribute('data-approve'), state.role);
        await refresh(); setMsg('Approved. The proposed action still has to be carried out by a person.');
      };
    });
  }

  async function onAddLoad() {
    var load = {
      id: 'LD-' + Date.now().toString(16).toUpperCase(),
      client: $('client').value.trim(),
      from: $('from').value.trim(),
      to: $('to').value.trim(),
      weightLb: Number($('weightLb').value || 0),
      volumeCuFt: $('volumeCuFt').value === '' ? null : Number($('volumeCuFt').value),
      revenue: Number($('revenue').value || 0),
      miles: Number($('miles').value || 0),
      bolNumber: $('bolNumber').value.trim(),
      cargo: $('cargo').value.trim(),
      needsTrailer: $('needsTrailer').value === 'yes',
      medical: $('medical').value === 'yes',
      status: 'requested',
      fromLat: 36.17, fromLon: -115.14, toLat: 36.08, toLon: -115.17,
      createdAt: new Date().toISOString()
    };
    var ev = FGRules.evaluate(load);
    if (!ev.ok) {
      load.status = 'rejected';
      await store.put('loads', load.id, load);
      await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.reject', ref: load.id, detail: { reasons: ev.reasons } });
      await refresh(); setMsg('Load rejected: ' + ev.reasons.join(' '));
      return;
    }
    await store.put('loads', load.id, load);
    await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.create', ref: load.id, detail: { weightLb: load.weightLb } });
    await refresh(); setMsg('Load saved' + (ev.warnings.length ? ' · ' + ev.warnings.join(' ') : ''));
  }

  async function onSeal() {
    try {
      var file = $('vFile').files[0];
      var fileHashes = [];
      if (file) {
        var buf = await file.arrayBuffer();
        var hash = await FGCrypto.sha256Bytes(new Uint8Array(buf));
        var blobId = 'blob-' + hash.slice(0, 12);
        await store.put('blobs', blobId, { id: blobId, name: file.name, type: file.type, hash: hash, bytes: Array.from(new Uint8Array(buf)) });
        fileHashes.push({ name: file.name, sha256: hash, blobId: blobId });
      }
      var sig = $('sig') ? $('sig').toDataURL('image/png') : '';
      var sensitive = {};
      if ($('vPhone').value.trim()) sensitive.recipientPhone = $('vPhone').value.trim();
      if ($('vPolicy').value.trim()) sensitive.policyNumber = $('vPolicy').value.trim();
      if (sig && sig.length > 100) sensitive.signatureData = sig;
      if (Object.keys(sensitive).length && !state.passphrase) {
        setMsg('Set the owner passphrase in Settings before sealing sensitive fields.');
        return;
      }
      var rec = await vault.seal({
        type: $('vType').value,
        loadId: $('vLoad').value || null,
        actor: state.role,
        role: state.role,
        passphrase: state.passphrase,
        publicPayload: { ref: $('vRef').value.trim(), note: $('vPublic').value.trim() },
        sensitive: sensitive,
        fileHashes: fileHashes
      });
      await refresh(); setMsg('Sealed ' + rec.id + ' · SHA-256 ' + rec.digest.slice(0, 16) + '…');
    } catch (e) {
      setMsg(String(e && e.message ? e.message : e));
    }
  }

  async function onFmcsa() {
    var result = await FGCompliance.lookup($('fKind').value, $('fVal').value.trim());
    await FGCompliance.recordCheck(store, vault, result, state.role, state.role);
    await refresh();
    var out = $('fmcsaOut');
    if (out) {
      out.textContent = result.ok ? ('LIVE result received at ' + result.at + '. Review the raw FMCSA payload in the check history export. A registry hit does not prove every claim.') : result.message;
    }
    state.msg = result.ok ? 'Live FMCSA check recorded.' : result.message;
    render();
    if ($('fmcsaOut')) $('fmcsaOut').textContent = result.ok ? ('LIVE · ' + result.at) : result.message;
  }

  async function onSaveDriver() {
    var d = {
      id: 'drv-' + Date.now().toString(16),
      name: $('dName').value.trim() || 'Driver',
      status: 'available',
      vehicle: 'Contractor vehicle',
      hasTrailer: false,
      cargoMaxLb: 1150,
      serviceArea: 'Las Vegas',
      licenseExpires: $('dLic').value,
      insuranceExpires: $('dIns').value,
      registrationExpires: $('dReg').value
    };
    await store.put('drivers', d.id, d);
    await vault.appendAudit({ actor: state.role, role: state.role, action: 'driver.save', ref: d.id, detail: { name: d.name } });
    await refresh(); setMsg('Driver saved.');
  }

  async function downloadPack() {
    var pack = await vault.evidencePack(null);
    download('fg-evidence-pack.json', JSON.stringify(pack, null, 2));
  }

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
  }

  async function boot() {
    if (window.FG_BRAND) {
      FG_BRAND.applyDocument(document);
      $('brandName').textContent = FG_BRAND.name + ' ops';
      $('brandSub').textContent = FG_BRAND.slogan + ' · ' + FG_BRAND.phoneDisplay;
      $('logo').src = '../' + FG_BRAND.logo.emblemSmall;
    }
    await refresh();
    if (state.role === 'driver') state.tab = 'inbox';
    render();
  }

  boot();
})();
