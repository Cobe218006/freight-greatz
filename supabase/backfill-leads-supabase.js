#!/usr/bin/env node
/* Freight Greatz — CRM / Lead Engine → Supabase `leads` backfill.
 *
 * One-time (re-runnable) import of the owner's existing lead records into
 * the Supabase `leads` table created by supabase/migrations/0001_foundation.sql,
 * so the Leads Bank on the GitHub Pages + Supabase stack shows the real bank
 * instead of an empty table. Upserts on the lead id, so re-running is safe
 * and never duplicates.
 *
 * Sources (read-only — this script never writes to the sheets):
 *   1. CRM Google Sheet 1J4r_EZ2vLh76IFQYfKW_d3Db1ca3QPh_JY9piBKkNJA,
 *      tab "Pipeline" (through row 304 at the time this was written).
 *   2. Lead Engine Google Sheet 12YPii1mxLm0wVG8LgwnIS3VFTKXzirVPgCeABDUhn8c,
 *      tab "LEADS".
 *
 * How to feed it the data (pick one):
 *   a) Local exports (CSV or JSON values-array, e.g. from the Sheets API):
 *        --crm pipeline.csv --engine leads.csv
 *        --crm pipeline.json --engine leads.json
 *      A JSON file may be a bare values array ([[header...],[row...]]) or an
 *      object with a .values array (the Sheets API response shape).
 *   b) Live from Google Sheets (needs a Google API key with Sheets API):
 *        FG_GOOGLE_API_KEY=... --live
 *
 * Credentials come ONLY from the environment — same pattern as
 * backfill-supabase.js. The owner runs this under his own account; the rows
 * land under his user id and the table's RLS policy (owner_id = auth.uid())
 * governs them. Password sign-in is the script path (no dashboard session
 * exists here); "Confirm email" is off on this project.
 *
 *   FG_SUPABASE_URL        e.g. https://mreyqjiurvunmzynyjtf.supabase.co
 *   FG_SUPABASE_ANON_KEY   the publishable (anon) key
 *   FG_OWNER_EMAIL         the owner's Supabase account email
 *   FG_OWNER_PASSWORD      the owner's Supabase account password
 *
 * Usage:
 *   node supabase/backfill-leads-supabase.js --crm pipeline.csv --engine leads.csv
 *       → DRY RUN (default): maps everything, prints counts + samples, writes nothing.
 *   node supabase/backfill-leads-supabase.js --crm pipeline.csv --engine leads.csv --write
 *       → signs in and upserts into public.leads.
 *
 * Mapping rules (honesty — nothing is invented or upgraded):
 *   CRM Pipeline rows:
 *     id           "crm-<sheet row number>" (header is row 1; first data row is 2)
 *     name         Company / Lead            (rows with no name are skipped)
 *     type         Category
 *     reason       What / Where / When
 *     stage        Stage, lowercased
 *     contact      Contact
 *     source_url   Source Link, only when it is an http(s) URL
 *     lead_date    Date Found, when it parses as a date
 *     temperature  INCOMPLETE — the Pipeline tab carries no gate verdict, so
 *                  no row is upgraded. heat stays null.
 *     NOT carried: Draft Outreach and Notes — the leads table has no column
 *                  for them; the sheet remains the record for that text.
 *   Lead Engine LEADS rows:
 *     id           Lead_ID                   (rows with no Lead_ID are skipped)
 *     name         Company
 *     website      Website · phone: Phone
 *     who          Contact_Name
 *     contact      Contact_Name and Email joined ("Name · email") — the
 *                  leads table has no email column
 *     city/state   City / State
 *     source_url   Source_URL, only when http(s); where_from keeps the text
 *     type         Opportunity_Type
 *     moving_freight  Delivery_Type + Vehicle_Need (+ Recurring when set)
 *     reason       the "Evidence:" segment of Notes when present, else a
 *                  Notes excerpt — the cited need, never a paraphrase
 *     heat         Lead_Score as an integer, when it parses
 *     temperature  Lead_Status ONLY when it literally reads HOT or WARM.
 *                  Anything else ("New", "Contacted", blank…) → INCOMPLETE.
 *                  A numeric score never upgrades a temperature.
 *     stage        Lead_Status lowercased when it is not a temperature word,
 *                  else "new"
 *     lead_date    Date_Found, when it parses
 *     NOT carried: Next_Action / Follow_Up_Date / Owner / the rest of Notes
 *                  beyond the Evidence segment — no columns for them.
 *   Every row: source names its sheet; owner_id is set to the signed-in
 *   owner's id at write time (never read from the sheet).
 */
