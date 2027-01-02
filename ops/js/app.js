/* Freight Greatz Phase 2 ops console — local-first, role-locked, offline. */
(function () {
  'use strict';

  var store = FGStore.create();
  var vault = FGVault.create({ store: store, cryptoApi: FGCrypto });
  var state = {
    role: 'owner',
    tab: 'command',
    passphrase: sessionStorage.getItem('fg_ops_pass') || '',
    loads: [], drivers: [], records: [], audit: [], compliance: [], ai: [],
    conflicts: [], outbox: [], metrics: null, msg: '', locked: true
  };
  var LIFE = ['requested', 'quoted', 'accepted', 'assigned', 'picked_up', 'in_transit', 'delivered', 'invoiced'];
  var camStream = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function brand() { return window.FG_BRAND || { name: 'Freight Greatz', phoneDisplay: '(702) 279-7682' }; }
  function field(id, label, type) {
    return '<label class="fld">' + esc(label) + '<input id="' + id + '" type="' + (type || 'text') + '"></label>';
  }
  function kpi(label, value) {
    return '<div class="card"><div class="muted">' + esc(label) + '</div><div class="kpi">' + esc(value) + '</div></div>';
  }

  async function refresh() {
    state.loads = await store.all('loads');
    state.drivers = await store.all('drivers');
    state.records = await store.all('vault');
    state.audit = await store.all('audit');
    state.compliance = await store.all('compliance');
    state.ai = await store.all('ai');
    state.conflicts = await store.all('conflicts');
    state.outbox = await FGSync.pending(store);
    state.metrics = await FGMetrics.summary(store, state.loads, state.records);
    if (!state.drivers.length) {
      var ownerDriver = {
        id: 'drv-owner', name: brand().ownerName || 'JC Majors', status: 'available',
        vehicle: (brand().vehicle && brand().vehicle.name) || '2016 Toyota Sequoia',
        hasTrailer: false, cargoMaxLb: (brand().vehicle && brand().vehicle.cargoMaxLb) || 1150,
        serviceArea: 'Las Vegas', licenseExpires: '', insuranceExpires: '', registrationExpires: '', version: 1
      };
      await store.put('drivers', ownerDriver.id, ownerDriver);
      state.drivers = [ownerDriver];
    }
  }

  function setMsg(t) { state.msg = t || ''; render(); }

  function showLock(mode) {
    var el = $('lock');
    el.hidden = false;
    state.locked = true;
    if (mode === 'setup') {
      el.innerHTML = '<div class="card"><h2>Set a device PIN</h2><p class="muted">This PIN locks the ops console on this device. It is not a cloud account.</p>' +
        field('pin1', 'PIN', 'password') + field('pin2', 'PIN again', 'password') +
        '<label class="fld">Role<select id="pinRole"><option value="owner">Owner</option><option value="dispatcher">Dispatcher</option><option value="driver">Driver</option></select></label>' +
        '<button class="btn p big" type="button" id="pinSave">Save PIN and unlock</button></div>';
      $('pinSave').onclick = async function () {
        if ($('pin1').value !== $('pin2').value) { alert('PINs do not match.'); return; }
        await FGAuth.setPin($('pin1').value);
        FGAuth.startSession($('pinRole').value);
        state.role = $('pinRole').value;
        el.hidden = true; state.locked = false;
        await bootApp();
      };
    } else {
      el.innerHTML = '<div class="card"><h2>Unlock</h2><p class="muted">Session locks after 15 minutes idle.</p>' +
        field('pinIn', 'PIN', 'password') +
        '<label class="fld">Role<select id="unlockRole"><option value="owner">Owner</option><option value="dispatcher">Dispatcher</option><option value="driver">Driver</option></select></label>' +
        '<button class="btn p big" type="button" id="pinGo">Unlock</button>' +
        (FGAuth.webauthnAvailable() ? '<button class="btn big" type="button" id="pkGo">Unlock with passkey</button>' : '<p class="muted">Passkey unlock is not available in this browser.</p>') +
        '</div>';
      $('pinGo').onclick = async function () {
        if (!(await FGAuth.checkPin($('pinIn').value))) { alert('PIN did not match.'); return; }
        FGAuth.startSession($('unlockRole').value);
        state.role = $('unlockRole').value;
        el.hidden = true; state.locked = false;
        await bootApp();
      };
      if ($('pkGo')) $('pkGo').onclick = async function () {
        var r = await FGAuth.unlockPasskey();
        if (!r.ok) { alert(r.message); return; }
        FGAuth.startSession($('unlockRole').value);
        state.role = $('unlockRole').value;
        el.hidden = true; state.locked = false;
        await bootApp();
      };
    }
  }

  function nav() {
    var tabs = [
      ['command', 'Command'], ['inbox', 'Job inbox'], ['loads', 'Loads'], ['dispatch', 'Dispatch'],
      ['trihaul', 'TriHaul'], ['vault', 'Proof Vault'], ['compliance', 'Compliance'], ['finance', 'Finance'],
      ['drivers', 'Drivers'], ['ai', 'AI log'], ['integrations', 'Integrations'], ['metrics', 'Metrics'], ['settings', 'Settings']
    ].filter(function (t) { return FGAuth.can(state.role, t[0]); });
    $('tabs').innerHTML = tabs.map(function (t) {
      return '<button type="button" data-tab="' + t[0] + '" aria-current="' + (state.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('');
  }

  function commandView() {
    var open = state.loads.filter(function (l) { return l.status !== 'delivered' && l.status !== 'invoiced' && l.status !== 'rejected'; });
    var fin = FGFinance.rollup(state.loads);
    var alerts = FGCompliance.insuranceAlerts(state.drivers, state.loads);
    var flags = FGAi.exceptions(state.loads, state.drivers);
    return '<div class="banner">Proof Vault is the core. A hash proves a record is unchanged. It does not prove a claim is true. Records are NOT ANCHORED.</div>' +
      '<div class="grid">' + kpi('Open loads', open.length) + kpi('Unassigned', open.filter(function (l) { return !l.driverId; }).length) +
      kpi('Vault records', state.records.length) + kpi('Profit on file', '$' + fin.profit) + kpi('Exceptions', flags.length) +
      kpi('Outbox', state.outbox.length) + kpi('Conflicts', state.conflicts.filter(function (c) { return c.status === 'open'; }).length) + '</div>' +
      '<div class="card"><h2>Compliance and document alerts</h2>' +
      (alerts.length ? alerts.map(function (a) { return '<div class="muted">' + esc(a.who) + ' — ' + esc(a.text) + '</div>'; }).join('') : '<div class="muted">No alerts from the records on this device.</div>') + '</div>';
  }

  function loadsView() {
    var rows = state.loads.map(function (l) {
      var ev = FGRules.evaluate(l);
      return '<tr><td>' + esc(l.id) + '<div class="muted">' + esc(l.client) + '</div></td><td>' + esc(l.from) + ' → ' + esc(l.to) + '</td><td>' + esc(l.weightLb) + ' lb</td><td><span class="pill">' + esc(l.status) + '</span></td><td>' +
        (ev.ok ? '<span class="pill good">Fits Sequoia rules</span>' : '<span class="pill bad">Rejected</span><div class="muted">' + ev.reasons.map(esc).join(' ') + '</div>') + '</td></tr>';
    }).join('');
    return '<div class="card"><h2>Post a load</h2><div class="grid">' +
      field('client', 'Client') + field('from', 'Pickup') + field('to', 'Delivery') +
      field('weightLb', 'Weight lb', 'number') + field('volumeCuFt', 'Volume cu ft', 'number') +
      field('revenue', 'Quoted revenue', 'number') + field('miles', 'Miles', 'number') +
      field('bolNumber', 'BOL number') + field('cargo', 'Cargo description') + field('dot', 'Carrier DOT') + field('mc', 'Carrier MC') +
      '</div>' +
      '<label class="fld"><span>Needs a trailer</span><select id="needsTrailer"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
      '<label class="fld"><span>Medical courier</span><select id="medical"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
      '<label class="fld"><span>Insurance certificate on file</span><select id="insuranceCert"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
      '<button class="btn p" type="button" id="addLoad">Save load</button></div>' +
      '<div class="card"><h2>Lifecycle board</h2><table><thead><tr><th>Load</th><th>Lane</th><th>Weight</th><th>Status</th><th>Rules</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="muted">No loads on this device yet.</td></tr>') + '</tbody></table>' +
      state.loads.map(function (l) {
        return '<div class="row" style="margin-top:8px"><b>' + esc(l.id) + '</b>' +
          LIFE.map(function (s) { return '<button class="btn" type="button" data-life="' + l.id + '" data-status="' + s + '">' + s + '</button>'; }).join('') + '</div>';
      }).join('') + '</div>';
  }

  function dispatchView() {
    return '<div class="card"><h2>Dispatch matcher</h2><p class="muted">Compliance blocks run before assignment: Sequoia rules, BOL, insurance certificate, expired insurance.</p>' +
      state.loads.filter(function (l) { return l.status !== 'rejected'; }).map(function (l) {
        var m = FGDispatch.match(l, state.drivers, FGRules, state.compliance.filter(function (c) { return c.ok; }));
        return '<div class="card"><b>' + esc(l.id) + '</b> ' + esc(l.from) + ' → ' + esc(l.to) +
          (m.rejected ? '<div class="banner bad">' + m.reasons.map(esc).join(' ') + '</div>' :
            m.ranked.map(function (r) {
              return '<div class="row"><span>' + esc(r.driver.name) + ' · score ' + r.score + '</span>' +
                (r.eligible ? '<button class="btn p" type="button" data-assign="' + l.id + '" data-driver="' + r.driver.id + '">Assign</button>' : '<span class="pill warn">Not eligible</span>') +
                '<span class="muted">' + r.reasons.map(esc).join(' · ') + '</span></div>';
            }).join('')) + '</div>';
      }).join('') + '</div>';
  }

  function trihaulView() {
    var open = state.loads.filter(function (l) { return l.status !== 'rejected' && l.fromLat != null; });
    function block(title, plan) {
      if (!plan.routes.length) return '<div class="card"><h2>' + title + '</h2><div class="muted">' + esc(plan.note || 'No routes.') + '</div></div>';
      return '<div class="card"><h2>' + title + '</h2>' + plan.routes.map(function (r) {
        return '<div class="card"><b>' + r.loadIds.join(' → ') + '</b><div class="muted">Loaded ' + r.loadedMi + ' mi · deadhead ' + r.deadheadMi + ' mi · RPM $' + r.rpm + ' · profit $' + r.profit + '</div></div>';
      }).join('') + '</div>';
    }
    return block('3-load routes', FGTriHaul.plan(open, { size: 3, limit: 5 })) + block('4-load routes', FGTriHaul.plan(open, { size: 4, limit: 5 }));
  }

  function vaultView() {
    return '<div class="card"><h2>Seal a proof record</h2>' +
      '<label class="fld">Load<select id="vLoad">' + state.loads.filter(function (l) { return l.status !== 'rejected'; }).map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.id) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld">Type<select id="vType"><option value="bol">BOL</option><option value="pod">POD</option><option value="rate_con">Rate confirmation</option><option value="insurance">Insurance</option><option value="signature">Signature</option><option value="photo">Photo / doc</option></select></label>' +
      field('vRef', 'Reference / BOL / POD number') + field('vPublic', 'Public note') +
      field('vPhone', 'Recipient phone (encrypted)') + field('vPolicy', 'Policy number (encrypted)') +
      '<label class="fld">Photo or document<input id="vFile" type="file" accept="image/*,.pdf" capture="environment"></label>' +
      '<video class="cam" id="cam" autoplay playsinline hidden></video>' +
      '<div class="row"><button class="btn" type="button" id="camStart">Open camera</button><button class="btn" type="button" id="camSnap">Capture photo</button></div>' +
      '<canvas id="snap" hidden></canvas>' +
      '<div class="muted">Signature</div><canvas class="sig" id="sig" width="600" height="140"></canvas>' +
      '<div class="row"><button class="btn" type="button" id="sigClear">Clear signature</button><button class="btn p" type="button" id="sealRec">Seal record</button></div>' +
      '<p class="muted">Camera capture stores the photo in IndexedDB on this device, including offline. Corrections create a new version; sealed records are not deleted.</p></div>' +
      '<div class="card"><h2>Correct a sealed record</h2>' + field('corrId', 'Original record ID') + field('corrNote', 'Correction note') +
      '<button class="btn" type="button" id="corrGo">File correction</button></div>' +
      '<div class="card"><h2>Sealed records</h2>' +
      (state.records.slice().reverse().map(function (r) {
        return '<div class="card"><div class="row"><b>' + esc(r.id) + '</b><span class="pill">' + esc(r.type) + '</span><span class="pill warn">NOT ANCHORED</span><span class="pill">v' + esc(r.version || 1) + '</span></div>' +
          (r.supersedes ? '<div class="muted">Corrects ' + esc(r.supersedes) + '</div>' : '') +
          '<div class="hash">SHA-256 ' + esc(r.digest) + '</div></div>';
      }).join('') || '<div class="muted">No sealed records yet.</div>') +
      '<div class="row"><button class="btn" type="button" id="verifyChain">Verify chain</button><button class="btn" type="button" id="exportPack">Export JSON</button><button class="btn" type="button" id="exportZip">Export signed ZIP</button><button class="btn" type="button" id="printPack">Print pack</button><button class="btn" type="button" id="stampPack">Request timestamp</button></div>' +
      '<div id="chainOut" class="muted"></div><p class="muted"><a href="../retention.html">Retention and deletion policy</a> · <a href="../custody.html">Chain-of-custody statement</a></p></div>';
  }

  function complianceView() {
    var key = FG_RUNTIME.get().fmcsaWebKey;
    return '<div class="banner ' + (key ? '' : 'warn') + '">' + (key ? 'FMCSA webKey is on this device. Checks call QCMobile live, including authority, out-of-service, and BASICs.' : 'NEEDS KEY — add an FMCSA QCMobile webKey in Settings. This screen will not invent a carrier result.') + '</div>' +
      '<div class="card"><h2>FMCSA lookup</h2><label class="fld">Search by<select id="fKind"><option value="dot">DOT number</option><option value="mc">MC number</option></select></label>' +
      field('fVal', 'Number') + '<button class="btn p" type="button" id="fmcsaGo">Run live check</button><div id="fmcsaOut" class="muted"></div></div>' +
      '<div class="card"><h2>Insurance certificate</h2>' + field('certDriver', 'Driver ID') + field('certExp', 'Expires', 'date') +
      '<label class="fld">Certificate file<input id="certFile" type="file" accept="image/*,.pdf" capture="environment"></label>' +
      '<button class="btn p" type="button" id="certSave">Save certificate</button></div>' +
      '<div class="card"><h2>Check history</h2>' +
      (state.compliance.slice().reverse().map(function (c) {
        return '<div class="muted">' + esc(c.at) + ' · ' + esc(c.status) + ' · ' + esc((c.query && (c.query.kind + ' ' + c.query.value)) || '') + '</div>';
      }).join('') || '<div class="muted">No checks recorded yet.</div>') + '</div>';
  }

  function financeView() {
    var roll = FGFinance.rollup(state.loads);
    return '<div class="grid">' + kpi('Revenue', '$' + roll.revenue) + kpi('Cost', '$' + roll.cost) + kpi('Profit', '$' + roll.profit) + '</div>' +
      '<div class="card"><h2>Per-load financials</h2><table><thead><tr><th>Load</th><th>Revenue</th><th>Profit</th><th>RPM</th></tr></thead><tbody>' +
      (roll.rows.map(function (r) { return '<tr><td>' + esc(r.loadId) + '</td><td>$' + r.revenue + '</td><td>$' + r.profit + '</td><td>$' + r.rpm + '</td></tr>'; }).join('') || '<tr><td colspan="4" class="muted">No loads yet.</td></tr>') +
      '</tbody></table><div class="row"><button class="btn" type="button" id="csvOut">Accounting CSV</button><button class="btn" type="button" id="factorOut">Factoring packet</button></div></div>';
  }

  function driversView() {
    return '<div class="card"><h2>Add or update a driver</h2>' + field('dName', 'Name') + field('dLic', 'License expires', 'date') + field('dIns', 'Insurance expires', 'date') + field('dReg', 'Registration expires', 'date') +
      '<button class="btn p" type="button" id="saveDriver">Save driver</button></div>' +
      state.drivers.map(function (d) {
        return '<div class="card"><b>' + esc(d.name) + '</b><div class="muted">' + esc(d.vehicle) + '</div>' +
          FGDispatch.driverAlerts(d).map(function (a) { return '<div class="pill ' + a.level + '">' + esc(a.text) + '</div> '; }).join('') + '</div>';
      }).join('');
  }

  function aiView() {
    var flags = FGAi.exceptions(state.loads, state.drivers);
    return '<div class="card"><h2>Extract a document</h2><p class="muted">Default endpoint is a local OpenAI-compatible server at http://127.0.0.1:8080. If it is unreachable, rules extraction is shown. Nothing is written to a load until a human approves.</p>' +
      '<label class="fld">Document text<textarea id="docText" rows="6" placeholder="Paste BOL, POD, or rate confirmation text"></textarea></label>' +
      '<button class="btn p" type="button" id="extractGo">Extract for review</button></div>' +
      '<div class="card"><h2>Rules exceptions and fraud flags</h2>' +
      (flags.map(function (f) {
        return '<div class="card"><b>' + esc(f.kind) + '</b> <span class="pill">confidence ' + f.confidence + '</span><div>' + esc(f.text) + '</div><button class="btn" type="button" data-flag="' + esc(f.id) + '">Log for review</button></div>';
      }).join('') || '<div class="muted">No exceptions on the current records.</div>') + '</div>' +
      '<div class="card"><h2>Review queue</h2>' +
      (state.ai.slice().reverse().map(function (r) {
        return '<div class="card"><div class="row"><b>' + esc(r.id) + '</b><span class="pill">' + esc(r.source) + '</span><span class="pill">confidence ' + esc(r.confidence) + '</span>' +
          (r.approved ? '<span class="pill good">Approved</span>' : '<span class="pill warn">Needs human approval</span>') + '</div><div>' + esc(r.text) + '</div>' +
          (r.fields ? Object.keys(r.fields).map(function (k) { var f = r.fields[k] || {}; return '<div class="muted">' + esc(k) + ': ' + esc(f.value == null ? 'not found' : f.value) + ' · confidence ' + esc(f.confidence) + '</div>'; }).join('') : '') +
          (r.promptHash ? '<div class="hash">prompt ' + esc(r.promptHash) + '</div>' : '') +
          (r.approved ? '' : '<button class="btn p" type="button" data-approve="' + esc(r.id) + '">Approve</button>') +
          '<button class="btn" type="button" data-correct="' + esc(r.id) + '">Record a correction</button></div>';
      }).join('') || '<div class="muted">No logged outputs yet.</div>') + '</div>';
  }

  function inboxView() {
    var mine = state.loads.filter(function (l) { return l.status !== 'rejected' && (l.driverId === 'drv-owner' || !l.driverId || state.role !== 'driver'); });
    if (state.role === 'driver') mine = state.loads.filter(function (l) { return l.status !== 'rejected' && (l.driverId === 'drv-owner' || l.driverId); });
    var next = mine.filter(function (l) { return l.status !== 'delivered' && l.status !== 'invoiced'; })[0];
    return '<div class="card"><h2>Driver inbox</h2>' +
      (next ? '<div class="driver-next">Next: ' + esc(next.id) + '</div><div>' + esc(next.from) + ' → ' + esc(next.to) + '</div><div class="muted">' + esc(next.cargo || '') + ' · ' + esc(next.weightLb) + ' lb · ' + esc(next.status) + '</div>' +
        '<button class="btn p big" type="button" data-life="' + next.id + '" data-status="' + nextStatus(next.status) + '">Mark ' + nextStatus(next.status).replace('_', ' ') + '</button>' +
        '<button class="btn big" type="button" data-tabjump="vault">Capture POD / photo</button>'
        : '<div class="muted">No open job on this device.</div>') + '</div>' +
      mine.map(function (l) { return '<div class="card"><b>' + esc(l.id) + '</b> · ' + esc(l.status) + '</div>'; }).join('');
  }

  function integrationsView() {
    var cfg = FG_RUNTIME.get();
    return '<div class="card"><h2>ELD</h2><p class="muted">Samsara and Motive clients are wired. Without a token they show NEEDS KEY and invent no vehicle data.</p>' +
      '<div class="row"><button class="btn" type="button" id="samGo">Check Samsara</button><button class="btn" type="button" id="motGo">Check Motive</button></div><div id="eldOut" class="muted"></div></div>' +
      '<div class="card"><h2>Webhooks</h2><p class="muted">' + (cfg.webhookUrl && cfg.webhookSecret ? 'Webhook URL and secret are on this device.' : 'NEEDS KEY — add a webhook URL and signing secret in Settings.') + '</p>' +
      '<button class="btn" type="button" id="whGo">Send test event</button></div>' +
      '<div class="card"><h2>Sync</h2><p class="muted">Local writes queue in the outbox. Peer-pack sync surfaces conflicts for a human choice. Cloud sync stays NOT CONNECTED without Supabase keys.</p>' +
      '<div class="muted">Queued writes: ' + state.outbox.length + '</div>' +
      '<label class="fld">Import peer pack<input id="peerPack" type="file" accept="application/json"></label>' +
      state.conflicts.filter(function (c) { return c.status === 'open'; }).map(function (c) {
        return '<div class="card"><b>Conflict ' + esc(c.recordId) + '</b><div class="row"><button class="btn" data-cf="' + esc(c.id) + '" data-choice="local">Keep local</button><button class="btn" data-cf="' + esc(c.id) + '" data-choice="remote">Keep remote</button><button class="btn" data-cf="' + esc(c.id) + '" data-choice="both">Keep both</button></div></div>';
      }).join('') + '</div>';
  }

  function metricsView() {
    var m = state.metrics || {};
    return '<div class="grid">' + kpi('Active days this week', m.weeklyActiveDays || 0) + kpi('PODs', m.podCount || 0) + kpi('Disputes', m.disputeCount || 0) + kpi('Loads', m.loadCount || 0) + '</div>' +
      '<div class="card"><p class="muted">' + esc(m.note || '') + '</p><button class="btn" type="button" id="metOut">Export metrics</button><p class="muted"><a href="../pilots.html">Pilot program</a> · <a href="../case-study.html">Case-study template</a></p></div>';
  }

  function settingsView() {
    var cfg = FG_RUNTIME.get();
    if (state.role === 'driver') {
      return '<div class="card"><h2>Driver settings</h2><p class="muted">Drivers can lock the session. Keys, backups, and the owner passphrase stay with the owner.</p><button class="btn" type="button" id="driverLock">Lock</button></div>';
    }
    return '<div class="card"><h2>Session</h2><p class="muted">Role is chosen at unlock. This is device access control, not a cloud RBAC server. Anyone who knows the device PIN can choose a role.</p></div>' +
      '<div class="card"><h2>Owner passphrase</h2>' + field('pass', 'Passphrase', 'password') +
      '<button class="btn p" type="button" id="savePass">Use passphrase this session</button>' +
      field('passNew', 'New passphrase', 'password') + '<button class="btn" type="button" id="reenc">Change passphrase and re-encrypt</button></div>' +
      '<div class="card"><h2>Keys</h2>' +
      '<label class="fld">FMCSA webKey<input id="kFmcsa" type="password" value="' + esc(cfg.fmcsaWebKey) + '"></label>' +
      '<label class="fld">Samsara token<input id="kSam" type="password" value="' + esc(cfg.samsaraToken) + '"></label>' +
      '<label class="fld">Motive token<input id="kMot" type="password" value="' + esc(cfg.motiveToken) + '"></label>' +
      '<label class="fld">AI provider<select id="kAiP"><option value="ollama">Local Ollama / llama.cpp</option><option value="openai">OpenAI-compatible cloud</option></select></label>' +
      '<label class="fld">AI base URL<input id="kAiU" value="' + esc(cfg.aiBaseUrl) + '"></label>' +
      '<label class="fld">AI key<input id="kAiK" type="password" value="' + esc(cfg.aiKey) + '"></label>' +
      '<label class="fld">Timestamp URL<input id="kTsU" value="' + esc(cfg.timestampUrl) + '"></label>' +
      '<label class="fld">Timestamp key<input id="kTsK" type="password" value="' + esc(cfg.timestampKey) + '"></label>' +
      '<label class="fld">Webhook URL<input id="kWhU" value="' + esc(cfg.webhookUrl) + '"></label>' +
      '<label class="fld">Webhook secret<input id="kWhS" type="password" value="' + esc(cfg.webhookSecret) + '"></label>' +
      '<button class="btn p" type="button" id="saveKeys">Save keys on this device</button></div>' +
      '<div class="card"><h2>Encrypted backup</h2><p class="muted">Backup is encrypted with the session passphrase. Restore runs a chain check before replacing data.</p>' +
      '<div class="row"><button class="btn" type="button" id="exportAll">Export encrypted backup</button><label class="btn">Restore backup<input id="importAll" type="file" accept="application/json" hidden></label><button class="btn" type="button" id="restoreTest">Test restore on a copy</button></div></div>' +
      '<div class="card"><h2>Passkey</h2><button class="btn" type="button" id="pkReg">Register passkey on this device</button></div>';
  }

  function nextStatus(s) {
    var i = LIFE.indexOf(s);
    return LIFE[Math.min(LIFE.length - 1, i + 1)] || 'picked_up';
  }

  function render() {
    if (state.locked) return;
    if (!FGAuth.current()) { showLock('unlock'); return; }
    FGAuth.touch();
    if (!FGAuth.can(state.role, state.tab)) state.tab = state.role === 'driver' ? 'inbox' : 'loads';
    nav();
    var html = state.msg ? '<div class="banner">' + esc(state.msg) + '</div>' : '';
    var views = { command: commandView, loads: loadsView, dispatch: dispatchView, trihaul: trihaulView, vault: vaultView, compliance: complianceView, finance: financeView, drivers: driversView, ai: aiView, inbox: inboxView, integrations: integrationsView, metrics: metricsView, settings: settingsView };
    html += (views[state.tab] || settingsView)();
    $('main').innerHTML = html;
    bind();
    if (state.tab === 'vault') setupSig();
    if ($('kAiP')) $('kAiP').value = FG_RUNTIME.get().aiProvider || 'ollama';
  }

  function setupSig() {
    var c = $('sig'); if (!c) return;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
    var draw = false;
    function pos(e) { var r = c.getBoundingClientRect(); var t = e.touches ? e.touches[0] : e; return { x: (t.clientX - r.left) * (c.width / r.width), y: (t.clientY - r.top) * (c.height / r.height) }; }
    c.onmousedown = function (e) { draw = true; var p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    c.onmousemove = function (e) { if (!draw) return; var p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
    c.onmouseup = c.onmouseleave = function () { draw = false; };
    c.ontouchstart = function (e) { draw = true; var p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); };
    c.ontouchmove = function (e) { if (!draw) return; var p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault(); };
    c.ontouchend = function () { draw = false; };
  }

  function bind() {
    $('tabs').onclick = function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      state.tab = b.getAttribute('data-tab'); state.msg = ''; render();
    };
    document.querySelectorAll('[data-tabjump]').forEach(function (b) {
      b.onclick = function () { state.tab = b.getAttribute('data-tabjump'); render(); };
    });
    if ($('addLoad')) $('addLoad').onclick = onAddLoad;
    document.querySelectorAll('[data-life]').forEach(function (b) {
      b.onclick = async function () {
        var load = await store.get('loads', b.getAttribute('data-life'));
        if (!load) return;
        if (b.getAttribute('data-status') === 'delivered') load.deliveredAt = new Date().toISOString();
        if (b.getAttribute('data-status') === 'picked_up') load.pickedUpAt = new Date().toISOString();
        load.status = b.getAttribute('data-status');
        await FGSync.write(store, 'loads', load, state.role);
        await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.status', ref: load.id, detail: { status: load.status } });
        await FGMetrics.touch(store, 'status');
        await refresh(); render();
      };
    });
    document.querySelectorAll('[data-assign]').forEach(function (b) {
      b.onclick = async function () {
        var load = await store.get('loads', b.getAttribute('data-assign'));
        var m = FGDispatch.match(load, state.drivers, FGRules);
        if (m.rejected) { setMsg(m.reasons.join(' ')); return; }
        load.driverId = b.getAttribute('data-driver'); load.status = 'assigned';
        await FGSync.write(store, 'loads', load, state.role);
        await vault.appendAudit({ actor: state.role, role: state.role, action: 'dispatch.assign', ref: load.id, detail: { driverId: load.driverId } });
        await refresh(); setMsg('Assigned ' + load.id);
      };
    });
    if ($('sealRec')) $('sealRec').onclick = onSeal;
    if ($('sigClear')) $('sigClear').onclick = function () { setupSig(); };
    if ($('camStart')) $('camStart').onclick = startCam;
    if ($('camSnap')) $('camSnap').onclick = snapCam;
    if ($('verifyChain')) $('verifyChain').onclick = async function () {
      var v = await vault.verifyChain(); var a = await vault.verifyAudit();
      $('chainOut').textContent = (v.ok && a.ok) ? ('Chain intact · ' + v.count + ' records · audit ' + a.count) : 'CHAIN FAIL';
    };
    if ($('exportPack')) $('exportPack').onclick = downloadPack;
    if ($('exportZip')) $('exportZip').onclick = downloadZip;
    if ($('printPack')) $('printPack').onclick = function () { window.print(); };
    if ($('stampPack')) $('stampPack').onclick = async function () {
      var pack = await vault.evidencePack(null);
      var digest = await FGCrypto.digestOf(pack);
      var r = await FGTimestamp.stamp(digest);
      setMsg(r.ok ? 'Timestamp received.' : r.message);
    };
    if ($('corrGo')) $('corrGo').onclick = onCorrect;
    if ($('fmcsaGo')) $('fmcsaGo').onclick = onFmcsa;
    if ($('certSave')) $('certSave').onclick = onCert;
    if ($('saveDriver')) $('saveDriver').onclick = onSaveDriver;
    if ($('extractGo')) $('extractGo').onclick = onExtract;
    if ($('driverLock')) $('driverLock').onclick = function () { FGAuth.lock(); showLock('unlock'); };
    if ($('savePass')) $('savePass').onclick = function () { state.passphrase = $('pass').value; sessionStorage.setItem('fg_ops_pass', state.passphrase); setMsg('Passphrase held for this session only.'); };
    if ($('reenc')) $('reenc').onclick = onReenc;
    if ($('saveKeys')) $('saveKeys').onclick = function () {
      FG_RUNTIME.save({
        fmcsaWebKey: $('kFmcsa').value, samsaraToken: $('kSam').value, motiveToken: $('kMot').value,
        aiProvider: $('kAiP').value, aiBaseUrl: $('kAiU').value, aiKey: $('kAiK').value,
        timestampUrl: $('kTsU').value, timestampKey: $('kTsK').value,
        webhookUrl: $('kWhU').value, webhookSecret: $('kWhS').value
      });
      setMsg('Keys saved on this device only.');
    };
    if ($('exportAll')) $('exportAll').onclick = onExportBackup;
    if ($('importAll')) $('importAll').onchange = onImportBackup;
    if ($('restoreTest')) $('restoreTest').onclick = onRestoreTest;
    if ($('pkReg')) $('pkReg').onclick = async function () { var r = await FGAuth.registerPasskey(state.role); setMsg(r.ok ? 'Passkey registered.' : r.message); };
    if ($('csvOut')) $('csvOut').onclick = function () { download('fg-accounting.csv', FGPack.accountingCsv(state.loads), 'text/csv'); };
    if ($('factorOut')) $('factorOut').onclick = function () { download('fg-factoring-packet.json', JSON.stringify(FGPack.factoringPacket(state.loads, state.records), null, 2)); };
    if ($('samGo')) $('samGo').onclick = async function () { var r = await FGEld.samsaraVehicles(); $('eldOut').textContent = r.ok ? 'LIVE Samsara response received.' : r.message; };
    if ($('motGo')) $('motGo').onclick = async function () { var r = await FGEld.motiveVehicles(); $('eldOut').textContent = r.ok ? 'LIVE Motive response received.' : r.message; };
    if ($('whGo')) $('whGo').onclick = async function () { var r = await FGWebhooks.deliver(store, { type: 'test', at: new Date().toISOString() }); setMsg(r.status === 'delivered' ? 'Webhook delivered.' : (r.message || r.status)); };
    if ($('peerPack')) $('peerPack').onchange = onPeer;
    if ($('metOut')) $('metOut').onclick = async function () { download('fg-metrics.json', JSON.stringify({ summary: state.metrics, days: await store.all('metrics') }, null, 2)); };
    document.querySelectorAll('[data-flag]').forEach(function (b) {
      b.onclick = async function () {
        var f = FGAi.exceptions(state.loads, state.drivers).filter(function (x) { return x.id === b.getAttribute('data-flag'); })[0];
        if (!f) return;
        await FGAi.logOutput(store, vault, { source: 'rules', kind: f.kind, confidence: f.confidence, text: f.text, proposedAction: f.action, actor: state.role, role: state.role });
        await refresh(); setMsg('Logged for human review. No action was taken.');
      };
    });
    document.querySelectorAll('[data-approve]').forEach(function (b) {
      b.onclick = async function () { await FGAi.approve(store, vault, b.getAttribute('data-approve'), state.role); await refresh(); setMsg('Approved. A person still has to carry out the action.'); };
    });
    document.querySelectorAll('[data-correct]').forEach(function (b) {
      b.onclick = async function () {
        var note = prompt('Correction note');
        if (!note) return;
        await FGAi.correct(store, vault, b.getAttribute('data-correct'), 'note', note, state.role);
        await refresh(); setMsg('Correction recorded. Approval is required again.');
      };
    });
    document.querySelectorAll('[data-cf]').forEach(function (b) {
      b.onclick = async function () {
        await FGSync.resolveConflict(store, b.getAttribute('data-cf'), b.getAttribute('data-choice'), state.role);
        await refresh(); setMsg('Conflict resolved by human choice.');
      };
    });
  }

  async function onAddLoad() {
    var load = {
      id: 'LD-' + Date.now().toString(16).toUpperCase(),
      client: $('client').value.trim(), from: $('from').value.trim(), to: $('to').value.trim(),
      weightLb: Number($('weightLb').value || 0), volumeCuFt: $('volumeCuFt').value === '' ? null : Number($('volumeCuFt').value),
      revenue: Number($('revenue').value || 0), miles: Number($('miles').value || 0),
      bolNumber: $('bolNumber').value.trim(), cargo: $('cargo').value.trim(),
      dot: $('dot').value.trim(), mc: $('mc').value.trim(),
      needsTrailer: $('needsTrailer').value === 'yes', medical: $('medical').value === 'yes',
      insuranceCert: $('insuranceCert').value === 'yes',
      status: 'requested', fromLat: 36.17, fromLon: -115.14, toLat: 36.08, toLon: -115.17,
      createdAt: new Date().toISOString()
    };
    var ev = FGRules.evaluate(load);
    if (!ev.ok) {
      load.status = 'rejected';
      await FGSync.write(store, 'loads', load, state.role);
      await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.reject', ref: load.id, detail: { reasons: ev.reasons } });
      await refresh(); setMsg('Load rejected: ' + ev.reasons.join(' '));
      return;
    }
    await FGSync.write(store, 'loads', load, state.role);
    await vault.appendAudit({ actor: state.role, role: state.role, action: 'load.create', ref: load.id, detail: { weightLb: load.weightLb } });
    await FGMetrics.touch(store, 'load');
    await refresh(); setMsg('Load saved' + (ev.warnings.length ? ' · ' + ev.warnings.join(' ') : ''));
  }

  async function startCam() {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      $('cam').srcObject = camStream; $('cam').hidden = false;
    } catch (e) { setMsg('Camera could not start. Use the file picker; capture still works offline from the device camera roll.'); }
  }

  async function snapCam() {
    var v = $('cam'); var c = $('snap');
    if (!v || !v.videoWidth) { setMsg('Open the camera first.'); return; }
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob(async function (blob) {
      var buf = await blob.arrayBuffer();
      var hash = await FGCrypto.sha256Bytes(new Uint8Array(buf));
      var id = 'blob-' + hash.slice(0, 12);
      await store.put('blobs', id, { id: id, name: 'camera.jpg', type: 'image/jpeg', hash: hash, bytes: Array.from(new Uint8Array(buf)) });
      setMsg('Photo stored offline · SHA-256 ' + hash.slice(0, 16) + '…');
    }, 'image/jpeg', 0.85);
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
      if (Object.keys(sensitive).length && !state.passphrase) { setMsg('Set the owner passphrase in Settings before sealing sensitive fields.'); return; }
      var rec = await vault.seal({
        type: $('vType').value, loadId: $('vLoad').value || null, actor: state.role, role: state.role,
        passphrase: state.passphrase, publicPayload: { ref: $('vRef').value.trim(), note: $('vPublic').value.trim() },
        sensitive: sensitive, fileHashes: fileHashes
      });
      if ($('vType').value === 'pod' && $('vLoad').value) {
        var load = await store.get('loads', $('vLoad').value);
        if (load) { load.podSealed = true; await FGSync.write(store, 'loads', load, state.role); }
      }
      await FGMetrics.touch(store, 'pod');
      await refresh(); setMsg('Sealed ' + rec.id + ' · SHA-256 ' + rec.digest.slice(0, 16) + '…');
    } catch (e) { setMsg(String(e && e.message ? e.message : e)); }
  }

  async function onCorrect() {
    try {
      var rec = await vault.correct($('corrId').value.trim(), {
        actor: state.role, role: state.role, passphrase: state.passphrase,
        publicPayload: { note: $('corrNote').value.trim() }, reason: $('corrNote').value.trim()
      });
      await refresh(); setMsg('Correction sealed as ' + rec.id + ' · original kept.');
    } catch (e) { setMsg(String(e.message || e)); }
  }

  async function onFmcsa() {
    var result = await FGCompliance.lookupFull($('fKind').value, $('fVal').value.trim(), null, store);
    await FGCompliance.recordCheck(store, vault, result, state.role, state.role);
    await refresh();
    state.msg = result.ok ? 'Live FMCSA check recorded, including authority / OOS / BASICs when those calls returned.' : result.message;
    render();
    if ($('fmcsaOut')) $('fmcsaOut').textContent = result.ok ? ('LIVE · ' + result.at) : result.message;
  }

  async function onCert() {
    var file = $('certFile').files[0];
    var hash = null;
    if (file) {
      var buf = await file.arrayBuffer();
      hash = await FGCrypto.sha256Bytes(new Uint8Array(buf));
      await store.put('blobs', 'blob-' + hash.slice(0, 12), { id: 'blob-' + hash.slice(0, 12), name: file.name, hash: hash, bytes: Array.from(new Uint8Array(buf)) });
    }
    var row = { id: 'CERT-' + Date.now().toString(16), driverId: $('certDriver').value.trim(), expires: $('certExp').value, hash: hash, at: new Date().toISOString() };
    await store.put('certs', row.id, row);
    var driver = state.drivers.filter(function (d) { return d.id === row.driverId; })[0];
    if (driver) { driver.insuranceExpires = row.expires; driver.insuranceCertId = row.id; await store.put('drivers', driver.id, driver); }
    await vault.seal({ type: 'insurance', actor: state.role, role: state.role, publicPayload: { certId: row.id, expires: row.expires, hash: hash }, fileHashes: hash ? [{ sha256: hash }] : [] });
    await refresh(); setMsg('Insurance certificate stored.');
  }

  async function onSaveDriver() {
    var d = { id: 'drv-' + Date.now().toString(16), name: $('dName').value.trim() || 'Driver', status: 'available', vehicle: 'Contractor vehicle', hasTrailer: false, cargoMaxLb: 1150, serviceArea: 'Las Vegas', licenseExpires: $('dLic').value, insuranceExpires: $('dIns').value, registrationExpires: $('dReg').value };
    await FGSync.write(store, 'drivers', d, state.role);
    await refresh(); setMsg('Driver saved.');
  }

  async function onExtract() {
    var result = await FGExtract.extract($('docText').value);
    await FGAi.logOutput(store, vault, {
      source: result.provider || 'rules', kind: 'extract', confidence: result.status === 'MODEL' ? 0.6 : 0.4,
      text: (result.message || ('Extraction status ' + result.status)) + (result.fields ? ' · fields ready for review' : ''), proposedAction: 'Review fields before writing them to a load.',
      model: result.model, promptHash: result.promptHash, fields: result.fields, actor: state.role, role: state.role
    });
    await refresh(); setMsg((result.message || result.status) + ' · logged for human review. No load was changed.');
  }

  async function onReenc() {
    try {
      var r = await vault.reencryptAll(state.passphrase, $('passNew').value);
      state.passphrase = $('passNew').value;
      sessionStorage.setItem('fg_ops_pass', state.passphrase);
      await refresh(); setMsg('Re-encrypted ' + r.changed + ' record(s) as new versions.');
    } catch (e) { setMsg(String(e.message || e)); }
  }

  async function onExportBackup() {
    if (!state.passphrase) { setMsg('Set the passphrase before exporting an encrypted backup.'); return; }
    var pack = await FGStore.exportAll(store);
    var enc = await FGCrypto.encryptText(state.passphrase, JSON.stringify(pack));
    download('fg-ops-backup.enc.json', JSON.stringify({ v: 2, encrypted: enc }, null, 2));
  }

  async function readBackup(file) {
    var raw = JSON.parse(await file.text());
    if (raw.encrypted) {
      if (!state.passphrase) throw new Error('Set the passphrase to open this encrypted backup.');
      return JSON.parse(await FGCrypto.decryptText(state.passphrase, raw.encrypted));
    }
    return raw;
  }

  async function onImportBackup() {
    try {
      var pack = await readBackup($('importAll').files[0]);
      await FGStore.importAll(store, pack);
      var chain = await vault.verifyChain();
      await refresh(); setMsg(chain.ok ? 'Backup restored. Chain check passed.' : 'Backup restored, but the chain check FAILED.');
    } catch (e) { setMsg(String(e.message || e)); }
  }

  async function onRestoreTest() {
    try {
      var pack = await FGStore.exportAll(store);
      var mem = FGStore.memoryStore();
      await FGStore.importAll(mem, pack);
      var v = FGVault.create({ store: mem, cryptoApi: FGCrypto });
      var chain = await v.verifyChain();
      setMsg(chain.ok ? 'Restore test passed on an in-memory copy. Live data was not replaced.' : 'Restore test FAILED the chain check.');
    } catch (e) { setMsg(String(e.message || e)); }
  }

  async function onPeer() {
    var pack = JSON.parse(await $('peerPack').files[0].text());
    var r = await FGSync.syncPeerPack(store, pack, state.role);
    await refresh(); setMsg(r.ok ? ('Peer sync finished · conflicts ' + r.conflicts) : r.message);
  }

  async function downloadPack() {
    download('fg-evidence-pack.json', JSON.stringify(await vault.evidencePack(null), null, 2));
  }
  async function downloadZip() {
    var pack = await vault.evidencePack(null);
    var zip = await FGPack.evidenceZip(pack, brand());
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    a.download = 'fg-evidence-pack.zip';
    a.click();
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    a.download = name; a.click();
  }

  async function bootApp() {
    await refresh();
    if (state.role === 'driver') state.tab = 'inbox';
    else if (state.role === 'dispatcher') state.tab = 'loads';
    await FGMetrics.touch(store, 'open');
    render();
  }

  async function boot() {
    if (window.FG_BRAND) {
      FG_BRAND.applyDocument(document);
      $('brandName').textContent = FG_BRAND.name + ' ops';
      $('brandSub').textContent = FG_BRAND.slogan + ' · ' + FG_BRAND.phoneDisplay;
      $('logo').src = '../' + FG_BRAND.logo.emblemSmall;
    }
    $('lockBtn').onclick = function () { FGAuth.lock(); showLock(FGAuth.hasPin() ? 'unlock' : 'setup'); };
    document.addEventListener('click', function () { if (!state.locked) FGAuth.touch(); });
    if (!FGAuth.hasPin()) showLock('setup');
    else if (!FGAuth.current()) showLock('unlock');
    else { state.role = FGAuth.current().role; state.locked = false; $('lock').hidden = true; await bootApp(); }
  }

  boot();
})();
