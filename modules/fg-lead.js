/* Freight Greatz — shared current-lead channel (the backside of the engine).
   One lead for the whole app. When a lead is opened anywhere in Freight
   Greatz (Leads list, Deep Dive, a lead card action), the app publishes it
   here; every workbench (Proof Vault, OEIP, TEHRI, Quantum Workbench) reads
   the same record on open, so the user opens a lead ONCE and stays on it
   across all four. Storage is same-origin localStorage — the workbenches
   run inside the app frame on the same origin, so no messaging channel is
   needed for the record itself. The banner's "Change lead" button posts one
   message to the parent app, which closes the workbench and opens Leads.

   Honesty: this module moves the lead's record only. It verifies nothing.
   Facts are labeled with their source exactly as the app labels them, and
   anything not on the record is NOT VERIFIED. */
(function () {
  'use strict';
  var KEY = 'fg.currentLead.v1';

  function str(v) { return v == null ? '' : String(v); }
  function lsGet() { try { var v = localStorage.getItem(KEY); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function lsSet(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }
  function esc(s) { return str(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function slug(s) { return str(s).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24); }

  var STATES = { PROSPECT: 1, NOT_ANCHORED: 1, FAIL: 1 };
  function vstateOf(raw) {
    var s = str(raw && raw.vstate).toUpperCase().replace(/\s+/g, '_');
    return STATES[s] ? s : '';
  }

  /* Deep Dive findings carried on the lead: pre-labeled lines the app
     builds from its own investigation record (FMCSA result, crawl,
     AI-visibility check, AI research, filled-field provenance, audit
     notes). The channel only carries them — it verifies nothing, and
     every line keeps the source label the app put on it. Capped so the
     shared snapshot stays a snapshot, not a second copy of the record. */
  function cleanFindings(f) {
    if (!f || typeof f !== 'object' || !Array.isArray(f.lines)) return null;
    var lines = [];
    for (var i = 0; i < f.lines.length && lines.length < 12; i++) {
      var s = str(f.lines[i]).trim().slice(0, 300);
      if (s) lines.push(s);
    }
    if (!lines.length) return null;
    return { at: str(f.at || ''), lines: lines };
  }

  function normalize(raw) {
    if (!raw) return null;
    var name = str(raw.name || raw.company).trim();
    if (!name) return null;
    var city = str(raw.city || ''), state = str(raw.state || '');
    return {
      key: str(raw.key || raw.dot || name),
      name: name,
      dba: str(raw.dba || ''),
      dot: str(raw.dot || ''),
      city: city, state: state,
      loc: [city, state].filter(Boolean).join(', '),
      phone: str(raw.phone || ''), email: str(raw.email || ''), contact: str(raw.contact || ''),
      website: str(raw.website || ''), type: str(raw.type || raw.cat || raw.category || ''),
      power: str(raw.power || raw.pu || ''), drivers: str(raw.drivers || ''),
      status: str(raw.status || ''), sample: !!raw.sample,
      vstate: vstateOf(raw),
      profileHash: str(raw.profileHash || ''), reference: str(raw.reference || ''),
      findings: cleanFindings(raw.findings),
      at: str(raw.at || '')
    };
  }

  function get() { var l = lsGet(); return l ? normalize(l) : null; }
  function set(raw) {
    var l = normalize(raw);
    if (!l) return null;
    l.at = new Date().toISOString();
    lsSet(l); renderAll(); fire(l);
    return l;
  }
  function clear() { lsSet(null); renderAll(); fire(null); }
  function fire(l) { try { window.dispatchEvent(new CustomEvent('fg:leadchange', { detail: l })); } catch (e) {} }

  /* Labeled facts, mirroring the app's own OEIP claim builder (leadOeip):
     every fact carries its source; anything absent is not claimed. */
  function facts(l) {
    if (!l) return [];
    var f = ['Company: ' + l.name];
    if (l.dba) f.push('DBA: ' + l.dba);
    if (l.dot) f.push('US DOT: ' + l.dot + ' (FMCSA census via Leads Bank)');
    if (l.loc) f.push('Location: ' + l.loc + ' (Leads Bank)');
    if (l.phone) f.push('Phone on record: ' + l.phone + ' (Leads Bank)');
    if (l.email) f.push('Email on record: ' + l.email + ' (Leads Bank)');
    if (l.power) f.push('Power units: ' + l.power + ' (FMCSA census)');
    if (l.drivers) f.push('Drivers: ' + l.drivers + ' (FMCSA census)');
    if (l.profileHash) f.push('Cryptographic profile SHA-256: ' + l.profileHash + ' — PROSPECT · NOT ANCHORED');
    if (l.findings && l.findings.lines && l.findings.lines.length) {
      f.push('Deep Dive findings' + (l.findings.at ? ' (' + l.findings.at.slice(0, 10) + ')' : '') + ' — filed into this lead automatically by Cloud9; each line keeps its source label:');
      l.findings.lines.forEach(function (x) { f.push('· ' + x); });
    }
    return f;
  }
  function claimText(l) {
    var f = facts(l);
    return {
      claim: 'Business profile claim — ' + l.name,
      statement: 'Verified facts on record for ' + l.name + ': ' + f.join('; ') + '. Sources are labeled per fact. Anything not listed here is NOT VERIFIED and is not claimed.',
      source: 'Leads Bank record' + (l.dot ? ' + FMCSA census (DOT ' + l.dot + ')' : '') + (l.profileHash ? ' + sealed profile ' + l.profileHash.slice(0, 16) + '…' : '')
    };
  }

  /* TEHRI seed: a checkable proposition + labeled context. TEHRI's own
     default status (INSUFFICIENT_EVIDENCE) and prop_class (Unverified
     assertion) stay exactly as its blank case defines them. */
  function tehriSeed(l) {
    if (!l) return null;
    return {
      claim: l.name + ' is a legitimate, currently operating freight business' + (l.loc ? ' based in ' + l.loc : '') + '.',
      claim_id: 'FG-LEAD-' + (l.dot || slug(l.name)),
      context: facts(l).join(' · ') + ' — Lead record carried in from Freight Greatz. Nothing in this case has been independently verified yet; evidence entered here is what moves the status.'
    };
  }

  function fill(doc, id, val) {
    var el = doc.getElementById(id);
    if (el && val && !str(el.value).trim()) { el.value = val; return id; }
    return null;
  }
  /* Proof Vault seal form: carrier/operator, reference, origin. Only empty
     fields are filled — the user's own typing is never overwritten. */
  function prefillPV(doc, l) {
    if (!l) return [];
    var done = [];
    var r = fill(doc, 'fPartyA', l.name); if (r) done.push(r);
    r = fill(doc, 'fRef', l.dot ? ('DOT ' + l.dot) : (l.reference || l.key)); if (r) done.push(r);
    r = fill(doc, 'fFrom', l.loc); if (r) done.push(r);
    return done;
  }
  /* OEIP Ask box: the same claim the app itself builds from a lead. */
  function prefillOEIP(doc, l) {
    if (!l) return [];
    var el = doc.getElementById('a_q');
    if (el && !str(el.value).trim()) {
      var c = claimText(l);
      el.value = c.claim + '\n\n' + c.statement + '\n\nSource: ' + c.source;
      return ['a_q'];
    }
    return [];
  }
  /* Quantum Workbench (QSM): stores nothing by its own design, so the lead
     arrives as a log line + the profile digest in the verifier, in-session. */
  function qsmNote(l) {
    if (!l) return '';
    var s = 'Working lead carried in from Freight Greatz: ' + l.name + (l.loc ? ' · ' + l.loc : '') + (l.dot ? ' · US DOT ' + l.dot : '') + '. Evidence fingerprinted in this workbench is for this lead. This workbench stores nothing — the lead record stays in the app, not here.';
    if (l.findings && l.findings.lines && l.findings.lines.length) {
      s += ' Deep Dive findings on this lead' + (l.findings.at ? ' (' + l.findings.at.slice(0, 10) + ')' : '') + ': ' + l.findings.lines.slice(0, 3).join(' · ');
    }
    return s;
  }

  /* ---------- the one cryptographic status pill ----------
     Same labels, colors and title tokens as the app's own profile badge
     (FGV.badgeHtml in the shell): PROSPECT (profile ensured, nothing
     sealed yet) / NOT_ANCHORED (sealed on-device, no external anchor) /
     FAIL (integrity failure — always shown, never hidden). The state is
     the shell vault profile's own derived state when the shell publishes
     the lead (vstate); the fallback never upgrades a lead: a sealed
     profile digest on the record means NOT_ANCHORED, no digest yet
     means PROSPECT. NOT MINTED ON-CHAIN always — mintedOnChain is false
     on every profile this app creates. */
  function stateOf(l) {
    if (!l) return '';
    if (l.vstate && STATES[l.vstate]) return l.vstate;
    return l.profileHash ? 'NOT_ANCHORED' : 'PROSPECT';
  }
  function pillHTML(l) {
    var st = stateOf(l);
    if (!st) return '';
    var title = 'Proof Vault profile' + (l.profileHash ? ' · integrity hash ' + l.profileHash.slice(0, 12) + '…' : '') + ' · NOT ANCHORED · NOT MINTED ON-CHAIN';
    return '<span class="fgpill" data-state="' + st + '" title="' + esc(title) + '">' + st.replace('_', ' ') + '</span>';
  }

  /* ---------- the slim lead banner ---------- */
  function bannerHTML(l) {
    if (!l) {
      return '<span class="fglab">Current lead</span>' +
        '<span class="fgmeta">None selected — open a lead in Freight Greatz and it follows you into every workbench.</span>' +
        '<span class="fgsp"></span><button type="button" class="fgbtn" data-fg-change>Open Leads</button>';
    }
    var meta = [l.loc, l.dot ? ('US DOT ' + l.dot) : '', l.phone].filter(Boolean).join(' · ');
    return '<span class="fglab">Current lead</span>' +
      '<b class="fgname">' + esc(l.name) + '</b>' +
      (l.sample ? '<span class="fgsample">SAMPLE</span>' : '') +
      pillHTML(l) +
      (meta ? '<span class="fgmeta">' + esc(meta) + '</span>' : '') +
      '<span class="fgsp"></span><button type="button" class="fgbtn" data-fg-change>Change lead</button>';
  }
  function renderAll() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var els = document.querySelectorAll('[data-fg-lead-banner]');
    for (var i = 0; i < els.length; i++) {
      els[i].className = 'fglead';
      els[i].innerHTML = bannerHTML(get());
    }
  }
  function changeLead() {
    if (window.parent && window.parent !== window) {
      try { window.parent.postMessage({ fg: 'change-lead' }, '*'); return; } catch (e) {}
    }
    var inModules = /\/modules\//.test(location.pathname);
    location.href = (inModules ? '../' : '') + 'greatz.html';
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-fg-change]') : null;
      if (b) changeLead();
    });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', function (e) {
      if (e.key === KEY) { renderAll(); fire(get()); }
    });
  }
  function boot() { if (!window.FG_NO_BANNER) renderAll(); }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  window.FGLead = {
    KEY: KEY, get: get, set: set, clear: clear, normalize: normalize,
    stateOf: stateOf, pillHTML: pillHTML,
    facts: facts, claimText: claimText, tehriSeed: tehriSeed,
    prefillPV: prefillPV, prefillOEIP: prefillOEIP, qsmNote: qsmNote,
    mount: renderAll, changeLead: changeLead
  };
})();