'use strict';

const CRM_SHEET_ID = '1J4r_EZ2vLh76IFQYfKW_d3Db1ca3QPh_JY9piBKkNJA';
const ENGINE_SHEET_ID = '12YPii1mxLm0wVG8LgwnIS3VFTKXzirVPgCeABDUhn8c';

/* ---------------- CSV (small RFC-4180 parser) ---------------- */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  const s = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/* Values array ([header], [row]...) → array of objects keyed by header. */
function rowsToObjects(values) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const head = values[0].map((h) => String(h || '').trim());
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i] || [];
    const o = { __row: i + 1 };
    head.forEach((h, j) => { o[h] = r[j] == null ? '' : String(r[j]); });
    out.push(o);
  }
  return out;
}

function loadValuesFile(file) {
  const fs = require('fs');
  const text = fs.readFileSync(file, 'utf8');
  if (/\.json$/i.test(file)) {
    const j = JSON.parse(text);
    if (Array.isArray(j)) return j;
    if (j && Array.isArray(j.values)) return j.values;
    throw new Error(file + ': JSON must be a values array or an object with .values');
  }
  return parseCsv(text);
}

/* ---------------- field helpers ---------------- */
const clean = (v) => String(v == null ? '' : v).trim();
const orNull = (v) => { const t = clean(v); return t ? t : null; };
const httpUrl = (v) => { const t = clean(v); return /^https?:\/\/\S+$/i.test(t) ? t : null; };
function isoDate(v) {
  const t = clean(v);
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
function intOrNull(v) {
  const n = parseInt(clean(v), 10);
  return Number.isFinite(n) ? n : null;
}

/* ---------------- row mappers ---------------- */
function mapCrmRow(o) {
  const name = clean(o['Company / Lead']);
  if (!name) return null;
  return {
    id: 'crm-' + o.__row,
    name,
    type: orNull(o['Category']),
    source: 'CRM Sheet (Pipeline)',
    source_url: httpUrl(o['Source Link']),
    city: null, state: null,
    reason: orNull(o['What / Where / When']),
    why: null, who: null, where_from: null,
    moving_freight: null, paying_good: null, clean_fit: null,
    phone: null, website: null,
    contact: orNull(o['Contact']),
    heat: null,
    temperature: 'INCOMPLETE',
    stage: orNull(o['Stage']) ? clean(o['Stage']).toLowerCase() : null,
    profile_id: null,
    lead_date: isoDate(o['Date Found']),
  };
}

function mapEngineRow(o) {
  const id = clean(o['Lead_ID']);
  const name = clean(o['Company']);
  if (!id || !name) return null;
  const status = clean(o['Lead_Status']);
  const up = status.toUpperCase();
  const temperature = (up === 'HOT' || up === 'WARM') ? up : 'INCOMPLETE';
  const notes = clean(o['Notes']);
  let reason = null;
  const ev = /Evidence:\s*([\s\S]*?)(\s\||$)/i.exec(notes);
  if (ev && clean(ev[1])) reason = clean(ev[1]);
  else if (notes) reason = notes.slice(0, 300);
  const contactName = clean(o['Contact_Name']);
  const email = clean(o['Email']);
  const contact = [contactName, email].filter(Boolean).join(' · ') || null;
  const moving = [clean(o['Delivery_Type']), clean(o['Vehicle_Need']), clean(o['Recurring']) ? 'Recurring: ' + clean(o['Recurring']) : ''].filter(Boolean).join(' · ') || null;
  return {
    id,
    name,
    type: orNull(o['Opportunity_Type']),
    source: 'Lead Engine Sheet (LEADS)',
    source_url: httpUrl(o['Source_URL']),
    city: orNull(o['City']), state: orNull(o['State']),
    reason,
    why: null,
    who: orNull(o['Contact_Name']),
    where_from: orNull(o['Source_URL']),
    moving_freight: moving,
    paying_good: null, clean_fit: null,
    phone: orNull(o['Phone']),
    website: orNull(o['Website']),
    contact,
    heat: intOrNull(o['Lead_Score']),
    temperature,
    stage: (up === 'HOT' || up === 'WARM' || up === 'NURTURE' || !status) ? 'new' : status.toLowerCase(),
    profile_id: null,
    lead_date: isoDate(o['Date_Found']),
  };
}

/* ---------------- Supabase (same pattern as backfill-supabase.js) ---------------- */
async function fetchJson(url, opts) {
  const r = await fetch(url, opts);
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch (e) { /* non-JSON */ }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' from ' + url + (j && (j.message || j.msg || j.error_description) ? ' — ' + (j.message || j.msg || j.error_description) : ''));
  return j;
}

async function signIn(cfg) {
  const j = await fetchJson(cfg.url + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: cfg.anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cfg.email, password: cfg.password }),
  });
  if (!j || !j.access_token || !j.user) throw new Error('Sign-in did not return a session.');
  return j;
}

async function upsertLead(cfg, session, row) {
  const body = Object.assign({}, row, { owner_id: session.user.id });
  return fetchJson(cfg.url + '/rest/v1/leads?on_conflict=id', {
    method: 'POST',
    headers: {
      apikey: cfg.anon,
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(body),
  });
}

/* ---------------- Google Sheets (live mode) ---------------- */
async function sheetValues(spreadsheetId, range, apiKey) {
  const u = 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId +
    '/values/' + encodeURIComponent(range) + '?key=' + encodeURIComponent(apiKey);
  const j = await fetchJson(u, {});
  return (j && j.values) || [];
}

/* ---------------- main ---------------- */
async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const write = args.includes('--write');
  const live = args.includes('--live');

  let crmObjs = [], engineObjs = [];
  if (live) {
    const key = process.env.FG_GOOGLE_API_KEY;
    if (!key) { console.error('Live mode needs FG_GOOGLE_API_KEY in the environment.'); process.exit(2); }
    crmObjs = rowsToObjects(await sheetValues(CRM_SHEET_ID, 'Pipeline!A1:I1000', key));
    engineObjs = rowsToObjects(await sheetValues(ENGINE_SHEET_ID, 'LEADS!A1:U1000', key));
  } else {
    const crmFile = opt('--crm'), engineFile = opt('--engine');
    if (!crmFile && !engineFile) {
      console.error('Give at least one source: --crm <file> and/or --engine <file> (CSV or JSON), or --live with FG_GOOGLE_API_KEY.');
      process.exit(2);
    }
    if (crmFile) crmObjs = rowsToObjects(loadValuesFile(crmFile));
    if (engineFile) engineObjs = rowsToObjects(loadValuesFile(engineFile));
  }

  const crmRows = crmObjs.map(mapCrmRow).filter(Boolean);
  const engineRows = engineObjs.map(mapEngineRow).filter(Boolean);
  /* CRM row and engine row with the same id: the engine row wins (richer). */
  const byId = new Map();
  crmRows.forEach((r) => byId.set(r.id, r));
  engineRows.forEach((r) => byId.set(r.id, r));
  const rows = Array.from(byId.values());

  const temps = {};
  rows.forEach((r) => { temps[r.temperature] = (temps[r.temperature] || 0) + 1; });
  console.log('Mapped: CRM ' + crmRows.length + ' · Lead Engine ' + engineRows.length + ' · total unique ' + rows.length);
  console.log('Temperatures (never upgraded): ' + JSON.stringify(temps));
  rows.slice(0, 3).forEach((r) => console.log('  sample:', JSON.stringify(r)));

  if (!write) {
    console.log('DRY RUN — nothing written. Re-run with --write (and the FG_* env vars set) to upsert into public.leads.');
    return;
  }
  const cfg = {
    url: (process.env.FG_SUPABASE_URL || '').replace(/\/+$/, ''),
    anon: process.env.FG_SUPABASE_ANON_KEY || '',
    email: process.env.FG_OWNER_EMAIL || '',
    password: process.env.FG_OWNER_PASSWORD || '',
  };
  const missing = Object.entries({ FG_SUPABASE_URL: cfg.url, FG_SUPABASE_ANON_KEY: cfg.anon, FG_OWNER_EMAIL: cfg.email, FG_OWNER_PASSWORD: cfg.password })
    .filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) { console.error('Missing environment variables: ' + missing.join(', ')); process.exit(2); }

  const session = await signIn(cfg);
  console.log('Signed in as ' + session.user.email + ' (' + session.user.id + ')');
  let ok = 0;
  for (const row of rows) { await upsertLead(cfg, session, row); ok++; }
  console.log('Upserted ' + ok + ' leads into public.leads.');
}

if (require.main === module) {
  main().catch((e) => { console.error('Backfill failed:', e.message); process.exit(1); });
}

module.exports = { parseCsv, rowsToObjects, mapCrmRow, mapEngineRow, isoDate };
